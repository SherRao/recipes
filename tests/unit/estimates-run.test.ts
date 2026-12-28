import Anthropic from "@anthropic-ai/sdk";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { revalidateTag } from "next/cache";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFixturesRepository, setRepository, type ContentRepository } from "@/content/repository";
import { fixtures } from "@/content/seed";
import type { Recipe } from "@/content/types";
import { createDbRepository } from "@/db/repository";
import { getEstimates } from "@/estimates";
import { fingerprint } from "@/estimates/fingerprint";
import { runEstimates } from "@/estimates/run";
import {
    createDbEstimatesStore,
    createMemoryEstimatesStore,
    setEstimatesStore,
    type EstimatesStore,
} from "@/estimates/store";
import { readAiSettings, setAiClient } from "@/lib/ai";
import { createMemoryUsageStore, setUsageStore, type UsageStore } from "@/lib/ai-usage";
import { fakeClaude } from "./fake-claude";

const RICE = "plain-steamed-rice";
const answer = { totalMinutes: 25, handsOnMinutes: 5, cost: 1, travelsWell: false, holdsHours: null };
const HOUR = 3_600_000;

const settingsWith = (env: Record<string, string> = {}) =>
    readAiSettings({ ANTHROPIC_API_KEY: "sk-test", ESTIMATES_AI: "on", ESTIMATES_MAX_PER_RUN: "50", ...env });

/** Every detail filled in, so a recipe needs no estimate. */
const filled = (r: Recipe): Recipe => ({
    ...r,
    details: { ...r.details, totalMinutes: 60, handsOnMinutes: 10, cost: 1, travelsWell: false },
    overrides: [],
});

let repo: ContentRepository;
let store: EstimatesStore;
let usage: UsageStore;
let clock: number;

/** Saves the recipes with rice changed by `edit`, and everything but `blank` filled in. */
const save = async (edit: (rice: Recipe) => void = () => {}, blank = [RICE]) => {
    const recipes = structuredClone(fixtures.recipes.recipes).map((r) => (blank.includes(r.slug) ? r : filled(r)));
    edit(recipes.find((r) => r.slug === RICE)!);
    await repo.save("recipes", { recipes });
};
const run = (options: Parameters<typeof runEstimates>[0] = {}) =>
    runEstimates({ settings: settingsWith(), now: () => clock, ...options });
const rowFor = async (slug = RICE) => (await store.all()).find((r) => r.recipe === slug);

beforeEach(async () => {
    repo = createFixturesRepository();
    store = createMemoryEstimatesStore();
    usage = createMemoryUsageStore();
    clock = Date.parse("2026-12-27T12:00:00Z");
    setRepository(repo);
    setEstimatesStore(store);
    setUsageStore(usage);
    await save();
});
afterEach(() => {
    setRepository(undefined);
    setEstimatesStore(undefined);
    setUsageStore(undefined);
    setAiClient(undefined);
    vi.restoreAllMocks();
});

const claude = (...args: Parameters<typeof fakeClaude>) => {
    const { client, create } = fakeClaude(...args);
    setAiClient(client);
    return create;
};

describe("runEstimates", () => {
    it("estimates a saved recipe's blanks, and calls nothing for one the owner filled in", async () => {
        const create = claude({ text: answer });
        const onStored = vi.fn();
        expect(await run({ onStored })).toEqual({ estimated: 1, failed: 0, left: 0 });
        expect(create).toHaveBeenCalledOnce();
        expect(onStored).toHaveBeenCalledOnce();
        expect((await getEstimates())[RICE]).toEqual({
            totalMinutes: 25,
            handsOnMinutes: 5,
            cost: 1,
            travelsWell: false,
        });
        expect(await usage.totals("estimates")).toMatchObject({ requests: 1, costMicroUsd: 20_000 });
        expect(await usage.totals("search")).toMatchObject({ requests: 0 });
    });

    it("never touches the recipes section, its version or its history", async () => {
        claude({ text: answer });
        const before = await repo.getVersioned("recipes");
        const history = (await repo.listRevisions("recipes")).length;
        await run();
        expect(await repo.getVersioned("recipes")).toEqual(before);
        expect(await repo.listRevisions("recipes")).toHaveLength(history);
    });

    it("replaces an estimate once the recipe's steps change, and hides the old one until then", async () => {
        const create = claude((n) => ({ text: { ...answer, totalMinutes: 25 + n } }));
        await run();
        await save((r) => (r.steps[0].text = "Rinse it, then soak it for an hour."));
        expect(await getEstimates()).toEqual({});
        await run();
        expect(create).toHaveBeenCalledTimes(2);
        expect((await getEstimates())[RICE].totalMinutes).toBe(26);
    });

    it("keeps the estimate, with no new call, when only the photo changes", async () => {
        const create = claude({ text: answer });
        await run();
        await save((r) => (r.photo = { src: "/fixtures/steak.webp", alt: "Not rice." }));
        await run();
        expect(create).toHaveBeenCalledOnce();
        expect((await getEstimates())[RICE].totalMinutes).toBe(25);
    });

    it.each([
        ["an API error", new Anthropic.InternalServerError(500, undefined, "down", new Headers())],
        ["a timeout", new Anthropic.APIConnectionTimeoutError()],
        ["a refusal", { stop: "refusal" }],
        ["an unusable answer", { text: "no idea" }],
    ])("leaves the detail blank after %s, and tries again after a later save", async (_, reply) => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        claude(reply);
        const onStored = vi.fn();
        expect(await run({ onStored })).toMatchObject({ estimated: 0, failed: 1 });
        expect(await rowFor()).toMatchObject({ status: "failed", attempts: 1, values: {} });
        expect(await getEstimates()).toEqual({});
        expect(onStored).not.toHaveBeenCalled();
        expect(warn).toHaveBeenCalledOnce();

        const again = claude({ text: answer });
        clock += HOUR / 2;
        await run();
        expect(again).not.toHaveBeenCalled();
        clock += HOUR / 2;
        await run();
        expect(again).toHaveBeenCalledOnce();
        expect(await rowFor()).toMatchObject({ status: "ok", attempts: 0 });
    });

    it("gives up on a version of a recipe after three failures, until it changes", async () => {
        vi.spyOn(console, "warn").mockImplementation(() => {});
        const create = claude({ stop: "refusal" });
        for (let i = 0; i < 5; i++) {
            await run();
            clock += 2 * HOUR;
        }
        expect(create).toHaveBeenCalledTimes(3);
        expect(await rowFor()).toMatchObject({ attempts: 3 });
        await save((r) => (r.story += " really."));
        await run();
        expect(create).toHaveBeenCalledTimes(4);
        expect(await rowFor()).toMatchObject({ attempts: 1 });
    });

    it("stops at the per-run limit, and does the rest in later runs", async () => {
        const create = claude({ text: answer });
        await save(undefined, [RICE, "mapo-tofu", "pan-seared-steak"]);
        const settings = settingsWith({ ESTIMATES_MAX_PER_RUN: "2" });
        expect(await run({ settings })).toEqual({ estimated: 2, failed: 0, left: 1 });
        expect(create).toHaveBeenCalledTimes(2);
        expect(await run({ settings })).toEqual({ estimated: 1, failed: 0, left: 0 });
    });

    it("starts no call more than 200 seconds in", async () => {
        await save(undefined, [RICE, "mapo-tofu", "pan-seared-steak"]);
        const create = claude(() => {
            clock += 150_000;
            return { text: answer };
        });
        expect(await run()).toMatchObject({ estimated: 2, left: 1 });
        expect(create).toHaveBeenCalledTimes(2);
    });

    it("stops at the daily budget, without counting it as a failure", async () => {
        const create = claude({ text: answer });
        await save(undefined, [RICE, "mapo-tofu", "pan-seared-steak"]);
        // Each call costs $0.02.
        const settings = settingsWith({ ESTIMATES_DAILY_BUDGET_USD: "0.03" });
        expect(await run({ settings })).toEqual({ estimated: 2, failed: 0, left: 1 });
        expect(await run({ settings })).toMatchObject({ estimated: 0, left: 1 });
        expect(create).toHaveBeenCalledTimes(2);
        expect(await store.all()).toHaveLength(2);
    });

    it("makes no call when what's been spent can't be read", async () => {
        const create = claude({ text: answer });
        setUsageStore({ ...usage, totals: async () => Promise.reject(new Error("down")) });
        await expect(run()).rejects.toThrow("down");
        expect(create).not.toHaveBeenCalled();
    });

    it.each([
        ["off", { ESTIMATES_AI: "off" }],
        ["left at its default", { ESTIMATES_AI: "" }],
        ["on with no key", { ANTHROPIC_API_KEY: "" }],
    ])("does nothing and writes nothing when it's %s", async (_, env) => {
        const create = claude({ text: answer });
        expect(await run({ settings: settingsWith(env) })).toEqual({ estimated: 0, failed: 0, left: 0 });
        expect(create).not.toHaveBeenCalled();
        expect(await store.all()).toEqual([]);
        expect(await usage.totals("estimates")).toMatchObject({ requests: 0 });
    });

    it("drops a slow run's result once the recipe has changed under it", async () => {
        let release = () => {};
        const slow = new Promise<void>((resolve) => (release = resolve));
        claude(async (n) => {
            if (n === 0) await slow;
            return { text: { ...answer, totalMinutes: n === 0 ? 99 : 25 } };
        });
        const first = run();
        await vi.waitFor(async () => expect(await usage.totals("estimates")).toMatchObject({ requests: 1 }));
        await save((r) => (r.steps[0].text = "Changed while the first run waited."));
        await run();
        release();
        await first;
        expect(await rowFor()).toMatchObject({ values: { totalMinutes: 25 } });
        expect((await getEstimates())[RICE].totalMinutes).toBe(25);
    });

    it("with all, redoes every estimate past the per-run limit, and keeps a good one that fails", async () => {
        vi.spyOn(console, "warn").mockImplementation(() => {});
        await save(undefined, [RICE, "mapo-tofu"]);
        const settings = settingsWith({ ESTIMATES_MAX_PER_RUN: "1" });
        claude({ text: answer });
        await run();
        const redo = claude((n) => (n === 0 ? { text: { ...answer, totalMinutes: 30 } } : { stop: "refusal" }));
        expect(await run({ settings, all: true })).toEqual({ estimated: 1, failed: 1, left: 0 });
        expect(redo).toHaveBeenCalledTimes(2);
        expect((await store.all()).every((r) => r.status === "ok")).toBe(true);
        expect(fingerprint(fixtures.recipes.recipes.find((r) => r.slug === RICE)!)).toBe((await rowFor())!.fingerprint);
    });
});

describe("pnpm estimates:run", () => {
    it("fills a database's blanks with the fake estimator, expiring nothing", async () => {
        const { estimatesRun } = await import("../../scripts/run-estimates.mjs");
        const db = drizzle({ client: new PGlite() });
        await migrate(db, { migrationsFolder: path.join(import.meta.dirname, "../../drizzle") });
        const database = createDbRepository(db);
        await database.save("recipes", fixtures.recipes);
        await database.save("scales", fixtures.scales);
        setRepository(database);
        setEstimatesStore(createDbEstimatesStore(db));
        vi.mocked(revalidateTag).mockClear();

        const lines: string[] = [];
        const settings = readAiSettings({ ESTIMATES_AI: "fake", ESTIMATES_MAX_PER_RUN: "50" });
        await estimatesRun([], (l) => lines.push(l), { settings });
        const blank = fixtures.recipes.recipes.filter((r) => r.details.travelsWell === undefined).length;
        expect(lines).toEqual([`estimated ${blank}, failed 0, left 0`]);
        expect((await getEstimates())[RICE]).toMatchObject({ totalMinutes: 40, cost: 2 });
        await estimatesRun([], (l) => lines.push(l), { settings });
        await estimatesRun(["--all"], (l) => lines.push(l), { settings });
        expect(lines.slice(1)).toEqual(["estimated 0, failed 0, left 0", `estimated ${blank}, failed 0, left 0`]);
        expect(revalidateTag).not.toHaveBeenCalled();
    });

    it("refuses to run when estimates are off, there's no key, or an argument is unknown", async () => {
        const { estimatesRun } = await import("../../scripts/run-estimates.mjs");
        await expect(estimatesRun([], () => {}, { settings: readAiSettings({}) })).rejects.toThrow(/off/);
        await expect(estimatesRun([], () => {}, { settings: readAiSettings({ ESTIMATES_AI: "on" }) })).rejects.toThrow(
            /ANTHROPIC_API_KEY/,
        );
        await expect(estimatesRun(["--al"])).rejects.toThrow(/--al/);
    });
});
