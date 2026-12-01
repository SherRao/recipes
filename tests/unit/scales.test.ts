import { describe, expect, it } from "vitest";
import {
    defaultLevels,
    everyCombination,
    levelNotes,
    lineShown,
    noteFor,
    resolveDetails,
    scalesOf,
    shownLines,
} from "@/content/scales";
import { fixtures } from "@/content/seed";

const scales = fixtures.scales.scales;
const recipe = (slug: string) => fixtures.recipes.recipes.find((r) => r.slug === slug)!;
const steak = recipe("pan-seared-steak");
const mapo = recipe("mapo-tofu");
const ids = (lines: { id: string }[]) => lines.map((l) => l.id);

describe("lineShown", () => {
    it("shows untagged lines at every level", () => {
        expect(lineShown([], { richness: "healthy" })).toBe(true);
        expect(lineShown([], {})).toBe(true);
    });

    it("shows a tagged line only at its levels", () => {
        const tags = ["richness:normal", "richness:fat-ass"];
        expect(lineShown(tags, { richness: "normal" })).toBe(true);
        expect(lineShown(tags, { richness: "fat-ass" })).toBe(true);
        expect(lineShown(tags, { richness: "healthy" })).toBe(false);
    });

    it("needs a match on every scale a line is tagged for", () => {
        const tags = ["richness:fat-ass", "heat:spicy", "heat:unhinged"];
        expect(lineShown(tags, { richness: "fat-ass", heat: "spicy" })).toBe(true);
        expect(lineShown(tags, { richness: "fat-ass", heat: "unhinged" })).toBe(true);
        expect(lineShown(tags, { richness: "fat-ass", heat: "mild" })).toBe(false);
        expect(lineShown(tags, { richness: "normal", heat: "unhinged" })).toBe(false);
    });

    it("ignores tags for scales that aren't chosen, and malformed ones", () => {
        expect(lineShown(["heat:unhinged", "nonsense"], { richness: "healthy" })).toBe(true);
    });
});

describe("steak by richness", () => {
    const at = (level: string) => ({ richness: level });

    it("Healthy: sirloin and 1 tsp of olive oil, a basic sear, no butter baste", () => {
        const lines = ids(shownLines(steak.ingredients, at("healthy")));
        expect(lines).toEqual(["sirloin", "salt", "pepper", "olive-oil", "flaky-salt"]);
        const steps = shownLines(steak.steps, at("healthy")).map((s) => s.text);
        expect(steps.some((s) => s.startsWith("Basic sear"))).toBe(true);
        expect(steps.some((s) => /baste/.test(s))).toBe(false);
    });

    it("Normal: striploin and 2 tbsp oil", () => {
        expect(ids(shownLines(steak.ingredients, at("normal")))).toEqual([
            "striploin",
            "salt",
            "pepper",
            "oil",
            "flaky-salt",
        ]);
    });

    it("Fat-ass: bone-in ribeye, oil, butter, garlic, thyme and rosemary, seared then basted", () => {
        expect(ids(shownLines(steak.ingredients, at("fat-ass")))).toEqual([
            "ribeye",
            "salt",
            "pepper",
            "oil",
            "butter",
            "garlic",
            "thyme",
            "rosemary",
            "flaky-salt",
        ]);
        const steps = shownLines(steak.steps, at("fat-ass")).map((s) => s.text);
        expect(steps.some((s) => /Sear the ribeye in the oil/.test(s))).toBe(true);
        expect(steps.some((s) => /baste the steak in the infused butter/.test(s))).toBe(true);
    });

    it("costs $$ at Healthy and Normal and $$$ at Fat-ass, with the Fat-ass note", () => {
        expect(resolveDetails(steak, at("healthy")).cost).toBe(2);
        expect(resolveDetails(steak, at("normal"))).toEqual(steak.details);
        expect(resolveDetails(steak, at("fat-ass"))).toEqual({
            serves: 2,
            totalMinutes: 45,
            handsOnMinutes: 30,
            cost: 3,
        });
        expect(levelNotes(steak, at("fat-ass"))).toEqual([
            {
                scale: "richness",
                level: "fat-ass",
                text: "this is a bone-in ribeye basted in way too much garlic, thyme and rosemary butter. no regrets.",
            },
        ]);
        expect(levelNotes(steak, at("normal"))).toEqual([]);
        expect(noteFor(steak, "richness", "normal")).toBeUndefined();
    });
});

describe("mapo tofu on two scales", () => {
    it("shows the line tagged on both scales only at Fat-ass with Spicy or Unhinged", () => {
        const crisp = mapo.ingredients.find((l) => l.id === "chili-crisp")!;
        expect(crisp.levels).toEqual(["richness:fat-ass", "heat:spicy", "heat:unhinged"]);
        expect(lineShown(crisp.levels, { richness: "fat-ass", heat: "spicy" })).toBe(true);
        expect(lineShown(crisp.levels, { richness: "fat-ass", heat: "mild" })).toBe(false);
        expect(lineShown(crisp.levels, { richness: "healthy", heat: "unhinged" })).toBe(false);
    });

    it("at Healthy and Unhinged shows mushrooms, flakes instead of chili oil, and the dried chilies", () => {
        const lines = ids(shownLines(mapo.ingredients, { richness: "healthy", heat: "unhinged" }));
        expect(lines).toEqual(
            expect.arrayContaining(["shiitake", "most-doubanjiang", "dried-chilies", "chili-flakes"]),
        );
        expect(lines).not.toEqual(expect.arrayContaining(["pork"]));
        expect(lines).not.toContain("more-chili-oil");
    });

    it("notes come in the order of the recipe's scales", () => {
        expect(levelNotes(mapo, { richness: "healthy", heat: "spicy" }).map((n) => n.scale)).toEqual([
            "richness",
            "heat",
        ]);
    });
});

describe("resolveDetails", () => {
    it("lets the later scale's override win, field by field", () => {
        const recipe = {
            details: { serves: 2, totalMinutes: 30, cost: 1 as const },
            scales: ["richness", "heat"],
            overrides: [
                { level: "heat:unhinged", totalMinutes: 50 },
                { level: "richness:fat-ass", totalMinutes: 40, cost: 3 as const },
            ],
        };
        expect(resolveDetails(recipe, { richness: "fat-ass", heat: "unhinged" })).toEqual({
            serves: 2,
            totalMinutes: 50,
            cost: 3,
        });
        expect(resolveDetails(recipe, { richness: "fat-ass", heat: "mild" })).toEqual({
            serves: 2,
            totalMinutes: 40,
            cost: 3,
        });
    });

    it("ignores overrides for scales that aren't chosen", () => {
        const recipe = { details: { serves: 2 }, scales: [], overrides: [{ level: "heat:spicy", totalMinutes: 5 }] };
        expect(resolveDetails(recipe, {})).toEqual({ serves: 2 });
    });
});

describe("every version of every fixture recipe", () => {
    it.each(fixtures.recipes.recipes.map((r) => [r.slug, r] as const))(
        "%s shows at least one ingredient and one step at every combination of levels",
        (_, recipe) => {
            const combos = everyCombination(scalesOf(recipe, scales));
            expect(combos.length).toBe(scalesOf(recipe, scales).reduce((n, s) => n * s.levels.length, 1));
            for (const chosen of combos) {
                expect(shownLines(recipe.ingredients, chosen).length, JSON.stringify(chosen)).toBeGreaterThan(0);
                expect(shownLines(recipe.steps, chosen).length, JSON.stringify(chosen)).toBeGreaterThan(0);
            }
        },
    );
});

describe("defaultLevels and scalesOf", () => {
    it("picks each scale's default", () => {
        expect(defaultLevels(scales)).toEqual({ richness: "normal", heat: "mild" });
    });

    it("keeps the recipe's order and drops scales that don't exist", () => {
        expect(scalesOf({ scales: ["heat", "gone", "richness"] }, scales).map((s) => s.id)).toEqual([
            "heat",
            "richness",
        ]);
    });
});
