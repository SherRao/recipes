import { beforeEach, describe, expect, it, vi } from "vitest";
import { fixtures } from "@/content/seed";
import { readAiSettings, setAiClient } from "@/lib/ai";
import { createMemoryUsageStore, getUsageStore, setUsageStore, type UsageStore } from "@/lib/ai-usage";
import { FAKE_FAILS } from "@/search/ai-parser";
import { buildVocab, emptyFilters } from "@/search/filters";
import { interpretRequest, limitsHold, type InterpretContext } from "@/search/interpret";
import { knownWords } from "@/search/keyword-parser";
import { buildSearchIndex } from "@/search/search-index";
import { createMemorySearchStore, setSearchStore, type SearchStore } from "@/search/store";
import { runAfter } from "./after";
import { fakeClaude } from "./fake-claude";

const { categories } = fixtures.categories;
const { scales } = fixtures.scales;
const vocab = buildVocab(categories, scales);
const known = knownWords(buildSearchIndex({ categories, scales, recipes: fixtures.recipes.recipes }), vocab);

const REQUEST = "bougie recipes in 30 mins";
const bougie = { ...emptyFilters(), categories: ["bougie"], maxTotalMinutes: 30 };
const reply = {
    text: {
        understood: true,
        kind: null,
        maxHandsOnMinutes: null,
        costMin: null,
        costMax: null,
        minServes: null,
        travelsHours: null,
        answer: "bougie in 30 minutes?",
        ...bougie,
    },
};

const context = (env: Record<string, string> = {}, more: Partial<InterpretContext> = {}): InterpretContext => ({
    vocab,
    known,
    settings: readAiSettings({ SEARCH_AI: "on", ...env }).search,
    apiKey: "sk-test",
    limited: true,
    visitor: "someone",
    ...more,
});

let store: SearchStore;
let errors: ReturnType<typeof vi.spyOn>;
beforeEach(async () => {
    await runAfter().catch(() => {});
    store = createMemorySearchStore();
    setSearchStore(store);
    setUsageStore(createMemoryUsageStore());
    errors = vi.spyOn(console, "error").mockImplementation(() => {});
    errors.mockClear();
});

/** Points the site at a Claude that answers with `answer`. */
const claude = (answer: Parameters<typeof fakeClaude>[0] = reply) => {
    const { client, create } = fakeClaude(answer);
    setAiClient(client);
    return create;
};
const totals = async () => (await getUsageStore()).totals("search");

describe("a request the AI reads", () => {
    it("gets its filters and restatement, and its cost is recorded after the response", async () => {
        const create = claude();
        expect(await interpretRequest(REQUEST, context())).toEqual({
            filters: bougie,
            via: "ai",
            restatement: "bougie in 30 minutes?",
        });
        expect(create).toHaveBeenCalledOnce();
        expect(await totals()).toMatchObject({ requests: 1, costMicroUsd: 0 });
        await runAfter();
        // 1,000 input, 2,000 cache write and 300 output tokens on Haiku 5.5.
        expect(await totals()).toMatchObject({ requests: 1, costMicroUsd: 500 });
    });

    it("is cached as filters alone, so the next one like it makes no call and counts toward nothing", async () => {
        const create = claude();
        const remember = vi.spyOn(store, "remember");
        await interpretRequest("Bougie  recipes in 30 mins!", context());
        await runAfter();
        expect(remember.mock.calls[0].slice(1)).toEqual([bougie]);
        expect(remember.mock.calls[0][0]).toMatch(/^[0-9a-f]{64}$/);

        const allow = vi.spyOn(store, "allow");
        expect(await interpretRequest(REQUEST, context())).toEqual({ filters: bougie, via: "cache" });
        expect(create).toHaveBeenCalledOnce();
        expect(allow).not.toHaveBeenCalled();
        expect((await totals()).requests).toBe(1);
    });

    it("is read again once the categories change, and a cached category that's gone is dropped", async () => {
        const create = claude();
        await interpretRequest(REQUEST, context());
        await runAfter();
        const fewer = { ...vocab, categories: vocab.categories.slice(1) };
        await interpretRequest(REQUEST, context({}, { vocab: fewer }));
        expect(create).toHaveBeenCalledTimes(2);

        vi.spyOn(store, "cached").mockResolvedValue({ ...bougie, categories: ["gone"] });
        expect(await interpretRequest(REQUEST, context())).toEqual({
            filters: { ...bougie, categories: [] },
            via: "cache",
        });
    });

    it("is read by keyword with no note when it isn't about food, and isn't cached", async () => {
        const create = claude({ text: { ...reply.text, ...emptyFilters(), maxTotalMinutes: null, understood: false } });
        const read = await interpretRequest("cheap flights to lisbon", context());
        expect(read).toMatchObject({ via: "kw", filters: { costMax: 1 } });
        expect(read.fallback).toBeUndefined();
        await runAfter();
        await interpretRequest("cheap flights to lisbon", context());
        expect(create).toHaveBeenCalledTimes(2);
    });

    it("keeps the filters of one it only half understood", async () => {
        claude({ text: { ...reply.text, understood: false } });
        expect(await interpretRequest(REQUEST, context())).toEqual({ filters: bougie, via: "ai", restatement: null });
    });
});

describe("no call is made", () => {
    const noCall = async (request: string, ctx: InterpretContext) => {
        const create = claude();
        const read = await interpretRequest(request, ctx);
        expect(create).not.toHaveBeenCalled();
        return read;
    };

    it("for nothing, or plain words", async () => {
        expect(await noCall(" ?! ", context())).toEqual({ filters: emptyFilters(), via: "kw" });
        expect(await noCall("Mash", context())).toMatchObject({ via: "kw", plainWords: "mash" });
        expect((await totals()).requests).toBe(0);
    });

    it.each([
        ["off", context({ SEARCH_AI: "off" })],
        ["without a key", context({}, { apiKey: undefined })],
        ["where the limits don't hold", context({}, { limited: false })],
    ])("with AI search %s, and there's no note", async (_, ctx) => {
        const read = await noCall(REQUEST, ctx);
        expect(read).toEqual({ filters: bougie, via: "kw" });
    });

    it("for a visitor over their limit, who's told to try again shortly", async () => {
        const create = claude();
        const ctx = context({ SEARCH_RATE_PER_MINUTE: "1" });
        await interpretRequest(REQUEST, ctx);
        const read = await interpretRequest("bougie recipes in 40 mins", ctx);
        expect(read).toMatchObject({ via: "kw", fallback: "busy", filters: { maxTotalMinutes: 40 } });
        expect(create).toHaveBeenCalledOnce();
        // Someone else still can.
        expect((await interpretRequest("bougie recipes in 40 mins", { ...ctx, visitor: "another" })).via).toBe("ai");
    });

    it("past the day's requests, even for searches made at once", async () => {
        const create = claude();
        const ctx = context({ SEARCH_AI_DAILY_REQUESTS: "2" });
        const reads = await Promise.all(
            [31, 32, 33, 34].map((m) => interpretRequest(`bougie in ${m} mins or so`, ctx)),
        );
        expect(reads.filter((r) => r.fallback === "down")).toHaveLength(2);
        expect(create).toHaveBeenCalledTimes(2);
    });

    it("past the day's spend, but cached requests still work", async () => {
        const create = claude();
        const ctx = context({ SEARCH_AI_DAILY_BUDGET_USD: "0.0004" });
        await interpretRequest(REQUEST, ctx);
        await runAfter();
        expect(await interpretRequest("bougie recipes in 40 mins", ctx)).toMatchObject({ via: "kw", fallback: "down" });
        expect(await interpretRequest(REQUEST, ctx)).toMatchObject({ via: "cache" });
        expect(create).toHaveBeenCalledOnce();
    });

    it("when the limits or the usage can't be counted", async () => {
        vi.spyOn(store, "allow").mockRejectedValueOnce(new Error("no database"));
        expect(await noCall(REQUEST, context())).toEqual({ filters: bougie, via: "kw", fallback: "down" });
        const broken = { totals: () => Promise.reject(new Error("no database")) } as unknown as UsageStore;
        setUsageStore(broken);
        expect(await noCall(REQUEST, context())).toMatchObject({ fallback: "down" });
    });
});

describe("when something fails", () => {
    it("reads by keyword with a note when the AI does, and logs why without the request", async () => {
        claude({ stop: "refusal" });
        expect(await interpretRequest(REQUEST, context())).toEqual({ filters: bougie, via: "kw", fallback: "down" });
        expect(errors).toHaveBeenCalledOnce();
        const [logged] = errors.mock.calls[0];
        expect(logged).toContain("claude-haiku-5-5");
        expect(logged).toContain("refusal");
        expect(logged).not.toContain("bougie");
        // What came back was still paid for, and nothing is cached.
        await runAfter();
        expect((await totals()).costMicroUsd).toBe(500);
        claude();
        expect((await interpretRequest(REQUEST, context())).via).toBe("ai");
    });

    it("carries on without the cache", async () => {
        vi.spyOn(store, "cached").mockRejectedValue(new Error(`params: ${REQUEST}`));
        vi.spyOn(store, "remember").mockRejectedValue(new Error(`params: ${REQUEST}`));
        claude();
        expect((await interpretRequest(REQUEST, context())).via).toBe("ai");
        await runAfter();
        expect(JSON.stringify(errors.mock.calls)).not.toContain(REQUEST);
    });
});

describe("SEARCH_AI=fake", () => {
    const ctx = context({ SEARCH_AI: "fake" }, { apiKey: undefined });

    it("answers from its table, with no call, cache, limit or cap", async () => {
        const create = claude();
        const spies = [vi.spyOn(store, "cached"), vi.spyOn(store, "allow"), vi.spyOn(store, "remember")];
        for (let i = 0; i < 2; i++) {
            expect(await interpretRequest("bougie recipes that i can make in 30 mins", ctx)).toEqual({
                filters: bougie,
                via: "ai",
                restatement: "bougie in 30 minutes?",
            });
        }
        await runAfter();
        for (const spy of [create, ...spies]) expect(spy).not.toHaveBeenCalled();
        expect((await totals()).requests).toBe(0);
    });

    it("fails on one request, and reads the rest by keyword with no note", async () => {
        expect(await interpretRequest(FAKE_FAILS, ctx)).toMatchObject({ via: "kw", fallback: "down" });
        const other = await interpretRequest("bougie recipes in 40 mins", ctx);
        expect(other).toEqual({ filters: { ...bougie, maxTotalMinutes: 40 }, via: "kw" });
    });
});

describe("limitsHold", () => {
    it("is true off Vercel, and on it only with a shared database and a salt", () => {
        const holds = (env: Record<string, string>, ipSalt?: string) =>
            limitsHold({ ipSalt }, env as unknown as NodeJS.ProcessEnv);
        expect(holds({})).toBe(true);
        expect(holds({ VERCEL: "1" }, "salt")).toBe(false);
        expect(holds({ VERCEL: "1", DATABASE_URL: "postgres://x" })).toBe(false);
        expect(holds({ VERCEL: "1", DATABASE_URL: "postgres://x" }, "salt")).toBe(true);
    });
});
