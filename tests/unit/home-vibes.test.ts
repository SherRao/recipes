import { describe, expect, it } from "vitest";
import { fixtures } from "@/content/seed";
import type { Recipe } from "@/content/types";
import { vibes } from "@/home/vibes";

const { categories } = fixtures.categories;
const { recipes } = fixtures.recipes;
const { meals } = fixtures.meals;
const dish = (slug: string, category: string, alsoIn: string[] = []): Recipe => ({
    ...recipes[0],
    slug,
    category,
    alsoIn,
    photo: { src: `/fixtures/${slug}.webp`, alt: slug },
});

describe("the vibe sheet's tiles", () => {
    it("are all recipes, then each listed category in the owner's order, with every recipe and meal listed there counted", () => {
        const withEmpty = [...categories, { slug: "drinks", name: "Drinks.", short: "drinks", blurb: "soon." }];
        expect(vibes(withEmpty, recipes, meals).map((v) => [v.name, v.href, v.count])).toEqual([
            ["all recipes", "/recipes", 8],
            ["bougie", "/categories/bougie", 3],
            ["instant", "/categories/instant", 1],
            ["no-cook", "/categories/no-cook", 2],
            ["mid but slaps", "/categories/mid", 2],
            ["crowd", "/categories/crowd", 4],
        ]);
        expect(vibes(categories, recipes, meals)[0].blurb).toBe("every vibe at once.");
        expect(vibes(categories, [], [])).toEqual([]);
    });

    it("each have a photo no other tile uses, from their own recipes and meals", () => {
        const covers = vibes(categories, recipes, meals).map((v) => v.cover.src);
        expect(new Set(covers).size).toBe(covers.length);
    });

    it("include a category that lists only a meal, with the meal's photo", () => {
        const drinks = { slug: "drinks", name: "Drinks.", short: "drinks", blurb: "soon." };
        const party = { ...meals[0], slug: "party", category: "drinks" };
        const tile = vibes([...categories, drinks], recipes, [party]).find((v) => v.name === "drinks");
        expect(tile).toMatchObject({ count: 1, cover: { src: "/fixtures/steak-night.webp" } });
        // A meal with no category is counted nowhere.
        expect(vibes(categories, recipes, [{ ...party, category: "" }])[0].count).toBe(7);
    });

    it("give up a first choice when another tile has no other photo, and repeat only when they must", () => {
        // Bougie would take a, the only one instant has.
        const list = [dish("a", "bougie", ["instant"]), dish("b", "bougie")];
        const byName = (all: Recipe[]) =>
            Object.fromEntries(vibes(categories, all, []).map((v) => [v.name, v.cover.alt])) as Record<string, string>;
        expect(byName(list)).toMatchObject({ bougie: "b", instant: "a" });
        expect(byName([dish("a", "bougie", ["instant"])])).toEqual({ "all recipes": "a", bougie: "a", instant: "a" });
    });
});
