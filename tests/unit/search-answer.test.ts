import { describe, expect, it } from "vitest";
import { fixtures } from "@/content/seed";
import { decodeAddress, encodeAddress } from "@/search/address";
import { answerLine, checkRestatement, mayShowRestatement, templateAsk } from "@/search/answer";
import { buildVocab, emptyFilters, type SearchFilters } from "@/search/filters";

const vocab = buildVocab(fixtures.categories.categories, fixtures.scales.scales);
const f = (filters: Partial<SearchFilters>): SearchFilters => ({ ...emptyFilters(), ...filters });
const line = (a: { ask: string; reply: string }) => `${a.ask} ${a.reply}`;
const ziti = { name: "Baked ziti" };

const fresh = { requestOnly: true, via: "ai" as const, secFetchSite: "same-origin", answerSetting: true };

describe("checkRestatement", () => {
    it("keeps a short, plain question", () => {
        expect(checkRestatement("  potluck that survives a 2hr drive? ", true)).toBe(
            "potluck that survives a 2hr drive?",
        );
    });

    it.each([
        ["a web address", "bougie? see https://example.com?"],
        ["a bare domain", "bougie? check recipes.example.com?"],
        ["a bare domain of any ending", "bougie? check evil.info?"],
        ["an email address", "mail me at chef@example.com?"],
        ["a handle", "ask @chef about it?"],
        ["markup", "<b>bougie</b> in 30?"],
        ["more than 80 characters", `${"really ".repeat(12)}bougie?`],
        ["two lines", "bougie?\nin 30?"],
        ["no question mark", "bougie in 30."],
        ["nothing", ""],
    ])("drops one with %s", (_, text) => {
        expect(checkRestatement(text, true)).toBeNull();
    });

    it("keeps a decimal", () => {
        expect(checkRestatement("something fancy in 1.5 hr?", true)).toBe("something fancy in 1.5 hr?");
    });

    it("drops it when the request wasn't understood", () => {
        expect(checkRestatement("what's the weather?", false)).toBeNull();
    });

    it("drops a missing one", () => {
        expect(checkRestatement(null, true)).toBeNull();
    });
});

describe("mayShowRestatement", () => {
    it("allows a request typed into the site's own box that the AI just read", () => {
        expect(mayShowRestatement(fresh)).toBe(true);
    });

    it.each([
        ["a cache hit", { via: "cache" as const }],
        ["a keyword search", { via: "kw" as const }],
        ["an address with filters (shared, edited or crafted)", { requestOnly: false }],
        ["a q-only request from another site", { secFetchSite: "cross-site" }],
        ["a q-only request opened directly", { secFetchSite: "none" }],
        ["a q-only request with no header", { secFetchSite: undefined }],
        ["SEARCH_AI_ANSWER=off", { answerSetting: false }],
    ])("refuses %s", (_, change) => {
        expect(mayShowRestatement({ ...fresh, ...change })).toBe(false);
    });

    it("refuses a decoded canonical address, which always holds filters", () => {
        const canonical = encodeAddress({ q: "bougie in 30", via: "ai", filters: f({ categories: ["bougie"] }) });
        const address = decodeAddress(new URLSearchParams(canonical), vocab);
        expect(address.mode).toBe("filters");
        expect(mayShowRestatement({ ...fresh, requestOnly: address.mode === "request" })).toBe(false);
    });

    it("never reads a line from a crafted address", () => {
        const address = decodeAddress(new URLSearchParams("q=x&answer=buy+my+course%3F&time=30"), vocab);
        expect(JSON.stringify(address)).not.toContain("course");
    });
});

describe("templateAsk", () => {
    it("restates filters in the owner's voice", () => {
        expect(templateAsk(f({ categories: ["bougie"], maxTotalMinutes: 30 }), vocab)).toBe(
            "something bougie, under 30 min?",
        );
        expect(templateAsk(f({ categories: ["bougie"], maxTotalMinutes: 45 }), vocab)).toBe(
            "something bougie, under 45 min?",
        );
        expect(templateAsk(f({ maxTotalMinutes: 360, travelsHours: 2 }), vocab)).toBe("under 6 hr, travels 2 hr?");
        expect(templateAsk(f({ levels: ["richness:fat-ass"], maxTotalMinutes: 45, keywords: ["steak"] }), vocab)).toBe(
            "fat-ass steak, under 45 min?",
        );
        expect(templateAsk(f({ costMax: 1, include: ["egg"], keywords: ["ramen"] }), vocab)).toBe(
            "cheap ramen with egg?",
        );
        expect(templateAsk(f({ kind: "meal", costMin: 3 }), vocab)).toBe("a pricey meal?");
        expect(templateAsk(f({ minServes: 6 }), vocab)).toBe("feeds 6+?");
        expect(templateAsk(f({ exclude: ["mushrooms"] }), vocab)).toBe("something without mushrooms?");
        expect(templateAsk(f({}), vocab)).toBe("anything?");
    });
});

describe("answerLine", () => {
    it("pairs the AI's restatement with the site's pick", () => {
        const answer = answerLine({
            filters: f({ maxTotalMinutes: 360, travelsHours: 2 }),
            vocab,
            pick: ziti,
            via: "ai",
            restatement: "potluck that survives a 2hr drive?",
        });
        expect(line(answer)).toBe("potluck that survives a 2hr drive? go with the baked ziti.");
    });

    it("uses the template without a restatement, as on a shared address", () => {
        const answer = answerLine({
            filters: f({ maxTotalMinutes: 360, travelsHours: 2 }),
            vocab,
            pick: ziti,
            via: "ai",
        });
        expect(line(answer)).toBe("under 6 hr, travels 2 hr? go with the baked ziti.");
    });

    it("rebuilds the line from an edited chip", () => {
        const answer = answerLine({
            filters: f({ categories: ["bougie"], maxTotalMinutes: 45 }),
            vocab,
            pick: { name: "Restaurant mash" },
            via: "ai",
        });
        expect(line(answer)).toBe("something bougie, under 45 min? go with the restaurant mash.");
    });

    it("uses the template on a cache hit", () => {
        expect(answerLine({ filters: f({ categories: ["bougie"] }), vocab, pick: ziti, via: "cache" }).ask).toBe(
            "something bougie?",
        );
    });

    it("quotes a plain word back and says that's the pick", () => {
        const answer = answerLine({
            filters: f({ keywords: ["mash"] }),
            vocab,
            pick: { name: "Restaurant mash" },
            via: "kw",
            plainWords: "Mash",
        });
        expect(line(answer)).toBe("“mash”? that's the restaurant mash.");
    });

    it("says nothing fits, naming no pick", () => {
        const answer = answerLine({
            filters: f({ costMin: 3, maxTotalMinutes: 30, keywords: ["steak"] }),
            vocab,
            pick: undefined,
            via: "ai",
            restatement: "a fancy steak dinner in under 30?",
        });
        expect(line(answer)).toBe("a fancy steak dinner in under 30? nothing fits all of that.");
    });

    it("says smart search is down when the AI was expected but not used", () => {
        const filters = f({ keywords: ["steak"] });
        expect(
            line(answerLine({ filters, vocab, pick: { name: "Pan-seared steak" }, via: "kw", fallback: "down" })),
        ).toBe("smart search is down right now. plain word match: the pan-seared steak.");
        expect(answerLine({ filters, vocab, pick: undefined, via: "kw", fallback: "down" }).reply).toBe(
            "and nothing has those words in it.",
        );
    });

    it("says smart search is taking a breather when this visitor asked too often", () => {
        const filters = f({ keywords: ["steak"] });
        expect(
            line(answerLine({ filters, vocab, pick: { name: "Pan-seared steak" }, via: "kw", fallback: "busy" })),
        ).toBe("smart search is taking a breather, try again shortly. plain word match: the pan-seared steak.");
    });
});
