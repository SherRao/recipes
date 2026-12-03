import { describe, expect, it } from "vitest";
import { fixtures } from "@/content/seed";
import { buildVocab, emptyFilters } from "@/search/filters";
import { search } from "@/search/match";
import { resultHref, versionLabel } from "@/search/results";
import { buildSearchIndex } from "@/search/search-index";

const vocab = buildVocab(fixtures.categories.categories, fixtures.scales.scales);
const index = buildSearchIndex({
    categories: fixtures.categories.categories,
    scales: fixtures.scales.scales,
    recipes: fixtures.recipes.recipes,
});

describe("a result's link and label", () => {
    it("carry the matched version's levels the way dish pages write them", () => {
        const [steak] = search(index, { ...emptyFilters(), levels: ["richness:fat-ass"], keywords: ["steak"] });
        expect(resultHref(steak, vocab)).toBe("/recipes/pan-seared-steak?richness=fat-ass");
        expect(versionLabel(steak, vocab)).toBe("fat-ass version");
    });

    it("name both levels when two aren't the default", () => {
        const [tofu] = search(index, {
            ...emptyFilters(),
            levels: ["richness:healthy", "heat:spicy"],
            keywords: ["tofu"],
        });
        expect(resultHref(tofu, vocab)).toBe("/recipes/mapo-tofu?richness=healthy&heat=spicy");
        expect(versionLabel(tofu, vocab)).toBe("healthy and spicy version");
    });

    it("are plain at the default levels", () => {
        const [rice] = search(index, { ...emptyFilters(), keywords: ["steamed rice"] });
        expect(resultHref(rice, vocab)).toBe("/recipes/plain-steamed-rice");
        expect(versionLabel(rice, vocab)).toBeUndefined();
    });
});
