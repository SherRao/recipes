import { describe, expect, it } from "vitest";
import {
    defaultPlate,
    dishesOf,
    dishLines,
    formatShoppingAmounts,
    mealDetails,
    mealServes,
    plateDishes,
    plateScales,
    resolvePlate,
    shoppingList,
    usableMeal,
    type DishLine,
    type Plate,
} from "@/content/meals";
import { everyCombination, shownLines } from "@/content/scales";
import { fixtures } from "@/content/seed";
import type { Meal, MealOption, Recipe } from "@/content/types";

/* A meal's dishes, shopping list and details (add-meals design.md Decision 7), on Steak night. */

const { recipes } = fixtures.recipes;
const { scales } = fixtures.scales;
const meal = usableMeal(fixtures.meals.meals[0], recipes);
const dishes = dishesOf(meal, recipes);
const recipe = (slug: string) => recipes.find((r) => r.slug === slug)!;
const NORMAL = { richness: "normal", heat: "mild" };
const FAT_ASS = { richness: "fat-ass", heat: "mild" };
const RICE = "plain-steamed-rice";

const bare: MealOption = { recipe: "", default: true, skip: [], add: [], pairsWith: [], clashesWith: [] };
const vegOption = meal.slots[2].options[0];
const line = (item: string, extra: Partial<DishLine> = {}): DishLine => ({
    id: item,
    added: false,
    skipped: false,
    item,
    ...extra,
});
const listed = (lines: DishLine[]) =>
    shoppingList(lines).map((e) => [e.item, formatShoppingAmounts(e).replaceAll("\u00a0", " ")]);

describe("dishLines", () => {
    it("keeps the veg's olive oil in its list, marked skipped, and adds dijon and worcestershire after its own lines", () => {
        const lines = dishLines(recipe("seared-mixed-veg"), vegOption, NORMAL, 1);
        expect(lines.find((l) => l.id === "olive-oil")).toMatchObject({ skipped: true, added: false, quantity: 2 });
        expect(lines.slice(-2)).toEqual([
            { id: "dijon", added: true, skipped: false, quantity: 1, unit: "tsp", item: "dijon mustard" },
            {
                id: "worcestershire",
                added: true,
                skipped: false,
                quantity: 1,
                unit: "tsp",
                item: "worcestershire sauce",
            },
        ]);
        expect(lines.filter((l) => l.skipped)).toHaveLength(1);
    });

    it("hides a skipped line at a level it isn't shown at, and keeps it marked at its own level", () => {
        const option = { ...bare, recipe: "pan-seared-steak", skip: [{ ingredient: "pan-seared-steak/sirloin" }] };
        expect(dishLines(recipe("pan-seared-steak"), option, NORMAL, 1).map((l) => l.id)).not.toContain("sirloin");
        expect(
            dishLines(recipe("pan-seared-steak"), option, { richness: "healthy" }, 1).find((l) => l.id === "sirloin"),
        ).toMatchObject({ skipped: true });
    });

    it("scales the recipe's lines and the added ones by the ratio", () => {
        const lines = dishLines(recipe("seared-mixed-veg"), vegOption, NORMAL, 2);
        expect(lines.find((l) => l.id === "mushrooms")?.quantity).toBe(450);
        expect(lines.find((l) => l.id === "dijon")?.quantity).toBe(2);
        expect(lines.find((l) => l.id === "salt")).not.toHaveProperty("quantity");
    });

    it("scales each dish from its own serves: steak 2 tbsp oil and mash 500 g potatoes for 2, 4 tbsp and 900 g for 4", () => {
        const at = (serves: number) => plateDishes(meal, defaultPlate(meal), dishes, NORMAL, serves);
        const amount = (serves: number, slot: string, id: string) =>
            at(serves)
                .find((d) => d.slot.id === slot)!
                .lines.find((l) => l.id === id)?.quantity;
        expect([amount(2, "main", "oil"), amount(2, "starch", "potatoes")]).toEqual([2, 450]);
        expect([amount(4, "main", "oil"), amount(4, "starch", "potatoes")]).toEqual([4, 900]);
        expect(at(2).map((d) => [d.slot.id, d.recipe.slug, d.ratio])).toEqual([
            ["main", "pan-seared-steak", 1],
            ["starch", "restaurant-mash", 0.5],
            ["veg", "seared-mixed-veg", 1],
            ["sauce", "dijon-worcestershire-pan-sauce", 1],
        ]);
    });
});

describe("shoppingList", () => {
    it("leaves the veg's skipped olive oil off, and lists its dijon and worcestershire", () => {
        const all = plateDishes(meal, defaultPlate(meal), dishes, NORMAL, 2).flatMap((d) => d.lines);
        const items = shoppingList(all).map((e) => e.item);
        expect(items).not.toContain("olive oil");
        expect(items).toEqual(expect.arrayContaining(["worcestershire sauce", "dijon mustard"]));
        // The veg's 1 tsp (its slot comes first) and the dijon sauce's 1 tbsp: one entry, both units.
        expect(listed(all)).toContainEqual(["dijon mustard", "1 tsp + 1 tbsp"]);
        expect(listed(all)).toContainEqual(["worcestershire sauce", "3 tsp"]);
    });

    it("merges steak's and mash's butter at Fat-ass to 7 tbsp", () => {
        // For one: steak's 6 tbsp (serves 2) is 3, mash's 16 tbsp (serves 4) is 4.
        const lines = [
            ...dishLines(recipe("pan-seared-steak"), bare, FAT_ASS, 1 / 2),
            ...dishLines(recipe("restaurant-mash"), bare, FAT_ASS, 1 / 4),
        ];
        expect(listed(lines)).toContainEqual(["unsalted butter", "7 tbsp"]);
    });

    it("lists different units side by side, and merges units and items whatever their case and spacing", () => {
        expect(
            listed([
                line("butter", { quantity: 2, unit: "tbsp" }),
                line("Butter ", { quantity: 100, unit: "g" }),
                line("butter", { quantity: 1, unit: "Tbsp" }),
            ]),
        ).toEqual([["butter", "3 tbsp + 100 g"]]);
    });

    it("adds ranges end by end, a fixed amount adding to both", () => {
        expect(
            listed([
                line("garlic", { quantity: 2, quantityMax: 3, unit: "cloves" }),
                line("garlic", { quantity: 1, unit: "cloves" }),
            ]),
        ).toEqual([["garlic", "3 to 4 cloves"]]);
    });

    it("lists salt with no quantity once, with no amount, and an amount only from lines that have one", () => {
        expect(listed([line("salt", { note: "to taste" }), line("salt", { note: "a pinch" })])).toEqual([["salt", ""]]);
        expect(listed([line("salt"), line("salt", { quantity: 1, unit: "tsp" })])).toEqual([["salt", "1 tsp"]]);
    });

    it("keeps the order items first appear in, slot by slot, and drops potatoes for rice when mash is swapped", () => {
        const list = (plate: Plate) =>
            shoppingList(plateDishes(meal, plate, dishes, NORMAL, 2).flatMap((d) => d.lines)).map((e) => e.item);
        const mash = list(defaultPlate(meal));
        expect(mash.slice(0, 3)).toEqual(["striploin steaks", "salt", "black pepper"]);
        expect(mash).toContain("Yukon gold potatoes");
        const rice = list(resolvePlate(meal, [RICE]));
        expect(rice).not.toContain("Yukon gold potatoes");
        expect(rice).toContain("jasmine rice");
    });
});

describe("mealDetails", () => {
    const details = (plate: Plate, chosen = NORMAL, m: Meal = meal, d = dishes) => mealDetails(m, plate, chosen, d);

    it("Steak night by default serves 2, takes 100 minutes with 60 hands-on, and costs $$", () => {
        expect(details(defaultPlate(meal))).toEqual({ serves: 2, totalMinutes: 100, handsOnMinutes: 60, cost: 2 });
        expect(mealServes(meal, dishes)).toBe(2);
    });

    it("at Fat-ass, steak's overrides take Steak night to $$$ and 115 minutes with 70 hands-on", () => {
        expect(details(defaultPlate(meal), FAT_ASS)).toMatchObject({
            cost: 3,
            totalMinutes: 115,
            handsOnMinutes: 70,
        });
    });

    it("with plain steamed rice, which has no time, the total and hands-on times are blank", () => {
        const rice = details(resolvePlate(meal, [RICE]));
        expect(rice).not.toHaveProperty("totalMinutes");
        expect(rice).not.toHaveProperty("handsOnMinutes");
        // Rice has no cost tier either, so the cost is blank too.
        expect(rice).toEqual({ serves: 2 });
    });

    it("adds up total and hands-on times independently: a dish with no hands-on time blanks only that", () => {
        const changed = new Map(dishes);
        const mash = recipe("restaurant-mash");
        changed.set(mash.slug, { ...mash, details: { serves: 4, totalMinutes: 90, cost: 1 } });
        const result = details(defaultPlate(meal), NORMAL, meal, changed);
        expect(result.totalMinutes).toBe(145);
        expect(result).not.toHaveProperty("handsOnMinutes");
    });

    it("travels well only if every dish does, holds for the shortest, and is blank if any dish is", () => {
        const travelling = (steak: Partial<Recipe["details"]>) =>
            new Map(
                [...dishes].map(([slug, r]): [string, Recipe] => [
                    slug,
                    {
                        ...r,
                        details: {
                            ...r.details,
                            travelsWell: true,
                            holdsHours: 4,
                            ...(slug === "pan-seared-steak" ? steak : {}),
                        },
                    },
                ]),
            );
        expect(details(defaultPlate(meal), NORMAL, meal, travelling({ travelsWell: false }))).toMatchObject({
            travelsWell: false,
            holdsHours: 4,
        });
        expect(details(defaultPlate(meal), NORMAL, meal, travelling({ holdsHours: 1 }))).toMatchObject({
            travelsWell: true,
            holdsHours: 1,
        });
        // In the fixtures, steak says nothing about either.
        expect(details(defaultPlate(meal))).not.toHaveProperty("travelsWell");
        expect(details(defaultPlate(meal))).not.toHaveProperty("holdsHours");
    });

    it("uses the owner's values for every plate and level: 50 minutes with 40 hands-on whatever is picked", () => {
        const owned = { ...meal, details: { totalMinutes: 50, handsOnMinutes: 40, cost: 1 as const, serves: 3 } };
        for (const plate of [defaultPlate(meal), resolvePlate(meal, [RICE, "gochujang-glaze"])]) {
            for (const chosen of [NORMAL, FAT_ASS]) {
                expect(details(plate, chosen, owned)).toEqual({
                    totalMinutes: 50,
                    handsOnMinutes: 40,
                    cost: 1,
                    serves: 3,
                });
            }
        }
        expect(mealServes(owned, dishes)).toBe(3);
    });
});

/** Every plate a meal can make: one option per slot, every combination. */
const everyPlate = (m: Meal): Plate[] =>
    m.slots.reduce<Plate[]>(
        (plates, slot) => plates.flatMap((p) => slot.options.map((o) => ({ ...p, [slot.id]: o.recipe }))),
        [{}],
    );

describe("every plate of every fixture meal", () => {
    it.each(fixtures.meals.meals.map((m) => [m.name, m] as const))(
        "%s shows at least one ingredient and one step per dish, at every combination of its plate's levels",
        (_, stored) => {
            const m = usableMeal(stored, recipes);
            const d = dishesOf(m, recipes);
            const plates = everyPlate(m);
            expect(plates.length).toBeGreaterThan(1);
            for (const plate of plates) {
                for (const chosen of everyCombination(plateScales(m, plate, d, scales))) {
                    for (const dish of plateDishes(m, plate, d, chosen, 2)) {
                        const where = `${JSON.stringify(plate)} ${JSON.stringify(chosen)} ${dish.recipe.slug}`;
                        expect(dish.lines.filter((l) => !l.skipped).length, where).toBeGreaterThan(0);
                        expect(shownLines(dish.recipe.steps, chosen).length, where).toBeGreaterThan(0);
                    }
                }
            }
        },
    );
});
