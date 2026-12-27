import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { fixtures } from "@/content/seed";
import type { Recipe } from "@/content/types";
import { blankFields, checkedEstimate, claudeEstimator, estimatorSystem, recipeText } from "@/estimates/estimator";
import { readAiSettings } from "@/lib/ai";
import { fakeClaude, USAGE } from "./fake-claude";

const { recipes } = fixtures.recipes;
const { scales } = fixtures.scales;
const settings = readAiSettings({}).estimates;
const find = (slug: string) => structuredClone(recipes.find((r) => r.slug === slug)!);
const rice = find("plain-steamed-rice");
const with_ = (recipe: Recipe, details: Partial<Recipe["details"]>) => ({
    ...recipe,
    details: { ...recipe.details, ...details },
});
const nothing = { totalMinutes: null, handsOnMinutes: null, cost: null, travelsWell: null, holdsHours: null };
const good = { totalMinutes: 25, handsOnMinutes: 5, cost: 1, travelsWell: true, holdsHours: 3 };

const ask = async (reply: Parameters<typeof fakeClaude>[0], recipe = rice) => {
    const { client, create } = fakeClaude(reply);
    const onUsage = vi.fn();
    const result = await claudeEstimator(client, settings, onUsage)(recipe, { recipes, scales });
    return { result, create, onUsage };
};

describe("the estimate call", () => {
    it("sends the model, effort, output format and a cached system block, with no thinking or temperature", async () => {
        const { create } = await ask({ text: good });
        const [body, options] = create.mock.calls[0];
        expect(body).toMatchObject({
            model: "claude-opus-5-5",
            max_tokens: 4096,
            output_config: { effort: "low", format: { type: "json_schema" } },
            system: [{ type: "text", cache_control: { type: "ephemeral" } }],
        });
        expect(Object.keys(body).sort()).toEqual(["max_tokens", "messages", "model", "output_config", "system"]);
        expect(options).toMatchObject({ timeout: 30_000, maxRetries: 1 });
        const { schema } = (body.output_config as unknown as { format: { schema: { required: string[] } } }).format;
        expect(schema.required.sort()).toEqual(Object.keys(good).sort());
    });

    it("sends the recipe at its default levels and the owner's details, and nothing about photos or categories", () => {
        const steak = recipeText(find("pan-seared-steak"), scales);
        expect(steak).toContain("Recipe: Pan-seared steak");
        expect(steak).toContain("total time 30 minutes, hands-on time 20 minutes, cost $$");
        // Butter is only at Fat-ass.
        expect(steak).not.toMatch(/unsalted butter/);
        expect(steak).not.toMatch(/fixtures|bougie/);
        expect(recipeText(rice, scales)).toContain("- 1 cup jasmine rice");
        expect(recipeText(rice, scales)).toContain("Details the owner filled in: none");
    });

    it("calibrates with up to 12 of the owner's filled-in recipes, the same for every recipe", async () => {
        const system = estimatorSystem([...recipes, ...recipes]);
        expect(system.match(/^- .+, serves \d/gm)).toHaveLength(12);
        expect(system).toContain("- Pan-seared steak, serves 2: total time 30 minutes");
        expect(system).not.toContain("Plain steamed rice");
        const { create } = await ask({ text: good });
        const second = await ask({ text: good }, find("mapo-tofu"));
        expect(second.create.mock.calls[0][0].system).toEqual(create.mock.calls[0][0].system);
    });

    it("keeps a good answer, reading the text after a thinking block, and records its usage", async () => {
        const { result, onUsage } = await ask({ text: good });
        expect(result).toEqual({ ok: true, value: good });
        expect(onUsage).toHaveBeenCalledExactlyOnceWith(USAGE);
    });

    it.each([
        ["a refusal", { stop: "refusal" }, "stopped: refusal (cyber)"],
        ["a cut-off answer", { stop: "max_tokens", text: '{"total' }, "stopped: max_tokens"],
        ["a schema failure", { stop: "schema_enforcement_failed", text: good }, "stopped: schema_enforcement_failed"],
        ["text that isn't JSON", { text: "about 25 minutes" }, "not JSON"],
        ["the wrong shape", { text: { totalMinutes: "25" } }, "unexpected shape"],
        ["no text", {}, "no text"],
    ])("fails on %s, still recording its usage", async (_, reply, reason) => {
        const { result, onUsage } = await ask(reply);
        expect(result).toEqual({ ok: false, reason });
        expect(onUsage).toHaveBeenCalledOnce();
    });

    it("fails on a thrown error, with no usage", async () => {
        const { result, onUsage } = await ask(new Anthropic.APIConnectionTimeoutError());
        expect(result).toEqual({ ok: false, reason: "APIConnectionTimeoutError" });
        expect(onUsage).not.toHaveBeenCalled();
    });
});

describe("what's kept of an estimate", () => {
    it("is only the blank details", () => {
        const recipe = with_(rice, { totalMinutes: 30, cost: 2 });
        expect(checkedEstimate(good, recipe, scales)).toEqual({ handsOnMinutes: 5, travelsWell: true, holdsHours: 3 });
        expect(checkedEstimate(nothing, rice, scales)).toEqual({});
    });

    it.each([
        ["a time of 0", { totalMinutes: 0 }],
        ["a time over two days", { totalMinutes: 2881 }],
        ["half a minute", { totalMinutes: 12.5 }],
        ["a cost of 4", { cost: 4 }],
    ])("isn't %s", (_, answer) => {
        expect(checkedEstimate({ ...nothing, ...answer }, rice, scales)).toEqual({});
    });

    it("isn't hands-on time above the owner's total", () => {
        const recipe = with_(rice, { totalMinutes: 20 });
        expect(checkedEstimate({ ...nothing, handsOnMinutes: 35 }, recipe, scales)).toEqual({});
        expect(checkedEstimate({ ...nothing, totalMinutes: 30, handsOnMinutes: 35 }, rice, scales)).toEqual({
            totalMinutes: 30,
        });
    });

    it("isn't hours held by a dish that doesn't travel", () => {
        expect(checkedEstimate({ ...nothing, travelsWell: false, holdsHours: 3 }, rice, scales)).toEqual({
            travelsWell: false,
        });
        expect(checkedEstimate({ ...nothing, holdsHours: 3 }, rice, scales)).toEqual({});
        expect(checkedEstimate({ ...nothing, holdsHours: 3 }, with_(rice, { travelsWell: true }), scales)).toEqual({
            holdsHours: 3,
        });
    });
});

describe("blankFields", () => {
    it("is nothing once the owner filled everything in, or said a dish doesn't travel", () => {
        const full = { totalMinutes: 25, handsOnMinutes: 5, cost: 1 as const };
        expect(blankFields(with_(rice, { ...full, travelsWell: true, holdsHours: 2 }))).toEqual([]);
        expect(blankFields(with_(rice, { ...full, travelsWell: false }))).toEqual([]);
        expect(blankFields(with_(rice, full))).toEqual(["travelsWell", "holdsHours"]);
    });
});
