import { describe, expect, it } from "vitest";
import { fixtures } from "@/content/seed";
import type { Recipe } from "@/content/types";
import { chipsFor } from "@/search/address";
import { buildVocab, emptyFilters, type SearchFilters } from "@/search/filters";
import { isPlainWords, knownWords, parseKeywords } from "@/search/keyword-parser";
import { buildSearchIndex } from "@/search/search-index";

const { categories } = fixtures.categories;
const { scales } = fixtures.scales;
const { recipes } = fixtures.recipes;
const vocab = buildVocab(categories, scales);
const f = (filters: Partial<SearchFilters>): SearchFilters => ({ ...emptyFilters(), ...filters });
const chips = (request: string) => chipsFor(parseKeywords(request, vocab), vocab).map((c) => c.label);

describe("parseKeywords", () => {
    it('reads "fat-ass steak under 45 min" as Richness: Fat-ass, under 45 min and steak', () => {
        expect(parseKeywords("fat-ass steak under 45 min", vocab)).toEqual(
            f({ levels: ["richness:fat-ass"], maxTotalMinutes: 45, keywords: ["steak"] }),
        );
        expect(chips("fat-ass steak under 45 min")).toEqual(["Richness: Fat-ass", "under 45 min", "steak"]);
    });

    it('reads "cheap ramen with egg" as $ only, with egg and ramen', () => {
        expect(parseKeywords("cheap ramen with egg", vocab)).toEqual(
            f({ costMax: 1, include: ["egg"], keywords: ["ramen"] }),
        );
    });

    describe("the brief's requests", () => {
        it("bougie recipes that i can make in 30 mins", () => {
            expect(parseKeywords("bougie recipes that i can make in 30 mins", vocab)).toEqual(
                f({ categories: ["bougie"], maxTotalMinutes: 30 }),
            );
        });

        it("recipes with instant ramen that are cheap AND fancy", () => {
            expect(parseKeywords("recipes with instant ramen that are cheap AND fancy", vocab)).toEqual(
                f({ include: ["instant ramen"], costMax: 1, keywords: ["fancy"] }),
            );
        });

        it("potluck dish i can make in less than 6 hrs and will last a 2hr drive", () => {
            expect(
                parseKeywords("potluck dish i can make in less than 6 hrs and will last a 2hr drive", vocab),
            ).toEqual(f({ maxTotalMinutes: 360, travelsHours: 2, keywords: ["potluck"] }));
        });

        it("super expensive steak dinner quick", () => {
            expect(parseKeywords("super expensive steak dinner quick", vocab)).toEqual(
                f({ costMin: 3, maxTotalMinutes: 30, keywords: ["steak"] }),
            );
        });
    });

    it("reads times in minutes and hours, with or without a word before them", () => {
        expect(parseKeywords("rice under 1.5 hours", vocab).maxTotalMinutes).toBe(90);
        expect(parseKeywords("something in 20 minutes", vocab).maxTotalMinutes).toBe(20);
        expect(parseKeywords("45 min dinner", vocab).maxTotalMinutes).toBe(45);
    });

    it("adds hours and minutes written together", () => {
        expect(parseKeywords("steak in 1 hr 30 min", vocab)).toEqual(f({ maxTotalMinutes: 90, keywords: ["steak"] }));
        expect(parseKeywords("under 1 hr 15 min", vocab)).toEqual(f({ maxTotalMinutes: 75 }));
        expect(parseKeywords("2 hours and 5 minutes", vocab)).toEqual(f({ maxTotalMinutes: 125 }));
        expect(parseKeywords("survives a 1 hr 30 min drive", vocab)).toEqual(f({ travelsHours: 1.5 }));
    });

    it("reads dollar signs and cost words", () => {
        expect(parseKeywords("$ dinner", vocab)).toEqual(f({ costMax: 1 }));
        expect(parseKeywords("$$ dinner", vocab)).toEqual(f({ costMin: 2, costMax: 2 }));
        expect(parseKeywords("$$$ steak", vocab)).toEqual(f({ costMin: 3, keywords: ["steak"] }));
        expect(parseKeywords("expensive steak", vocab).costMin).toBe(3);
    });

    it("reads category slugs and chip labels, kinds, levels by name or id, and exclusions", () => {
        expect(parseKeywords("mid but slaps", vocab)).toEqual(f({ categories: ["mid"] }));
        expect(parseKeywords("no-cook salad", vocab)).toEqual(f({ categories: ["no-cook"], keywords: ["salad"] }));
        expect(parseKeywords("spicy meals without mushrooms", vocab)).toEqual(
            f({ kind: "meal", levels: ["heat:spicy"], exclude: ["mushrooms"] }),
        );
        expect(parseKeywords("Healthy steak, no butter", vocab)).toEqual(
            f({ levels: ["richness:healthy"], exclude: ["butter"], keywords: ["steak"] }),
        );
    });

    it("drops stop words and reads nothing from nothing", () => {
        expect(parseKeywords("i want something to make", vocab)).toEqual(f({}));
        expect(parseKeywords("", vocab)).toEqual(f({}));
    });
});

describe("plain words", () => {
    // The fixtures' instant ramen is "Shin ramyun, but fancy", so a recipe that says "ramen" stands in for one.
    const ramen: Recipe = {
        ...recipes.find((r) => r.slug === "fancy-shin-ramyun")!,
        slug: "ramen-bowl",
        name: "Ramen bowl",
    };
    const index = buildSearchIndex({ categories, scales, recipes: [...recipes, ramen] });
    const known = knownWords(index, vocab);

    it.each(["ramen", "steamed rice", "mash", "Mash!", "fat-ass", "bougie", "eggs", "garlic butter"])(
        "%s is plain",
        (request) => {
            expect(isPlainWords(request, known)).toBe(true);
        },
    );

    it.each([
        "steak under 30",
        "bougie recipes that i can make in 30 mins",
        "potluck",
        "cheap ramen with egg",
        "",
        "steak night",
    ])("%s isn't", (request) => {
        expect(isPlainWords(request, known)).toBe(false);
    });
});
