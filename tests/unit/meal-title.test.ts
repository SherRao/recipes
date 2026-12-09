import { describe, expect, it } from "vitest";
import {
    dishesOf,
    mealTitleParts,
    plateLineParts,
    plateScales,
    resolvePlate,
    sentenceText,
    usableMeal,
    type Plate,
} from "@/content/meals";
import { fixtures } from "@/content/seed";
import type { Chosen } from "@/content/types";

/* A meal's title and plate line (add-meals design.md Decision 5), on Steak night. */

const { recipes } = fixtures.recipes;
const { scales } = fixtures.scales;
const meal = usableMeal(fixtures.meals.meals[0], recipes);
const dishes = dishesOf(meal, recipes);
const NORMAL = { richness: "normal", heat: "mild" };

const title = (plate: Plate, chosen: Chosen = NORMAL, serves = 2) =>
    mealTitleParts(meal, plate, dishes, plateScales(meal, plate, dishes, scales), chosen, serves);

describe("mealTitleParts", () => {
    it('reads "Steak night, normal, for 2." on the default plate, naming no dish', () => {
        const parts = title(resolvePlate(meal));
        expect(sentenceText(parts)).toBe("Steak night, normal, for 2.");
        expect(parts.filter((p) => p.kind === "dish")).toEqual([]);
        expect(parts.filter((p) => p.kind === "level")).toEqual([
            { kind: "level", text: "normal", scale: "richness", level: "normal" },
        ]);
        expect(parts.filter((p) => p.kind === "serves")).toEqual([{ kind: "serves", text: "2" }]);
    });

    it("reads the owner's example for rice and soy-butter sauce at Fat-ass for 4", () => {
        const parts = title(
            resolvePlate(meal, ["soy-butter-pan-sauce", "plain-steamed-rice"]),
            { richness: "fat-ass", heat: "mild" },
            4,
        );
        expect(sentenceText(parts)).toBe("Steak night with rice and soy-butter sauce, fat-ass, for 4.");
        expect(parts.filter((p) => p.kind === "dish")).toEqual([
            { kind: "dish", text: "rice", slot: "starch", recipe: "plain-steamed-rice" },
            { kind: "dish", text: "soy-butter sauce", slot: "sauce", recipe: "soy-butter-pan-sauce" },
        ]);
    });

    it('adds "and mild" for the gochujang glaze, which brings in Heat', () => {
        expect(sentenceText(title(resolvePlate(meal, ["gochujang-glaze"])))).toBe(
            "Steak night with gochujang glaze, normal and mild, for 2.",
        );
    });

    it('reads "Steak night with rice, normal, for 2." for rice alone', () => {
        expect(sentenceText(title(resolvePlate(meal, ["plain-steamed-rice"])))).toBe(
            "Steak night with rice, normal, for 2.",
        );
    });

    it("names a recipe with no short name by its name in lowercase", () => {
        const plainRecipes = recipes.map((r) => (r.slug === "plain-steamed-rice" ? { ...r, short: undefined } : r));
        const d = dishesOf(meal, plainRecipes);
        const plate = resolvePlate(meal, ["plain-steamed-rice"]);
        expect(sentenceText(mealTitleParts(meal, plate, d, [], {}, 2))).toBe(
            "Steak night with plain steamed rice, for 2.",
        );
    });

    it("joins three changed dishes with commas and and", () => {
        const m = structuredClone(meal);
        m.slots[0].options.push({
            recipe: "mapo-tofu",
            default: false,
            skip: [],
            add: [],
            pairsWith: [],
            clashesWith: [],
        });
        const d = dishesOf(m, recipes);
        const plate = resolvePlate(m, ["mapo-tofu", "plain-steamed-rice", "gochujang-glaze"]);
        expect(sentenceText(mealTitleParts(m, plate, d, [], {}, 2))).toBe(
            "Steak night with mapo tofu, rice and gochujang glaze, for 2.",
        );
    });
});

describe("plateLineParts", () => {
    it("lists every dish on the default plate, the fixed ones marked", () => {
        const parts = plateLineParts(meal, resolvePlate(meal), dishes);
        expect(sentenceText(parts)).toBe("On the plate: steak, mash, seared veg and dijon sauce.");
        expect(parts.flatMap((p) => (p.kind === "dish" ? [[p.slot, p.fixed]] : []))).toEqual([
            ["main", true],
            ["starch", false],
            ["veg", true],
            ["sauce", false],
        ]);
    });

    it("follows the picks", () => {
        expect(
            sentenceText(
                plateLineParts(meal, resolvePlate(meal, ["plain-steamed-rice", "soy-butter-pan-sauce"]), dishes),
            ),
        ).toBe("On the plate: steak, rice, seared veg and soy-butter sauce.");
        expect(sentenceText(plateLineParts(meal, resolvePlate(meal, ["plain-steamed-rice"]), dishes))).toBe(
            "On the plate: steak, rice, seared veg and dijon sauce.",
        );
    });
});
