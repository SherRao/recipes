import { afterEach, describe, expect, it, vi } from "vitest";
import { costOf, createAiClient, readAiSettings, setAiClient } from "@/lib/ai";

afterEach(() => {
    vi.restoreAllMocks();
    setAiClient(undefined);
});

describe("AI settings", () => {
    it("default to Decision 12's values", () => {
        expect(readAiSettings({})).toEqual({
            apiKey: undefined,
            search: {
                mode: "off",
                model: "claude-haiku-5-5",
                effort: "low",
                timeoutMs: 5000,
                answer: true,
                dailyRequests: 300,
                dailyBudgetUsd: 2,
                ratePerMinute: 6,
                ratePerDay: 60,
                ipSalt: undefined,
            },
            estimates: {
                mode: "off",
                model: "claude-opus-5-5",
                effort: "low",
                timeoutMs: 30000,
                dailyBudgetUsd: 1,
                maxPerRun: 10,
            },
        });
    });

    it("read set values, and treat blank ones as unset", () => {
        const s = readAiSettings({
            ANTHROPIC_API_KEY: "sk-test",
            SEARCH_AI: "off",
            SEARCH_AI_MODEL: "claude-sonnet-5-6",
            SEARCH_AI_EFFORT: "medium",
            SEARCH_AI_TIMEOUT_MS: "8000",
            SEARCH_AI_ANSWER: "off",
            SEARCH_AI_DAILY_BUDGET_USD: "0.5",
            SEARCH_IP_SALT: "pepper",
            ESTIMATES_MAX_PER_RUN: "",
        });
        expect(s.apiKey).toBe("sk-test");
        expect(s.search).toMatchObject({
            mode: "off",
            model: "claude-sonnet-5-6",
            effort: "medium",
            timeoutMs: 8000,
            answer: false,
            dailyBudgetUsd: 0.5,
            ipSalt: "pepper",
        });
        expect(s.estimates.maxPerRun).toBe(10);
    });

    it.each([
        ["SEARCH_AI", "yes"],
        ["SEARCH_AI_EFFORT", "extreme"],
        ["SEARCH_AI_TIMEOUT_MS", "soon"],
        ["SEARCH_AI_DAILY_REQUESTS", "-1"],
        ["SEARCH_AI_DAILY_BUDGET_USD", "lots"],
        ["SEARCH_RATE_PER_MINUTE", "0"],
        ["SEARCH_AI_ANSWER", "true"],
        ["SEARCH_AI_MODEL", "Claude Opus"],
    ])("turn search off when %s is invalid, logging its name and not its value", (name, value) => {
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        const s = readAiSettings({ SEARCH_AI: "on", ESTIMATES_AI: "on", [name]: value });
        expect(s.search.mode).toBe("off");
        expect(s.estimates.mode).toBe("on");
        expect(error).toHaveBeenCalledTimes(1);
        expect(error.mock.calls[0][0]).toContain(name);
        expect(error.mock.calls[0][0]).not.toContain(value);
    });

    it("turn estimates off when one of theirs is invalid, leaving search on", () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const s = readAiSettings({ SEARCH_AI: "on", ESTIMATES_AI: "on", ESTIMATES_MAX_PER_RUN: "ten" });
        expect(s.estimates.mode).toBe("off");
        expect(s.search.mode).toBe("on");
    });

    it("refuse fake in production, turning that path off", () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        const s = readAiSettings({ VERCEL_ENV: "production", SEARCH_AI: "fake", ESTIMATES_AI: "fake" });
        expect(s.search.mode).toBe("off");
        expect(s.estimates.mode).toBe("off");
        expect(error).toHaveBeenCalledWith(expect.stringContaining("SEARCH_AI=fake"));
    });

    it("allow fake in a preview and locally", () => {
        expect(readAiSettings({ VERCEL_ENV: "preview", SEARCH_AI: "fake" }).search.mode).toBe("fake");
        expect(readAiSettings({ SEARCH_AI: "fake" }).search.mode).toBe("fake");
    });
});

describe("the AI client", () => {
    it("isn't created without a key", () => {
        expect(createAiClient(undefined)).toBeNull();
    });

    it("is created once with a key", () => {
        const client = createAiClient("sk-test");
        expect(client).not.toBeNull();
        expect(createAiClient("sk-test")).toBe(client);
    });
});

describe("call cost", () => {
    const usage = {
        input_tokens: 1_000,
        cache_creation_input_tokens: 2_000,
        cache_read_input_tokens: 10_000,
        output_tokens: 300,
    };

    it("prices an Opus call with cache writes and reads", () => {
        // 1000 × $4 + 2000 × $5 + 10000 × $0.20 + 300 × $20 per million = 4000 + 10000 + 2000 + 6000 µ$.
        expect(costOf("claude-opus-5-5", usage)).toBe(22_000);
    });

    it("prices a Haiku call with cache writes and reads", () => {
        // 1000 × 0.1 + 2000 × 0.125 + 10000 × 0.01 + 300 × 0.5 = 100 + 250 + 100 + 150 µ$.
        expect(costOf("claude-haiku-5-5", usage)).toBe(600);
    });

    it("rounds a fraction of a micro-dollar up", () => {
        expect(
            costOf("claude-haiku-5-5", {
                input_tokens: 1,
                output_tokens: 0,
                cache_creation_input_tokens: null,
                cache_read_input_tokens: null,
            }),
        ).toBe(1);
    });

    it("prices Opus 5.6 like Opus 5.5, and Sonnet 5.6 at half", () => {
        expect(costOf("claude-opus-5-6", usage)).toBe(22_000);
        // 1000 × 2 + 2000 × 2.5 + 10000 × 0.1 + 300 × 10 = 2000 + 5000 + 1000 + 3000 µ$.
        expect(costOf("claude-sonnet-5-6", usage)).toBe(11_000);
    });

    it("costs an unknown model at the highest rates, with a warning", () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        // 1000 × 10 + 2000 × 12.5 + 10000 × 0.25 + 300 × 50 = 10000 + 25000 + 2500 + 15000 µ$.
        expect(costOf("claude-opsu-5-5", usage)).toBe(52_500);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining("claude-opsu-5-5"));
    });
});
