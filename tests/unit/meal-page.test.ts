import { describe, expect, it } from "vitest";
import { defaultPlate, dishesOf, partOf, swapAnnouncement, usableMeal, withPick } from "@/content/meals";
import { plateSpots, spotLabel } from "@/content/plate-photo";
import { fixtures } from "@/content/seed";
import { gallery, listedCategories, mealsIn } from "@/content/select";
import type { Meal } from "@/content/types";

/* What the meal's dish page says about the plate (add-meals design.md Decisions 5, 8 and 11), on Steak night. */

const { recipes } = fixtures.recipes;
const { scales } = fixtures.scales;
const meal = usableMeal(fixtures.meals.meals[0], recipes);
const dishes = dishesOf(meal, recipes);
const RICE = "plain-steamed-rice";
const GOCHU = "gochujang-glaze";

describe("swapAnnouncement", () => {
    it("says the starch is now rice, shown on top of the photo, then the nudge", () => {
        const plate = withPick(meal, defaultPlate(meal), RICE);
        expect(swapAnnouncement(meal, plate, "starch", dishes)).toBe(
            "Starch: Plain steamed rice, shown on top of the photo. Going with rice? Try soy-butter sauce or gochujang glaze for the sauce instead.",
        );
    });

    it("says a default dish is in the photo, and names a clash", () => {
        const plate = withPick(meal, defaultPlate(meal), GOCHU);
        expect(swapAnnouncement(meal, plate, "starch", dishes)).toBe(
            "Starch: Restaurant mash, in the photo. Going with gochujang glaze? Try rice for the starch instead. Mash doesn't really work with gochujang glaze.",
        );
    });

    it("leaves the photo out for a slot with no spot", () => {
        const noSpots: Meal = { ...meal, slots: meal.slots.map((s) => ({ ...s, spot: undefined })) };
        const plate = withPick(noSpots, defaultPlate(noSpots), RICE);
        expect(swapAnnouncement(noSpots, plate, "starch", dishes)).toMatch(/^Starch: Plain steamed rice\. /);
    });
});

describe("partOf", () => {
    const meals = fixtures.meals.meals;

    it("links steak to Steak night", () => {
        expect(partOf("pan-seared-steak", meals)).toEqual([
            { slug: "steak-night", name: "Steak night", href: "/meals/steak-night" },
        ]);
    });

    it("links an alternative with it picked", () => {
        expect(partOf(RICE, meals).map((m) => m.href)).toEqual([`/meals/steak-night?with=${RICE}`]);
    });

    it("lists nothing for a recipe in no meal", () => {
        expect(partOf("mapo-tofu", meals)).toEqual([]);
    });

    it("keeps the meals section's order and lists uncategorized meals", () => {
        const second: Meal = { ...meals[0], slug: "rice-night", name: "Rice night", category: "", alsoIn: [] };
        expect(partOf(RICE, [second, ...meals]).map((m) => m.slug)).toEqual(["rice-night", "steak-night"]);
    });
});

describe("meals in browsing", () => {
    const { categories } = fixtures.categories;
    const meals = fixtures.meals.meals;
    const drinks = { slug: "drinks", name: "Drinks.", short: "drinks", blurb: "soon." };
    const drinksNight: Meal = {
        ...meals[0],
        slug: "drinks-night",
        name: "Drinks night",
        category: "drinks",
        alsoIn: [],
    };
    const hidden: Meal = { ...meals[0], slug: "hidden", name: "Hidden", category: "", alsoIn: [] };

    it("lists Steak night in the bougie category, along with its recipes", () => {
        expect(mealsIn("bougie", meals, categories).map((m) => m.slug)).toEqual(["steak-night"]);
        const bougie = gallery(categories, recipes, meals).find((g) => g.category.slug === "bougie")!;
        expect(bougie.meals.map((m) => m.slug)).toEqual(["steak-night"]);
        expect(bougie.recipes.length).toBeGreaterThan(0);
    });

    it("gives a category with only a meal a chip and a home group", () => {
        const withDrinks = [...categories, drinks];
        expect(listedCategories(withDrinks, recipes).map((c) => c.slug)).not.toContain("drinks");
        expect(listedCategories(withDrinks, recipes, [drinksNight]).map((c) => c.slug)).toContain("drinks");
        const group = gallery(withDrinks, recipes, [drinksNight]).find((g) => g.category.slug === "drinks")!;
        expect(group.meals.map((m) => m.slug)).toEqual(["drinks-night"]);
        expect(group.recipes).toEqual([]);
    });

    it("lists a meal with no category nowhere", () => {
        expect(categories.flatMap((c) => mealsIn(c.slug, [hidden], categories))).toEqual([]);
        expect(gallery(categories, recipes, [hidden]).flatMap((g) => g.meals)).toEqual([]);
    });
});

describe("spotLabel", () => {
    const labels = (plate = defaultPlate(meal)) =>
        plateSpots(meal, plate, dishes, scales).map((s) => spotLabel(s, dishes, scales));

    it("names each dish, its slot and that it's in the photo", () => {
        expect(labels()).toEqual([
            "Steak, main: Pan-seared steak (in the photo). Change richness",
            "Mash, starch: Restaurant mash (in the photo). Change",
            "Seared veg, veg: Seared mixed veg (in the photo).",
            "Dijon sauce, sauce: Dijon-worcestershire pan sauce (in the photo). Change",
        ]);
    });

    it("says a swapped dish isn't in the photo but shown on top", () => {
        expect(labels(withPick(meal, defaultPlate(meal), RICE))[1]).toBe(
            "Rice, starch: Plain steamed rice (not in the photo, shown on top). Change",
        );
    });
});
