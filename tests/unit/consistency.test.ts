import { describe, expect, it } from "vitest";
import { checkContent, listOf, warnContent } from "@/content/consistency";
import { fixtures } from "@/content/seed";
import type { Content } from "@/content/types";

const content = (): Content => structuredClone(fixtures);
const recipe = (c: Content, slug: string) => c.recipes.recipes.find((r) => r.slug === slug)!;
const at = (slug: string) => fixtures.recipes.recipes.findIndex((r) => r.slug === slug);
const STEAK = at("pan-seared-steak");
const MAPO = at("mapo-tofu");

describe("checkContent", () => {
    it("passes the fixtures", () => {
        expect(checkContent(fixtures)).toBeNull();
        for (const saving of ["site", "categories", "scales", "recipes"] as const) {
            expect(checkContent(fixtures, { saving })).toBeNull();
        }
    });

    describe("a recipes save flags the fields that point at nothing", () => {
        it("a main or extra category that doesn't exist", () => {
            const c = content();
            recipe(c, "pan-seared-steak").category = "fancy";
            recipe(c, "mapo-tofu").alsoIn = ["crowd", "potluck"];
            expect(checkContent(c)?.fieldErrors).toEqual([
                { path: `recipes.${STEAK}.category`, message: expect.stringMatching(/fancy/) },
                { path: `recipes.${MAPO}.alsoIn`, message: expect.stringMatching(/potluck/) },
            ]);
        });

        it("a scale that doesn't exist", () => {
            const c = content();
            recipe(c, "plain-steamed-rice").scales = ["texture"];
            expect(checkContent(c)?.fieldErrors.map((e) => e.path)).toEqual([
                `recipes.${at("plain-steamed-rice")}.scales`,
            ]);
        });

        it("a steak line tagged with a Richness level that isn't in the scales section", () => {
            const c = content();
            recipe(c, "pan-seared-steak").ingredients[0].levels = ["richness:obscene"];
            expect(checkContent(c)).toEqual({
                message: expect.stringMatching(/Nothing was saved/),
                fieldErrors: [
                    { path: `recipes.${STEAK}.ingredients.0.levels`, message: 'Richness has no level "obscene".' },
                ],
            });
        });

        it("a steak line tagged Unhinged on Heat, when steak only uses Richness", () => {
            const c = content();
            recipe(c, "pan-seared-steak").steps[0].levels = ["heat:unhinged"];
            expect(checkContent(c)?.fieldErrors).toEqual([
                {
                    path: `recipes.${STEAK}.steps.0.levels`,
                    message: expect.stringMatching(/Heat isn't one of this recipe's scales/),
                },
            ]);
        });

        it("a note or override for a scale the recipe doesn't use", () => {
            const c = content();
            const steak = recipe(c, "pan-seared-steak");
            steak.overrides.push({ level: "heat:spicy", totalMinutes: 40 });
            steak.notes.push({ level: "heat:mild", text: "mild" });
            expect(checkContent(c)?.fieldErrors.map((e) => e.path)).toEqual([
                `recipes.${STEAK}.notes.${steak.notes.length - 1}.level`,
                `recipes.${STEAK}.overrides.${steak.overrides.length - 1}.level`,
            ]);
        });

        it("untagging every level of a line is fine: it shows at every level", () => {
            const c = content();
            recipe(c, "pan-seared-steak").ingredients[0].levels = [];
            expect(checkContent(c)).toBeNull();
        });
    });

    describe("a scales or categories save refuses removing something in use, naming the recipes", () => {
        it("removing the Richness level Fat-ass while steak uses it", () => {
            const c = content();
            c.scales.scales[0].levels = c.scales.scales[0].levels.filter((l) => l.id !== "fat-ass");
            const problem = checkContent(c, { saving: "scales", before: fixtures });
            expect(problem?.message).toMatch(
                /^Richness: Fat-ass is still used by Pan-seared steak, Mapo tofu and Restaurant mash\./,
            );
            expect(problem?.fieldErrors).toEqual([
                { path: "scales.0.levels", message: expect.stringMatching(/Pan-seared steak/) },
            ]);
        });

        it("removing the Heat level Unhinged while mapo tofu has lines tagged Unhinged", () => {
            const c = content();
            c.scales.scales[1].levels = c.scales.scales[1].levels.filter((l) => l.id !== "unhinged");
            const problem = checkContent(c, { saving: "scales", before: fixtures });
            expect(problem?.message).toMatch(
                /Heat: Unhinged is still used by Mapo tofu, Shin ramyun, but fancy and Gochujang glaze\./,
            );
            expect(problem?.fieldErrors.map((e) => e.path)).toEqual(["scales.1.levels"]);
        });

        it("changing a level's id while it's in use counts as removing it", () => {
            const c = content();
            c.scales.scales[0].levels[2].id = "obscene";
            expect(checkContent(c, { saving: "scales", before: fixtures })?.message).toMatch(
                /Richness: Fat-ass is still used/,
            );
        });

        it("renaming a level and keeping its id is fine", () => {
            const c = content();
            c.scales.scales[0].levels[2].name = "Unreasonable";
            expect(checkContent(c, { saving: "scales", before: fixtures })).toBeNull();
        });

        it("removing a whole scale in use flags the scales list", () => {
            const c = content();
            c.scales.scales = c.scales.scales.filter((s) => s.id !== "heat");
            const problem = checkContent(c, { saving: "scales", before: fixtures });
            expect(problem?.message).toMatch(
                /The Heat scale is still used by Mapo tofu, Shin ramyun, but fancy and Gochujang glaze\./,
            );
            expect(problem?.fieldErrors.map((e) => e.path)).toEqual(["scales"]);
        });

        it("removing a Heat level no recipe is tagged with, or has notes or overrides for, is fine", () => {
            const c = content();
            c.scales.scales[1].levels.push({ id: "nuclear", name: "Nuclear", default: false });
            expect(checkContent(c, { saving: "scales" })).toBeNull();
            const later = structuredClone(c);
            later.scales.scales[1].levels.pop();
            expect(checkContent(later, { saving: "scales", before: c })).toBeNull();
        });

        it("removing the instant food category while a recipe has it", () => {
            const c = content();
            c.categories.categories = c.categories.categories.filter((cat) => cat.slug !== "instant");
            const problem = checkContent(c, { saving: "categories", before: fixtures });
            expect(problem?.message).toMatch(
                /^The category “Foods that involve some sort of instant food.*” is still used by Shin ramyun, but fancy\./,
            );
            expect(problem?.fieldErrors.map((e) => e.path)).toEqual(["categories"]);
        });

        it("removing a category used only as an extra one", () => {
            const c = content();
            c.categories.categories = c.categories.categories.filter((cat) => cat.slug !== "crowd");
            const problem = checkContent(c, { saving: "categories", before: fixtures });
            expect(problem?.message).toMatch(
                /Pan-seared steak, Mapo tofu, Crispy smashed potatoes and Chimichurri\. Change those recipes first/,
            );
        });

        it("renaming or reordering categories keeps the same recipes in them", () => {
            const c = content();
            c.categories.categories[2].name = "Salads, basically.";
            c.categories.categories.reverse();
            expect(checkContent(c, { saving: "categories" })).toBeNull();
        });
    });
});

describe("warnContent", () => {
    it("has nothing to warn about yet", () => {
        expect(warnContent(fixtures)).toEqual([]);
    });
});

describe("listOf", () => {
    it("joins like a sentence", () => {
        expect([listOf([]), listOf(["a"]), listOf(["a", "b"]), listOf(["a", "b", "c"])]).toEqual([
            "",
            "a",
            "a and b",
            "a, b and c",
        ]);
    });
});
