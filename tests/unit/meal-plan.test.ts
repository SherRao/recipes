import { describe, expect, it } from "vitest";
import { planSteps, resolvePlate, usableMeal } from "@/content/meals";
import { fixtures } from "@/content/seed";

/* The game plan follows the plate (add-meals design.md Decision 2), on Steak night. */

const meal = usableMeal(fixtures.meals.meals[0], fixtures.recipes.recipes);

describe("planSteps", () => {
    it('shows "start the mash" and not the rice step on default Steak night, numbered 1 to 4', () => {
        expect(planSteps(meal, resolvePlate(meal))).toEqual([
            { number: 1, text: "start the mash" },
            { number: 2, text: "sear the steak" },
            { number: 3, text: "veg goes in the steak pan while it rests" },
            { number: 4, text: "sauce last, plate it all" },
        ]);
    });

    it("shows the rice step in the mash step's place on the rice plate", () => {
        expect(planSteps(meal, resolvePlate(meal, ["plain-steamed-rice"])).slice(0, 2)).toEqual([
            { number: 1, text: "start the rice, 25 min before the steak" },
            { number: 2, text: "sear the steak" },
        ]);
    });

    it("needs both picks for a step tagged with options in two slots", () => {
        const m = structuredClone(meal);
        m.gamePlan.push({ text: "glaze the steak over the rice", when: ["plain-steamed-rice", "gochujang-glaze"] });
        const shown = (...picks: string[]) => planSteps(m, resolvePlate(m, picks)).map((s) => s.text);
        expect(shown("plain-steamed-rice", "gochujang-glaze")).toContain("glaze the steak over the rice");
        expect(shown("plain-steamed-rice")).not.toContain("glaze the steak over the rice");
        expect(shown("gochujang-glaze")).not.toContain("glaze the steak over the rice");
    });

    it("shows a step tagged with two options of one slot when either is picked", () => {
        const m = structuredClone(meal);
        m.gamePlan.push({ text: "warm the sauce", when: ["soy-butter-pan-sauce", "gochujang-glaze"] });
        const shown = (...picks: string[]) => planSteps(m, resolvePlate(m, picks)).map((s) => s.text);
        expect(shown("soy-butter-pan-sauce")).toContain("warm the sauce");
        expect(shown("gochujang-glaze")).toContain("warm the sauce");
        expect(shown()).not.toContain("warm the sauce");
    });

    it("returns none for a meal with no steps", () => {
        expect(planSteps({ ...meal, gamePlan: [] }, resolvePlate(meal))).toEqual([]);
    });
});
