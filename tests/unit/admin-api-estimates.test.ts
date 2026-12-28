import { revalidateTag } from "next/cache";
import { after } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as manifest } from "@/app/api/admin/v1/manifest/route";
import { POST as restore } from "@/app/api/admin/v1/sections/[key]/revisions/[id]/restore/route";
import { GET as revisions } from "@/app/api/admin/v1/sections/[key]/revisions/route";
import { GET as section, PUT as save } from "@/app/api/admin/v1/sections/[key]/route";
import { ESTIMATES_LAYOUT } from "@/content/editor-layout";
import {
    createFixturesRepository,
    READ_ONLY_MESSAGE,
    setRepository,
    type ContentRepository,
} from "@/content/repository";
import { sectionKeys } from "@/content/schema";
import { fixtures } from "@/content/seed";
import type { Recipe } from "@/content/types";
import { getEstimates } from "@/estimates";
import { fingerprint } from "@/estimates/fingerprint";
import * as run from "@/estimates/run";
import { createMemoryEstimatesStore, setEstimatesStore, type EstimatesStore } from "@/estimates/store";
import type { Manifest, RevisionsPage, SectionRead } from "@/lib/admin-contract";
import { STALE_MESSAGE } from "@/lib/content-admin";
import { call, jsonBody, TEST_SECRET } from "./admin-api-client";
import { runAfter } from "./after";

/* The generated estimates section, and the run a recipes save schedules (add-prompt-search design.md Decision 13). */

type Entry = { ref: string; name: string; estimated: boolean };
type Estimates = { data: { details: Entry[] }; version: string };

const RICE = fixtures.recipes.recipes.findIndex((r) => r.slug === "plain-steamed-rice");
const rice = fixtures.recipes.recipes[RICE];
const mapo = fixtures.recipes.recipes.find((r) => r.slug === "mapo-tofu")!;
const TIME = "recipe:plain-steamed-rice:totalMinutes";
const COST = "recipe:plain-steamed-rice:cost";

let repo: ContentRepository;
let store: EstimatesStore;
const row = (recipe: Recipe, values: object) => ({
    recipe: recipe.slug,
    fingerprint: fingerprint(recipe),
    model: "test",
    values,
    status: "ok" as const,
    attempts: 0,
    updatedAt: new Date(0),
});

beforeEach(() => {
    vi.stubEnv("ADMIN_API_SECRETS", TEST_SECRET);
    vi.stubEnv("CONTENT_SOURCE", "fixtures");
    vi.stubEnv("VERCEL", "");
    repo = createFixturesRepository();
    store = createMemoryEstimatesStore([
        row(rice, { totalMinutes: 25, cost: 1 }),
        row(mapo, { travelsWell: true, holdsHours: 2 }),
    ]);
    setRepository(repo);
    setEstimatesStore(store);
    vi.mocked(revalidateTag).mockClear();
    vi.mocked(after).mockClear();
});
afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    setRepository(undefined);
    setEstimatesStore(undefined);
});

const key = { key: "estimates" };
const read = async () => (await call(section, "/sections/estimates", { params: key })).json() as Promise<Estimates>;
const put = (body: unknown, at = "estimates") =>
    call(save, `/sections/${at}`, { method: "PUT", params: { key: at }, ...jsonBody(body) });
/** The list with these entries unticked. */
const confirming = async (...refs: string[]) => {
    const { data, version } = await read();
    return { data: { details: data.details.map((d) => ({ ...d, estimated: !refs.includes(d.ref) })) }, version };
};
const storedRice = async () => ((await repo.get("recipes")) as typeof fixtures.recipes).recipes[RICE];

describe("the manifest", () => {
    it("offers the generated section and its flag, without making it a content section", async () => {
        const body = (await (await call(manifest, "/manifest")).json()) as Manifest;
        expect(body.sections.at(-1)).toEqual({ key: "estimates", ...ESTIMATES_LAYOUT });
        expect(body.flags).toEqual([expect.objectContaining({ key: "estimated", title: "Estimated details" })]);
        expect(sectionKeys).not.toContain("estimates");
    });
});

describe("GET /sections/estimates", () => {
    it("lists every current estimate, in recipe order", async () => {
        const body = (await (await call(section, "/sections/estimates", { params: key })).json()) as SectionRead;
        expect(body).toEqual({
            data: {
                details: [
                    { ref: "recipe:mapo-tofu:travelsWell", name: "Mapo tofu: travels well ~yes", estimated: true },
                    { ref: "recipe:mapo-tofu:holdsHours", name: "Mapo tofu: holds ~2 hours", estimated: true },
                    { ref: TIME, name: "Plain steamed rice: total time ~25 min", estimated: true },
                    { ref: COST, name: "Plain steamed rice: cost ~$", estimated: true },
                ],
            },
            issues: [],
            missing: false,
            version: expect.stringMatching(/^[0-9a-f]{64}$/),
        });
    });

    it("changes version with the list and with the recipes", async () => {
        const { version } = await read();
        expect((await read()).version).toBe(version);
        await store.put(row(rice, { totalMinutes: 26 }));
        const next = (await read()).version;
        expect(next).not.toBe(version);
        await repo.save("recipes", fixtures.recipes);
        expect((await read()).version).not.toBe(next);
    });

    /** The admin's flag finder: SherRao/admin src/app/p/[project]/flags/[flag]/find.ts. */
    type Flagged = { path: (string | number)[]; label: string };
    const findFlagged = (flag: string, value: unknown, path: (string | number)[] = []): Flagged[] => {
        if (!value || typeof value !== "object") return [];
        if (Array.isArray(value)) return value.flatMap((v, i) => findFlagged(flag, v, [...path, i]));
        const obj = value as Record<string, unknown>;
        const here: Flagged[] = [];
        if (obj[flag] === true) {
            const where = path.filter((p) => typeof p === "string").join(" › ");
            here.push({ path, label: [where, obj.name].filter(Boolean).join(": ") });
        }
        return [...here, ...Object.entries(obj).flatMap(([k, v]) => findFlagged(flag, v, [...path, k]))];
    };

    it("is found whole by the admin's flag list, each entry linking to its checkbox", async () => {
        const found = findFlagged("estimated", (await read()).data);
        expect(found).toHaveLength(4);
        expect(found[2].label).toBe("details: Plain steamed rice: total time ~25 min");
        // The admin links to #f-<path>-<flag>, which is the field's own id in the editor.
        expect(`#f-${[...found[2].path, "estimated"].join("-")}`).toBe("#f-details-2-estimated");
        const [list] = ESTIMATES_LAYOUT.fields;
        expect(list).toMatchObject({ kind: "list", key: "details", summary: "name" });
        expect(list.kind === "list" && list.fields.find((f) => "key" in f && f.key === "estimated")).toMatchObject({
            kind: "checkbox",
            label: "Still an estimate",
        });
    });
});

describe("PUT /sections/estimates", () => {
    it("makes rice's confirmed time the owner's, in one recipes revision", async () => {
        const res = await put(await confirming(TIME));
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ ok: true, version: (await read()).version, warnings: [] });
        expect((await storedRice()).details).toEqual({ serves: 2, totalMinutes: 25 });
        expect(await repo.listRevisions("recipes")).toHaveLength(1);
        expect(revalidateTag).toHaveBeenCalledWith("content:recipes", { expire: 0 });
        expect(revalidateTag).toHaveBeenCalledWith("estimates", { expire: 0 });
        expect(after).toHaveBeenCalledOnce();
    });

    it("keeps the recipe's other estimates as they were, with none to make again", async () => {
        await put(await confirming(TIME));
        expect((await read()).data.details.map((d) => d.ref)).toEqual([
            "recipe:mapo-tofu:travelsWell",
            "recipe:mapo-tofu:holdsHours",
            COST,
        ]);
        expect((await getEstimates())[rice.slug]).toMatchObject({ cost: 1 });
        const stored = (await store.all()).find((r) => r.recipe === rice.slug)!;
        expect(stored.fingerprint).toBe(fingerprint(await storedRice()));
    });

    it("refuses a list that has changed since it was loaded with 409, copying nothing", async () => {
        const body = await confirming(TIME);
        await store.put(row(rice, { totalMinutes: 30 }));
        const res = await put(body);
        expect(res.status).toBe(409);
        expect(await res.json()).toEqual({ ok: false, message: STALE_MESSAGE, fieldErrors: [] });
        expect(await storedRice()).toEqual(rice);
        expect(revalidateTag).not.toHaveBeenCalled();
    });

    it("refuses with 409 when the recipes were saved in between", async () => {
        const body = await confirming(TIME);
        await repo.save("recipes", fixtures.recipes);
        expect((await put(body)).status).toBe(409);
        expect(await storedRice()).toEqual(rice);
    });

    it("ignores edited names, removed entries and made-up ones", async () => {
        const { data, version } = await read();
        const details = [
            { ...data.details[2], name: "Plain steamed rice: total time ~3 min" },
            { ref: "recipe:pan-seared-steak:cost", name: "Steak: $$$", estimated: false },
            { ref: 4, estimated: false },
            null,
        ];
        const res = await put({ data: { details }, version });
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ ok: true, version, warnings: [] });
        expect(await repo.get("recipes")).toEqual(fixtures.recipes);
        expect((await read()).data).toEqual(data);
        expect(revalidateTag).not.toHaveBeenCalled();
        expect(after).not.toHaveBeenCalled();
    });

    it("refuses a body that isn't a save, and a deployment that can't save", async () => {
        expect((await put({ data: {} })).status).toBe(422);
        const body = await confirming(TIME);
        vi.stubEnv("VERCEL", "1");
        const res = await put(body);
        expect(res.status).toBe(503);
        expect((await res.json()).message).toBe(READ_ONLY_MESSAGE);
        expect(await storedRice()).toEqual(rice);
    });
});

describe("the estimates section's history", () => {
    it("is always empty, and nothing can be restored", async () => {
        await put(await confirming(TIME));
        const page = (await (
            await call(revisions, "/sections/estimates/revisions?limit=5", { params: key })
        ).json()) as RevisionsPage;
        expect(page).toEqual({ current: (await read()).data, revisions: [], hasOlder: false });
        const res = await call(restore, "/sections/estimates/revisions/1/restore", {
            method: "POST",
            params: { ...key, id: "1" },
        });
        expect(res.status).toBe(404);
    });
});

describe("the run after a save", () => {
    const edited = () => {
        const recipes = structuredClone(fixtures.recipes);
        recipes.recipes[RICE].story = "changed";
        return recipes;
    };

    it("starts only once the save has been answered, and expires the estimates it stores", async () => {
        const started = vi.spyOn(run, "runEstimates").mockImplementation(async (options) => {
            options?.onStored?.();
            return { estimated: 1, failed: 0, left: 0 };
        });
        const res = await put({ data: edited(), version: "0" }, "recipes");
        expect(res.status).toBe(200);
        expect(started).not.toHaveBeenCalled();
        expect(revalidateTag).toHaveBeenCalledExactlyOnceWith("content:recipes", { expire: 0 });
        await runAfter();
        expect(started).toHaveBeenCalledOnce();
        expect(revalidateTag).toHaveBeenLastCalledWith("estimates", { expire: 0 });
    });

    it("follows a restore of the recipes too", async () => {
        await repo.save("recipes", edited());
        const [{ id }] = await repo.listRevisions("recipes");
        await call(restore, `/sections/recipes/revisions/${id}/restore`, {
            method: "POST",
            params: { key: "recipes", id: String(id) },
        });
        expect(after).toHaveBeenCalledOnce();
    });

    it("isn't scheduled by other sections, or by a refused save", async () => {
        expect((await put({ data: fixtures.meals, version: "0" }, "meals")).status).toBe(200);
        expect((await put({ data: fixtures.site, version: "0" }, "site")).status).toBe(200);
        expect((await put({ data: edited(), version: "old" }, "recipes")).status).toBe(409);
        expect(after).not.toHaveBeenCalled();
    });

    it("changes nothing about the save when it fails", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        vi.spyOn(run, "runEstimates").mockRejectedValue(new Error("the AI is down"));
        const data = edited();
        const res = await put({ data, version: "0" }, "recipes");
        expect(await res.json()).toEqual({ ok: true, version: "1", warnings: [] });
        await expect(runAfter()).resolves.toBeUndefined();
        expect(error).toHaveBeenCalledOnce();
        expect(await repo.get("recipes")).toEqual(data);
    });
});
