import { describe, expect, it } from "vitest";
import { fixtures } from "@/content/seed";
import { buildVocab, emptyFilters, isEmpty, sanitizeFilters } from "@/search/filters";

const vocab = buildVocab(fixtures.categories.categories, fixtures.scales.scales);

describe("the search vocabulary", () => {
    it("lists the owner's categories and scales in his order", () => {
        expect(vocab.categories.map((c) => c.slug)).toEqual(["bougie", "instant", "no-cook", "mid", "crowd"]);
        expect(vocab.scales.map((s) => s.id)).toEqual(["richness", "heat"]);
        expect(vocab.scales[0].levels.find((l) => l.default)?.id).toBe("normal");
    });
});

describe("sanitizeFilters", () => {
    it("keeps valid filters as they are", () => {
        const filters = {
            kind: "meal",
            categories: ["bougie"],
            maxTotalMinutes: 30,
            maxHandsOnMinutes: 20,
            costMin: 2,
            costMax: 2,
            include: ["instant ramen"],
            exclude: ["mushrooms"],
            minServes: 6,
            travelsHours: 2,
            levels: ["richness:fat-ass"],
            keywords: ["steak"],
        };
        expect(sanitizeFilters(filters, vocab)).toEqual(filters);
    });

    it("reads nothing from nothing, and from nulls", () => {
        expect(sanitizeFilters(undefined, vocab)).toEqual(emptyFilters());
        expect(sanitizeFilters("steak", vocab)).toEqual(emptyFilters());
        const nulls = { kind: null, maxTotalMinutes: null, costMin: null, categories: [], levels: [] };
        expect(isEmpty(sanitizeFilters(nulls, vocab))).toBe(true);
    });

    it("drops category slugs the site doesn't have and keeps the rest", () => {
        const f = sanitizeFilters({ categories: ["fancy", "bougie", "Instant"], maxTotalMinutes: 30 }, vocab);
        expect(f.categories).toEqual(["bougie", "instant"]);
        expect(f.maxTotalMinutes).toBe(30);
    });

    it("drops level tokens for scales or levels the site doesn't have, and anything that isn't a token", () => {
        const f = sanitizeFilters(
            { levels: ["sweetness:sweet", "richness:extra", "fat-ass", "heat:spicy", "richness:healthy"] },
            vocab,
        );
        expect(f.levels).toEqual(["heat:spicy", "richness:healthy"]);
    });

    it("keeps only the first level for a scale", () => {
        expect(sanitizeFilters({ levels: ["richness:fat-ass", "richness:healthy"] }, vocab).levels).toEqual([
            "richness:fat-ass",
        ]);
    });

    it("swaps a reversed cost range", () => {
        // $$$ to $$ reads as $$ to $$$, which is "$$ at least".
        const a = sanitizeFilters({ costMin: 3, costMax: 2 }, vocab);
        expect([a.costMin, a.costMax]).toEqual([2, undefined]);
        // $$ to $ reads as $ to $$, which is "$$ at most".
        const b = sanitizeFilters({ costMin: 2, costMax: 1 }, vocab);
        expect([b.costMin, b.costMax]).toEqual([undefined, 2]);
    });

    it("drops cost bounds that narrow nothing", () => {
        const f = sanitizeFilters({ costMin: 1, costMax: 3 }, vocab);
        expect([f.costMin, f.costMax]).toEqual([undefined, undefined]);
    });

    it.each([
        ["maxTotalMinutes", 0],
        ["maxTotalMinutes", 2881],
        ["maxHandsOnMinutes", -5],
        ["minServes", 0],
        ["minServes", 101],
        ["minServes", 2.5],
        ["travelsHours", 0.25],
        ["travelsHours", 49],
        ["costMin", 4],
        ["costMax", 0],
        ["maxTotalMinutes", "30"],
        ["maxTotalMinutes", Number.NaN],
    ])("drops %s of %s", (field, value) => {
        expect(isEmpty(sanitizeFilters({ [field]: value }, vocab))).toBe(true);
    });

    it("keeps numbers at their bounds, and rounds minutes to whole ones", () => {
        expect(
            sanitizeFilters(
                { maxTotalMinutes: 2880, maxHandsOnMinutes: 89.6, minServes: 100, travelsHours: 0.5 },
                vocab,
            ),
        ).toMatchObject({ maxTotalMinutes: 2880, maxHandsOnMinutes: 90, minServes: 100, travelsHours: 0.5 });
    });

    it("trims and lowercases terms and removes duplicates", () => {
        const f = sanitizeFilters(
            { include: ["  Instant   Ramen ", "instant ramen", "", 7], keywords: ["Steak"] },
            vocab,
        );
        expect(f.include).toEqual(["instant ramen"]);
        expect(f.keywords).toEqual(["steak"]);
    });

    it("caps each list at 5 entries of at most 40 characters", () => {
        const f = sanitizeFilters(
            {
                keywords: ["a", "b", "c", "d", "e", "f"],
                exclude: ["x".repeat(41), "y".repeat(40)],
                categories: ["one", "two", "three", "four", "five", "crowd"],
            },
            vocab,
        );
        expect(f.keywords).toEqual(["a", "b", "c", "d", "e"]);
        expect(f.exclude).toEqual(["y".repeat(40)]);
        // Unknown slugs are dropped before the cap, so they can't crowd out a real one.
        expect(f.categories).toEqual(["crowd"]);
    });

    it("drops an unknown kind", () => {
        expect(sanitizeFilters({ kind: "dessert" }, vocab).kind).toBeUndefined();
    });
});
