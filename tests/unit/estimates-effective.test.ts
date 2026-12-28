import { describe, expect, it } from "vitest";
import { defaultPlate, dishesOf, resolvePlate, usableMeal } from "@/content/meals";
import { fixtures } from "@/content/seed";
import type { Meal, Recipe } from "@/content/types";
import { detailText } from "@/estimates/detail-text";
import { effectiveDetails, effectiveMealDetails, type Estimate } from "@/estimates/effective";

/* The owner's details first, then estimates (add-prompt-search design.md Decision 10). */

const { recipes } = fixtures.recipes;
const recipe = (slug: string, details: Partial<Recipe["details"]> = {}): Recipe => {
    const r = structuredClone(recipes.find((x) => x.slug === slug)!);
    r.details = { ...r.details, ...details };
    return r;
};
const steak = (blank: (keyof Recipe["details"])[]) => {
    const r = recipe("pan-seared-steak");
    for (const field of blank) delete r.details[field];
    return r;
};
const at = (richness: string) => ({ richness });

describe("effectiveDetails", () => {
    it("fills only blank details, and says which it filled", () => {
        const rice = recipe("plain-steamed-rice", { handsOnMinutes: 5 });
        expect(effectiveDetails(rice, {}, { totalMinutes: 25, handsOnMinutes: 10 })).toEqual({
            details: { serves: 2, totalMinutes: 25, handsOnMinutes: 5 },
            estimated: ["totalMinutes"],
        });
    });

    it("uses the owner's total time over an estimate, unmarked", () => {
        const { details, estimated } = effectiveDetails(recipe("pan-seared-steak"), at("normal"), { totalMinutes: 40 });
        expect(details.totalMinutes).toBe(30);
        expect(estimated).toEqual([]);
    });

    it("shows an estimated cost at Healthy and Normal, and the owner's override at Fat-ass", () => {
        const r = steak(["cost"]);
        for (const level of ["healthy", "normal"]) {
            expect(effectiveDetails(r, at(level), { cost: 2 })).toMatchObject({
                details: { cost: 2 },
                estimated: ["cost"],
            });
        }
        expect(effectiveDetails(r, at("fat-ass"), { cost: 2 })).toMatchObject({ details: { cost: 3 }, estimated: [] });
    });

    it("drops an estimate that a level's override contradicts", () => {
        // Fat-ass takes 30 minutes of hands-on work, more than a 25-minute estimate of the total.
        const r = steak(["totalMinutes"]);
        r.overrides = r.overrides.map((o) => ({ level: o.level, handsOnMinutes: o.handsOnMinutes }));
        expect(effectiveDetails(r, at("normal"), { totalMinutes: 25 }).details.totalMinutes).toBe(25);
        expect(effectiveDetails(r, at("fat-ass"), { totalMinutes: 25 }).details).not.toHaveProperty("totalMinutes");
        // Healthy takes 25 minutes in all, less than an estimate of 28 hands-on.
        const h = steak(["handsOnMinutes"]);
        h.overrides = [{ level: "richness:healthy", totalMinutes: 25 }];
        expect(effectiveDetails(h, at("normal"), { handsOnMinutes: 28 }).estimated).toEqual(["handsOnMinutes"]);
        expect(effectiveDetails(h, at("healthy"), { handsOnMinutes: 28 }).estimated).toEqual([]);
    });

    it("drops hours held on a dish the owner says doesn't travel", () => {
        const r = recipe("plain-steamed-rice", { travelsWell: false });
        expect(effectiveDetails(r, {}, { holdsHours: 3 }).details).not.toHaveProperty("holdsHours");
    });

    it("is the owner's details with no estimate", () => {
        expect(effectiveDetails(recipe("plain-steamed-rice"), {})).toEqual({ details: { serves: 2 }, estimated: [] });
    });
});

describe("effectiveMealDetails", () => {
    const meal = usableMeal(fixtures.meals.meals[0], recipes);
    const dishes = dishesOf(meal, recipes);
    const estimates: Record<string, Estimate> = { "plain-steamed-rice": { totalMinutes: 25 } };
    const chosen = { richness: "normal", heat: "mild" };
    const riceNight = (m: Meal = meal) =>
        effectiveMealDetails(m, resolvePlate(m, ["plain-steamed-rice"]), chosen, dishes, estimates);

    it("works out Steak night's total with estimated rice, and marks it", () => {
        // Steak 30, rice ~25, veg 15 and the pan sauce 10.
        expect(riceNight()).toEqual({ details: { serves: 2, totalMinutes: 80 }, estimated: ["totalMinutes"] });
    });

    it("marks nothing when no dish on the plate is estimated", () => {
        const { details, estimated } = effectiveMealDetails(meal, defaultPlate(meal), chosen, dishes, estimates);
        expect(details.totalMinutes).toBe(100);
        expect(estimated).toEqual([]);
    });

    it("never marks the owner's own time for the meal", () => {
        const owned = { ...meal, details: { totalMinutes: 70, handsOnMinutes: 50 } };
        expect(riceNight(owned)).toMatchObject({ details: { totalMinutes: 70 }, estimated: [] });
    });
});

describe("detailText", () => {
    const shown = (details: Partial<Recipe["details"]>, estimated = true) => ({
        details,
        estimated: estimated ? (Object.keys(details) as (keyof Estimate)[]) : [],
    });

    it("marks an estimate and says so to screen readers", () => {
        expect(detailText("totalMinutes", shown({ totalMinutes: 25 }))).toEqual({
            text: "~25\u00a0min",
            spoken: "about 25 minutes, estimated",
        });
        expect(detailText("totalMinutes", shown({ totalMinutes: 61 }))?.spoken).toBe(
            "about 1 hour 1 minute, estimated",
        );
        expect(detailText("cost", shown({ cost: 2 }))).toEqual({ text: "~$$", spoken: "about mid-priced, estimated" });
        expect(detailText("holdsHours", shown({ holdsHours: 3 }))).toEqual({
            text: "~holds 3\u00a0hours",
            spoken: "holds about 3\u00a0hours, estimated",
        });
    });

    it("shows the owner's values as they are", () => {
        expect(detailText("totalMinutes", shown({ totalMinutes: 25 }, false))).toEqual({ text: "25\u00a0min" });
        expect(detailText("cost", shown({ cost: 2 }, false))).toEqual({ text: "$$", spoken: "mid-priced" });
    });

    it("says nothing for a blank detail or a dish that doesn't travel", () => {
        expect(detailText("cost", shown({}))).toBeNull();
        expect(detailText("travelsWell", shown({ travelsWell: false }))).toBeNull();
    });
});
