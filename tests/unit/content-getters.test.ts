import { cacheLife, cacheTag } from "next/cache";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getCategories, getMeals, getRecipes, getScales, getSite, getSiteName, loadSectionForEditing } from "@/content";
import { createFixturesRepository, setRepository, type ContentRepository } from "@/content/repository";
import { fixtures } from "@/content/seed";
import { gallery, listedCategories, mainCategory, listedIn } from "@/content/select";

const empty: ContentRepository = {
    get: async () => null,
    getVersioned: async () => null,
    save: async () => "1",
    listRevisions: async () => [],
    getRevision: async () => null,
};

describe("content getters", () => {
    afterEach(() => {
        setRepository(undefined);
        vi.restoreAllMocks();
    });

    it("return each section from the store, tagged per section and cached until expired", async () => {
        setRepository(createFixturesRepository());
        expect(await getSite()).toEqual(fixtures.site);
        expect(await getCategories()).toEqual(fixtures.categories.categories);
        expect(await getScales()).toEqual(fixtures.scales.scales);
        expect(await getRecipes()).toEqual(fixtures.recipes.recipes);
        expect(await getMeals()).toEqual(fixtures.meals.meals);
        for (const key of ["site", "categories", "scales", "recipes", "meals"]) {
            expect(cacheTag).toHaveBeenCalledWith(`content:${key}`);
        }
        expect(cacheLife).toHaveBeenCalledWith("max");
    });

    it("throw on a schema-invalid row instead of returning partial data", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const repo = createFixturesRepository();
        const broken = structuredClone(fixtures.recipes) as { recipes: Record<string, unknown>[] };
        delete broken.recipes[0].photo;
        await repo.save("recipes", broken);
        setRepository(repo);
        await expect(getRecipes()).rejects.toThrow(/failed its schema/);
        // A valid section in the same store still reads.
        expect(await getSite()).toEqual(fixtures.site);
    });

    it("throw when the store can't be reached, so the last good cache entry keeps serving", async () => {
        const down = new Error("connect ECONNREFUSED");
        setRepository({ ...empty, getVersioned: async () => Promise.reject(down) });
        await expect(getRecipes()).rejects.toBe(down);
        // Pages that have to open anyway fall back to a name.
        expect(await getSiteName()).toBe("recipes");
    });

    it("throw when a section was never saved", async () => {
        setRepository(empty);
        await expect(getCategories()).rejects.toThrow(/not been saved/);
    });

    it("read a meals section that was never saved as no meals, so a release can go out before it's created", async () => {
        const { meals, ...rest } = fixtures;
        void meals;
        setRepository(createFixturesRepository(rest));
        expect(await getMeals()).toEqual([]);
        expect(await getRecipes()).toEqual(fixtures.recipes.recipes);
    });

    it("throw on a schema-invalid meals section rather than read it as none", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const repo = createFixturesRepository();
        await repo.save("meals", { meals: [{ slug: "steak-night" }] });
        setRepository(repo);
        await expect(getMeals()).rejects.toThrow(/failed its schema/);
    });

    it("loading for the editor keeps an invalid section, with its problems, so it can be fixed", async () => {
        const repo = createFixturesRepository();
        const broken = structuredClone(fixtures.categories);
        broken.categories[0].short = "";
        await repo.save("categories", broken);
        setRepository(repo);
        const { data, issues } = await loadSectionForEditing("categories");
        expect(data).toEqual(broken);
        expect(issues.map((i) => i.path)).toEqual(["categories.0.short"]);
        expect(await loadSectionForEditing("site")).toEqual({
            data: fixtures.site,
            issues: [],
            missing: false,
            version: "0",
        });
    });
});

describe("lenient selection for pages", () => {
    const { categories } = fixtures.categories;
    const { recipes } = fixtures.recipes;

    it("reads an unknown category as none, and lists the recipe nowhere", () => {
        const stray = { ...recipes[0], slug: "stray", category: "gone", alsoIn: ["crowd"] };
        expect(mainCategory(stray, categories)).toBeUndefined();
        expect(listedIn("crowd", [...recipes, stray], categories).map((r) => r.slug)).not.toContain("stray");
    });

    it("lists a category's main and extra recipes once each, in the recipes section's order", () => {
        expect(listedIn("crowd", recipes, categories).map((r) => r.slug)).toEqual([
            "pan-seared-steak",
            "mapo-tofu",
            "crispy-smashed-potatoes",
            "chimichurri",
        ]);
    });

    it("groups the home page by main category, every recipe once, leaving out uncategorized ones", () => {
        const withEmpty = [...categories, { slug: "drinks", name: "Drinks.", short: "drinks", blurb: "soon." }];
        const groups = gallery(withEmpty, recipes);
        expect(groups.map((g) => [g.category.slug, g.recipes.map((r) => r.slug)])).toEqual([
            ["bougie", ["pan-seared-steak"]],
            ["instant", ["fancy-shin-ramyun"]],
            ["no-cook", ["cucumber-tomato-salad", "chimichurri"]],
            ["mid", ["mapo-tofu", "restaurant-mash"]],
            ["crowd", ["crispy-smashed-potatoes"]],
        ]);
        expect(groups.flatMap((g) => g.recipes.map((r) => r.slug))).not.toContain("plain-steamed-rice");
    });

    it("lists a meal in its categories and groups, and gives one with only a meal a group and a chip", () => {
        const drinks = { slug: "drinks", name: "Drinks.", short: "drinks", blurb: "soon." };
        const [steakNight] = fixtures.meals.meals;
        const party = { ...steakNight, slug: "party", category: "drinks", alsoIn: ["mid"] };
        const hidden = { ...steakNight, slug: "hidden", category: "" };
        const meals = [party, steakNight, hidden];
        const groups = gallery([...categories, drinks], recipes, meals);
        expect(groups.filter((g) => g.meals.length).map((g) => [g.category.slug, g.meals.map((m) => m.slug)])).toEqual([
            ["bougie", ["steak-night"]],
            ["drinks", ["party"]],
        ]);
        expect(listedIn("mid", meals, categories.concat(drinks)).map((m) => m.slug)).toEqual(["party"]);
        expect(listedCategories([...categories, drinks], [...meals, ...recipes]).at(-1)?.slug).toBe("drinks");
        // Without meals there are none, so today's picks stay recipes.
        expect(gallery(categories, recipes).every((g) => g.meals.length === 0)).toBe(true);
    });

    it("gives a chip to every category with a main or extra recipe, but none to an empty one", () => {
        const withEmpty = [...categories, { slug: "drinks", name: "Drinks.", short: "drinks", blurb: "soon." }];
        expect(listedCategories(withEmpty, recipes).map((c) => c.slug)).toEqual([
            "bougie",
            "instant",
            "no-cook",
            "mid",
            "crowd",
        ]);
    });

    it("keeps a category with only extra recipes in the chips but not in the home page's groups", () => {
        const onlyExtras = recipes.map((r) => (r.category === "crowd" ? { ...r, category: "mid" } : r));
        expect(listedIn("crowd", onlyExtras, categories).length).toBeGreaterThan(0);
        expect(listedCategories(categories, onlyExtras).map((c) => c.slug)).toContain("crowd");
        expect(gallery(categories, onlyExtras).map((g) => g.category.slug)).not.toContain("crowd");
    });
});
