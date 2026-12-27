import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { fixtures } from "@/content/seed";
import { readAiSettings } from "@/lib/ai";
import { claudeParser, FAKE_FAILS, fakeParser, parserSystem } from "@/search/ai-parser";
import { buildVocab, emptyFilters, isEmpty } from "@/search/filters";
import { fakeClaude, USAGE } from "./fake-claude";

const vocab = buildVocab(fixtures.categories.categories, fixtures.scales.scales);
const { search: settings } = readAiSettings({ SEARCH_AI: "on" });

/** An answer with nothing set but `set`. */
const answered = (set: Record<string, unknown> = {}) => ({
    understood: true,
    kind: null,
    categories: [],
    maxTotalMinutes: null,
    maxHandsOnMinutes: null,
    costMin: null,
    costMax: null,
    include: [],
    exclude: [],
    minServes: null,
    travelsHours: null,
    levels: [],
    keywords: [],
    answer: null,
    ...set,
});

const read = (reply: Parameters<typeof fakeClaude>[0], request = "bougie in 30 mins", words = vocab) => {
    const claude = fakeClaude(reply);
    const onUsage = vi.fn();
    return { ...claude, onUsage, result: claudeParser(claude.client, settings, onUsage)(request, words) };
};

describe("the parser's request", () => {
    it("asks the set model once, with a cached system text and only the request as the user's words", async () => {
        const { create, result } = read({ text: answered() });
        await result;
        const [body, options] = create.mock.calls[0];
        expect(Object.keys(body).sort()).toEqual(["max_tokens", "messages", "model", "output_config", "system"]);
        expect(body).toMatchObject({
            model: "claude-haiku-5-5",
            max_tokens: 2048,
            output_config: { effort: "low", format: { type: "json_schema" } },
            system: [{ type: "text", text: parserSystem(vocab), cache_control: { type: "ephemeral" } }],
            messages: [{ role: "user", content: 'The reader typed: "bougie in 30 mins"' }],
        });
        expect(options).toMatchObject({ timeout: 5000, maxRetries: 0, signal: expect.any(AbortSignal) });
    });

    it("has the same system text and schema for two requests", async () => {
        const [a, b] = [read({ text: answered() }), read({ text: answered() }, "something else entirely")];
        await Promise.all([a.result, b.result]);
        const [one, two] = [a, b].map(({ create }) => create.mock.calls[0][0]);
        expect(two.system).toEqual(one.system);
        expect(JSON.stringify(two.output_config)).toBe(JSON.stringify(one.output_config));
    });

    it("names the site's categories, levels and default levels, and can't answer with others", async () => {
        const system = parserSystem(vocab);
        for (const c of vocab.categories) expect(system).toContain(`- ${c.slug}: ${c.name} (${c.blurb})`);
        expect(system).toContain('richness:normal is "Normal" (how it normally comes)');
        const { create, result } = read({ text: answered() });
        await result;
        const schema = JSON.stringify(create.mock.calls[0][0].output_config);
        expect(schema).toContain(JSON.stringify(vocab.categories.map((c) => c.slug)));
        expect(schema).toContain('"richness:fat-ass"');
    });

    it("has a valid schema, and examples without missing categories, when the site has no categories or scales", async () => {
        const none = { categories: [], scales: [] };
        expect(parserSystem(none)).not.toContain('"categories":["bougie"]');
        const { create, result } = read({ text: answered({ categories: ["x"], levels: ["y"] }) }, "dinner", none);
        expect(await result).toMatchObject({ ok: true, value: { filters: emptyFilters() } });
        expect(JSON.stringify(create.mock.calls[0][0].output_config)).not.toContain('"enum":[]');
    });
});

describe("the parser's answer", () => {
    it("becomes checked filters and a restatement", async () => {
        const text = answered({
            categories: ["bougie"],
            maxTotalMinutes: 30,
            minServes: 5000,
            answer: "bougie in 30 minutes?",
        });
        const { onUsage, result } = read({ text });
        expect(await result).toEqual({
            ok: true,
            value: {
                filters: { ...emptyFilters(), categories: ["bougie"], maxTotalMinutes: 30 },
                understood: true,
                restatement: "bougie in 30 minutes?",
            },
        });
        expect(onUsage).toHaveBeenCalledExactlyOnceWith(USAGE);
    });

    it.each(["see evil.com for more?", "line one\nline two?", "not a question"])(
        "keeps the filters but not a restatement like %j",
        async (answer) => {
            const { result } = read({ text: answered({ maxTotalMinutes: 30, answer }) });
            expect(await result).toMatchObject({ value: { filters: { maxTotalMinutes: 30 }, restatement: null } });
        },
    );

    it("says when the request isn't about food", async () => {
        const { result } = read({ text: answered({ understood: false, answer: "taxes?" }) });
        expect(await result).toEqual({
            ok: true,
            value: { filters: emptyFilters(), understood: false, restatement: null },
        });
    });

    const status = (Kind: typeof Anthropic.RateLimitError | typeof Anthropic.InternalServerError, code: number) =>
        new Kind(code as never, undefined, "nope", new Headers());
    it.each([
        ["a timeout", new Anthropic.APIConnectionTimeoutError()],
        ["a rate limit", status(Anthropic.RateLimitError, 429)],
        ["a server error", status(Anthropic.InternalServerError, 500)],
        ["a refusal", { text: answered(), stop: "refusal" }],
        ["a cut-off answer", { text: '{"understood":', stop: "max_tokens" }],
        ["an answer that broke the schema", { text: "{}", stop: "schema_enforcement_failed" }],
        ["text that isn't JSON", { text: "sure! here you go" }],
        ["no text", {}],
    ])("is a failure, with a reason that repeats nothing typed, on %s", async (_, reply) => {
        const result = await read(reply).result;
        expect(result.ok).toBe(false);
        expect(JSON.stringify(result)).not.toContain("bougie");
    });
});

describe("the fake parser", () => {
    it.each([
        [
            "bougie recipes that i can make in 30 mins",
            { categories: ["bougie"], maxTotalMinutes: 30 },
            "bougie in 30 minutes?",
        ],
        [
            "recipes with instant ramen that are cheap and fancy",
            { include: ["instant ramen"], costMax: 1, categories: ["instant"] },
            "cheap, fancy, and from a packet?",
        ],
        [
            "potluck dish i can make in less than 6 hrs and will last a 2hr drive",
            { maxTotalMinutes: 360, travelsHours: 2 },
            "potluck that survives a 2hr drive?",
        ],
        [
            "super expensive steak dinner quick",
            { costMin: 3, maxTotalMinutes: 30, keywords: ["steak"] },
            "going all out on steak?",
        ],
    ])("reads “%s”", async (request, filters, restatement) => {
        expect(await fakeParser(request, vocab)).toEqual({
            ok: true,
            value: { filters: { ...emptyFilters(), ...filters }, understood: true, restatement },
        });
    });

    it("fails on one request, and doesn't understand any other", async () => {
        expect(await fakeParser(FAKE_FAILS, vocab)).toMatchObject({ ok: false });
        const other = await fakeParser("anything else", vocab);
        expect(other.ok && !other.value.understood && isEmpty(other.value.filters)).toBe(true);
    });
});
