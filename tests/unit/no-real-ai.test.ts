import { describe, expect, it } from "vitest";

// No test may reach the real Claude API (add-prompt-search design.md Decision 15). A key in the test environment is
// only allowed alongside the canned parser.
describe("the test environment", () => {
    it("has no Claude API key unless search is faked", () => {
        const hasKey = Boolean(process.env.ANTHROPIC_API_KEY?.trim());
        expect(hasKey && process.env.SEARCH_AI !== "fake", "ANTHROPIC_API_KEY is set without SEARCH_AI=fake").toBe(
            false,
        );
    });
});
