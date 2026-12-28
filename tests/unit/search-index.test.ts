import { describe, expect, it } from "vitest";
import { fixtures } from "@/content/seed";
import type { Scale } from "@/content/types";
import { buildSearchIndex, combinationsOf, MAX_COMBINATIONS } from "@/search/search-index";

const content = {
    categories: fixtures.categories.categories,
    scales: fixtures.scales.scales,
    recipes: fixtures.recipes.recipes,
};
const index = buildSearchIndex(content);
const entry = (slug: string) => index.find((e) => e.slug === slug)!;

describe("the search index", () => {
    it("has one entry per recipe, in section order", () => {
        expect(index.map((e) => e.slug)).toEqual(fixtures.recipes.recipes.map((r) => r.slug));
        expect(index.every((e) => e.kind === "recipe")).toBe(true);
    });

    it("gives steak three combinations, default first", () => {
        const steak = entry("pan-seared-steak");
        expect(steak.combinations.map((c) => c.levels.richness)).toEqual(["normal", "healthy", "fat-ass"]);
        expect(steak.combinations.map((c) => c.isDefault)).toEqual([true, false, false]);
    });

    it("gives mapo tofu nine combinations, default first", () => {
        const tofu = entry("mapo-tofu");
        expect(tofu.combinations).toHaveLength(9);
        expect(tofu.combinations[0].levels).toEqual({ richness: "normal", heat: "mild" });
        expect(new Set(tofu.combinations.map((c) => JSON.stringify(c.levels))).size).toBe(9);
    });

    it("gives a recipe with no scales its one version", () => {
        expect(entry("plain-steamed-rice").combinations).toHaveLength(1);
    });

    it("works out each combination's shown ingredients and details with the levels' overrides", () => {
        const fatAss = entry("pan-seared-steak").combinations.find((c) => c.levels.richness === "fat-ass")!;
        expect(fatAss.ingredients).toContain("unsalted butter");
        expect(fatAss.ingredients).not.toContain("striploin steaks");
        expect(fatAss.details).toMatchObject({ totalMinutes: 45, cost: 3 });
        expect(entry("pan-seared-steak").combinations[0].ingredients).not.toContain("unsalted butter");
    });

    it("keeps names and categories for keywords, normalized", () => {
        const steak = entry("pan-seared-steak");
        expect(steak.nameText).toBe("pan seared steak");
        expect(steak.categories).toEqual(["bougie", "crowd"]);
        expect(steak.categoryText).toContain("bougie");
        expect(entry("plain-steamed-rice")).toMatchObject({ category: undefined, categories: [] });
    });

    it("ranks entries by their main category's place, with none last", () => {
        expect(entry("pan-seared-steak").categoryRank).toBe(0);
        expect(entry("plain-steamed-rice").categoryRank).toBeGreaterThan(entry("chimichurri").categoryRank);
    });

    it("indexes Steak night's default plate, at the levels its dishes use", () => {
        const withMeals = buildSearchIndex({ ...content, meals: fixtures.meals.meals });
        const night = withMeals.find((e) => e.slug === "steak-night")!;
        expect(night).toMatchObject({ kind: "meal", dishes: 4, scales: ["richness"], categories: ["bougie"] });
        // Gochujang glaze has a heat, but it isn't on the default plate.
        expect(night.combinations.map((c) => c.levels)).toEqual([
            { richness: "normal" },
            { richness: "healthy" },
            { richness: "fat-ass" },
        ]);
        expect(night.combinations[0]).toMatchObject({
            details: { serves: 2, totalMinutes: 100, handsOnMinutes: 60, cost: 2 },
            estimated: [],
        });
        expect(night.combinations[2].details).toMatchObject({ totalMinutes: 115, cost: 3 });
        // The veg's own olive oil is skipped for this meal, and dijon added to it.
        expect(night.combinations[0].ingredients).toContain("dijon mustard");
    });

    it("leaves out what a meal skips and lists what it adds", () => {
        const [stored] = fixtures.meals.meals;
        const veg = stored.slots.find((s) => s.id === "veg")!.options[0];
        const only = { ...stored, slots: [{ ...stored.slots.find((s) => s.id === "veg")!, options: [veg] }] };
        const [night] = buildSearchIndex({ ...content, recipes: content.recipes, meals: [only] }).filter(
            (e) => e.kind === "meal",
        );
        expect(entry("seared-mixed-veg").combinations[0].ingredients).toContain("olive oil");
        expect(night.combinations[0].ingredients).not.toContain("olive oil");
        expect(night.dishes).toBe(1);
    });

    it("fills blanks from estimates, marked, and a meal's from its dishes'", () => {
        const [stored] = fixtures.meals.meals;
        const riced = {
            ...stored,
            slots: stored.slots.map((s) => ({
                ...s,
                options: s.options.map((o) => ({
                    ...o,
                    default: s.id === "starch" ? o.recipe === "plain-steamed-rice" : o.default,
                })),
            })),
        };
        const estimates = { "plain-steamed-rice": { totalMinutes: 25 } };
        const index = buildSearchIndex({ ...content, meals: [riced], estimates });
        const first = (slug: string) => index.find((e) => e.slug === slug)!.combinations[0];
        expect(first("plain-steamed-rice")).toMatchObject({
            details: { totalMinutes: 25 },
            estimated: ["totalMinutes"],
        });
        expect(first("steak-night")).toMatchObject({ details: { totalMinutes: 80 }, estimated: ["totalMinutes"] });
    });

    it("caps combinations at 64: past it, the default and every single-scale change", () => {
        const scale = (id: string): Scale => ({
            id,
            name: id,
            levels: ["a", "b", "c", "d", "e"].map((l, i) => ({ id: l, name: l, default: i === 0 })),
        });
        // 5 × 5 × 5 = 125 combinations, over the cap.
        const combos = combinationsOf([scale("x"), scale("y"), scale("z")]);
        expect(5 ** 3).toBeGreaterThan(MAX_COMBINATIONS);
        expect(combos).toHaveLength(1 + 3 * 4);
        expect(combos[0]).toEqual({ x: "a", y: "a", z: "a" });
        expect(combos.every((c) => Object.values(c).filter((l) => l !== "a").length <= 1)).toBe(true);
        // 4 × 4 × 4 = 64 is kept whole.
        const four = (id: string): Scale => ({ ...scale(id), levels: scale(id).levels.slice(0, 4) });
        expect(combinationsOf([four("x"), four("y"), four("z")])).toHaveLength(64);
    });
});
