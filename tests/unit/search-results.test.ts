import { describe, expect, it } from "vitest";
import { fixtures } from "@/content/seed";
import { buildVocab, emptyFilters } from "@/search/filters";
import { toFind } from "@/search/finds";
import { search } from "@/search/match";
import { resultHref, versionLabel } from "@/search/results";
import { buildSearchIndex } from "@/search/search-index";

const vocab = buildVocab(fixtures.categories.categories, fixtures.scales.scales);
const index = buildSearchIndex({
    categories: fixtures.categories.categories,
    scales: fixtures.scales.scales,
    recipes: fixtures.recipes.recipes,
    meals: fixtures.meals.meals,
    estimates: { "plain-steamed-rice": { totalMinutes: 25 }, "mapo-tofu": { travelsWell: true, holdsHours: 2 } },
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

describe("a meal as a result", () => {
    const [night] = search(index, { ...emptyFilters(), kind: "meal", keywords: ["steak"] });

    it("links to its own dish page, at the version that matched", () => {
        expect(resultHref(night, vocab)).toBe("/meals/steak-night");
        const [fatAss] = search(index, { ...emptyFilters(), kind: "meal", levels: ["richness:fat-ass"] });
        expect(resultHref(fatAss, vocab)).toBe("/meals/steak-night?richness=fat-ass");
    });

    it("says it's a meal and how many dishes it has", () => {
        expect(toFind(night, { ...emptyFilters(), kind: "meal" }, vocab).details[0]).toEqual({
            key: "kind",
            text: "meal, 4 dishes",
            hit: true,
        });
    });
});

describe("an estimate in a result", () => {
    it("is marked, and says so to screen readers", () => {
        const filters = { ...emptyFilters(), maxTotalMinutes: 30, keywords: ["steamed rice"] };
        const [rice] = search(index, filters);
        expect(toFind(rice, filters, vocab).details).toEqual([
            { key: "time", text: "~25\u00a0min", spoken: "about 25 minutes, estimated", hit: true, estimated: true },
        ]);
    });

    it("marks how long a dish travels", () => {
        const filters = { ...emptyFilters(), travelsHours: 2, keywords: ["tofu"] };
        const [tofu] = search(index, filters);
        expect(toFind(tofu, filters, vocab).details.at(-1)).toEqual({
            key: "travels",
            text: "~travels 2 hr",
            spoken: "travels about 2\u00a0hours, estimated",
            hit: true,
            estimated: true,
        });
    });
});
