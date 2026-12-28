import { describe, expect, it } from "vitest";
import { fixtures } from "@/content/seed";
import type { Recipe } from "@/content/types";
import { buildVocab, emptyFilters, type SearchFilters } from "@/search/filters";
import { matchEntry, relax, search, termMatches } from "@/search/match";
import { buildSearchIndex, type IndexEntry } from "@/search/search-index";

const categories = fixtures.categories.categories;
const scales = fixtures.scales.scales;
// These cases list exact results, so they leave out the dishes that came with Steak night.
const mealOnly = ["seared-mixed-veg", "dijon-worcestershire-pan-sauce", "soy-butter-pan-sauce", "gochujang-glaze"];
const recipes = fixtures.recipes.recipes.filter((r) => !mealOnly.includes(r.slug));
const vocab = buildVocab(categories, scales);
const index = buildSearchIndex({ categories, scales, recipes });
const f = (filters: Partial<SearchFilters>): SearchFilters => ({ ...emptyFilters(), ...filters });
const entry = (slug: string, from = index) => from.find((e) => e.slug === slug)!;
const slugs = (filters: Partial<SearchFilters>, from = index) => search(from, f(filters)).map((r) => r.entry.slug);

/** A copy of a fixture recipe under a new slug and name, with changes. */
const variant = (slug: string, from: string, changes: Partial<Recipe>): Recipe => ({
    ...recipes.find((r) => r.slug === from)!,
    slug,
    name: slug.replace(/-/g, " "),
    ...changes,
});

/**
 * Steak night as a meal's default plate would be indexed (add-meals isn't built yet): steak, mash and chimichurri,
 * with butter in the mash at every level, no category, and details worked out from its dishes.
 */
const steakNight: IndexEntry = {
    kind: "meal",
    slug: "steak-night",
    name: "Steak night",
    photo: recipes[0].photo,
    category: undefined,
    categories: [],
    nameText: "steak night",
    categoryText: [],
    categoryRank: Number.MAX_SAFE_INTEGER,
    position: 0,
    scales: ["richness"],
    dishes: 3,
    combinations: ["normal", "healthy", "fat-ass"].map((level, i) => ({
        levels: { richness: level },
        isDefault: i === 0,
        ingredients: ["striploin steaks", "unsalted butter", "yukon gold potatoes", "flat leaf parsley"],
        details: { serves: 2, totalMinutes: 70, handsOnMinutes: 50, cost: level === "fat-ass" ? 3 : 2 },
        estimated: [],
    })),
};

describe("termMatches", () => {
    it("matches whole words in order, plural-insensitive", () => {
        expect(termMatches("instant ramen", "instant ramen noodles 1 pack")).toBe(true);
        expect(termMatches("Instant Ramen", "instant ramen noodles 1 pack")).toBe(true);
        expect(termMatches("ramen instant", "instant ramen noodles")).toBe(false);
        expect(termMatches("ram", "instant ramen noodles")).toBe(false);
        expect(termMatches("mushroom", "shiitake mushrooms")).toBe(true);
        expect(termMatches("eggs", "egg")).toBe(true);
        expect(termMatches("tomato", "heirloom tomatoes")).toBe(true);
    });

    it.each([
        ["anchovy", "anchovies"],
        ["cherry", "cherries"],
        ["chili", "chilies"],
    ])("matches %s and %s both ways", (one, many) => {
        expect(termMatches(one, `tinned ${many}`)).toBe(true);
        expect(termMatches(many, `one ${one}`)).toBe(true);
    });
});

describe("matchEntry: what each filter means", () => {
    it("leaves out a recipe that lists an excluded ingredient at every level", () => {
        const mushy = variant("mushroom-steak", "pan-seared-steak", {
            ingredients: [...recipes[0].ingredients, { id: "mushrooms", item: "cremini mushrooms", levels: [] }],
        });
        const withMushrooms = buildSearchIndex({ categories, scales, recipes: [...recipes, mushy] });
        expect(slugs({ exclude: ["mushrooms"] }, withMushrooms)).not.toContain("mushroom-steak");
        // Mapo tofu only has mushrooms at Healthy, so it matches at its default.
        expect(matchEntry(entry("mapo-tofu"), f({ exclude: ["mushrooms"] }))?.combination.isDefault).toBe(true);
    });

    it("fails a time filter on a blank time", () => {
        expect(matchEntry(entry("plain-steamed-rice"), f({ maxTotalMinutes: 120 }))).toBeNull();
    });

    it("passes a time filter on an estimated time, marking the result", () => {
        const rice = entry("plain-steamed-rice");
        const estimated: IndexEntry = {
            ...rice,
            combinations: [
                { ...rice.combinations[0], details: { serves: 2, totalMinutes: 25 }, estimated: ["totalMinutes"] },
            ],
        };
        expect(matchEntry(estimated, f({ maxTotalMinutes: 30 }))).not.toBeNull();
        expect(search([estimated], f({ maxTotalMinutes: 30 }))[0].estimatedHits).toBe(1);
    });

    it("finds fat-ass steak at its Fat-ass version", () => {
        const m = matchEntry(entry("pan-seared-steak"), f({ levels: ["richness:fat-ass"], keywords: ["steak"] }));
        expect(m?.combination.levels).toEqual({ richness: "fat-ass" });
    });

    it("finds $$$ steak through its Fat-ass version", () => {
        const m = matchEntry(entry("pan-seared-steak"), f({ costMin: 3, keywords: ["steak"] }));
        expect(m?.combination.levels).toEqual({ richness: "fat-ass" });
        expect(m?.combination.details.cost).toBe(3);
    });

    it("finds steak without butter at its default", () => {
        const m = matchEntry(entry("pan-seared-steak"), f({ exclude: ["butter"], keywords: ["steak"] }));
        expect(m?.combination.isDefault).toBe(true);
    });

    it("leaves plain steamed rice out of a Healthy search, since it uses no scales", () => {
        expect(slugs({ levels: ["richness:healthy"] })).not.toContain("plain-steamed-rice");
        expect(slugs({ levels: ["richness:healthy"] })).toContain("pan-seared-steak");
    });

    it("leaves Steak night out when butter is excluded and its plate uses it at every level", () => {
        expect(matchEntry(steakNight, f({ exclude: ["butter"] }))).toBeNull();
        expect(slugs({ keywords: ["steak"], exclude: ["butter"] }, [...index, steakNight])).toEqual([
            "pan-seared-steak",
        ]);
    });

    it("matches an include term against a longer ingredient line", () => {
        const ramen = variant("ramen-bowl", "fancy-shin-ramyun", {
            ingredients: [{ id: "noodles", item: "Instant ramen noodles", quantity: 1, unit: "pack", levels: [] }],
        });
        const withRamen = buildSearchIndex({ categories, scales, recipes: [...recipes, ramen] });
        expect(slugs({ include: ["instant ramen"] }, withRamen)).toEqual(["ramen-bowl"]);
    });

    it("matches a meal with no category", () => {
        expect(matchEntry(steakNight, f({ keywords: ["steak"] }))).not.toBeNull();
        expect(matchEntry(steakNight, f({ categories: ["bougie"] }))).toBeNull();
    });

    it("finds both kinds unless a kind is set", () => {
        const both = [...index, steakNight];
        expect(slugs({ keywords: ["steak"] }, both)).toEqual(["pan-seared-steak", "steak-night"]);
        expect(slugs({ keywords: ["steak"], kind: "meal" }, both)).toEqual(["steak-night"]);
        expect(slugs({ keywords: ["steak"], kind: "recipe" }, both)).toEqual(["pan-seared-steak"]);
    });

    it("finds uncategorized plain steamed rice by name", () => {
        expect(slugs({ keywords: ["steamed rice"] })).toContain("plain-steamed-rice");
    });

    it("needs every keyword to match something", () => {
        expect(slugs({ keywords: ["steak", "banana"] })).toEqual([]);
    });

    it("checks serves as written, travel, hands-on time and categories", () => {
        expect(slugs({ minServes: 4 })).toEqual(
            expect.arrayContaining(["restaurant-mash", "crispy-smashed-potatoes", "chimichurri"]),
        );
        expect(slugs({ minServes: 4 })).not.toContain("pan-seared-steak");
        expect(slugs({ travelsHours: 2 }).sort()).toEqual([
            "chimichurri",
            "crispy-smashed-potatoes",
            "cucumber-tomato-salad",
        ]);
        expect(slugs({ maxHandsOnMinutes: 10 }).sort()).toEqual(["chimichurri", "fancy-shin-ramyun"]);
        expect(slugs({ categories: ["no-cook"] }).sort()).toEqual(["chimichurri", "cucumber-tomato-salad"]);
    });
});

describe("ranking", () => {
    it("gives the same filters the same order", () => {
        const filters = { keywords: ["garlic"] };
        expect(slugs(filters)).toEqual(slugs(filters));
        expect(slugs(filters).length).toBeGreaterThan(1);
    });

    it("puts keyword hits in names first", () => {
        // "rice" is plain steamed rice's name and only an ingredient of mapo tofu, whose category ranks first.
        expect(slugs({ keywords: ["steamed rice"] })).toEqual(["plain-steamed-rice", "mapo-tofu"]);
    });

    it("orders equal scores by the main category's place, then the section's order", () => {
        expect(slugs({ costMax: 1 })).toEqual([
            "fancy-shin-ramyun", // instant
            "cucumber-tomato-salad", // no-cook
            "chimichurri", // no-cook, later in the section
            "mapo-tofu", // mid
            "restaurant-mash", // mid
            "crispy-smashed-potatoes", // crowd
        ]);
    });

    it("prefers a match at the default levels", () => {
        const both = search(index, f({ levels: [], keywords: ["butter"] }));
        // Steak only has butter at Fat-ass; mash at its default.
        expect(both.map((r) => r.entry.slug).indexOf("restaurant-mash")).toBeLessThan(
            both.map((r) => r.entry.slug).indexOf("pan-seared-steak"),
        );
    });

    it("prefers the owner's values over estimates among the filtered details", () => {
        const rice = entry("plain-steamed-rice");
        const estimated: IndexEntry = {
            ...rice,
            categoryRank: -1,
            combinations: [
                { ...rice.combinations[0], details: { serves: 2, totalMinutes: 25 }, estimated: ["totalMinutes"] },
            ],
        };
        const results = search([estimated, ...index], f({ maxTotalMinutes: 25 }));
        expect(results.map((r) => r.entry.slug)).toEqual([
            "fancy-shin-ramyun",
            "cucumber-tomato-salad",
            "plain-steamed-rice",
            // Steak is under 25 min only at Healthy, not its default.
            "pan-seared-steak",
        ]);
    });

    it("puts recipes before meals at the same place", () => {
        const meal = { ...steakNight, categoryRank: 0, position: 0 };
        expect(search([meal, entry("pan-seared-steak")], f({})).map((r) => r.entry.kind)).toEqual(["recipe", "meal"]);
    });
});

describe("relax", () => {
    it("offers to drop the one filter that brings back the most", () => {
        // Two more cheap bougie recipes, so three pass "bougie" and "$ only" but none is under 10 min.
        const more = [
            variant("bougie-toast", "restaurant-mash", { category: "bougie", alsoIn: [] }),
            variant("bougie-salad", "cucumber-tomato-salad", { category: "bougie", alsoIn: [] }),
        ];
        const withMore = buildSearchIndex({ categories, scales, recipes: [...recipes, ...more] });
        const filters = f({ categories: ["bougie"], maxTotalMinutes: 10, costMax: 1 });
        expect(search(withMore, filters)).toEqual([]);
        expect(relax(withMore, filters, vocab)).toEqual({
            label: "under 10 min",
            without: f({ categories: ["bougie"], costMax: 1 }),
            count: 3,
        });
    });

    it("breaks ties by the order of the filters: details before levels, kind and categories", () => {
        // Without "under 10 min" steak (its ribeye) comes back; without "ribeye" the shin ramyun does. One each.
        const filters = f({ keywords: ["ribeye"], maxTotalMinutes: 10 });
        expect(relax(index, filters, vocab)).toMatchObject({ label: "under 10 min", count: 1 });
    });

    it("has nothing to offer when no single filter helps", () => {
        expect(relax(index, f({ keywords: ["banana", "durian"] }), vocab)).toBeNull();
    });
});
