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

describe("checkContent: meals", () => {
    const steakNight = (c: Content) => c.meals.meals.find((m) => m.slug === "steak-night")!;
    /** Steak night's veg option, slot 2 option 0. */
    const veg = (c: Content) => steakNight(c).slots[2].options[0];
    const VEG = at("seared-mixed-veg");
    const RICE = at("plain-steamed-rice");

    it("passes every fixture meal, whatever is being saved", () => {
        for (const saving of ["site", "categories", "scales", "recipes", "meals"] as const) {
            expect(checkContent(fixtures, { saving })).toBeNull();
        }
    });

    describe("a meals save flags the meal's fields that point at nothing", () => {
        const meals = (c: Content) => checkContent(c, { saving: "meals", before: fixtures });

        it("Steak night in the bougie category is accepted", () => {
            const c = content();
            expect(steakNight(c).category).toBe("bougie");
            expect(meals(c)).toBeNull();
        });

        it("a main or extra category that doesn't exist", () => {
            const c = content();
            steakNight(c).category = "fancy";
            steakNight(c).alsoIn = ["potluck"];
            const problem = meals(c);
            expect(problem?.message).toMatch(/^Some meals point at .* Nothing was saved\.$/);
            expect(problem?.fieldErrors).toEqual([
                { path: "meals.0.category", message: expect.stringMatching(/fancy/) },
                { path: "meals.0.alsoIn", message: expect.stringMatching(/potluck/) },
            ]);
        });

        it("an option for truffle-fries, which no recipe has as its slug", () => {
            const c = content();
            steakNight(c).slots[1].options.push({
                recipe: "truffle-fries",
                default: false,
                skip: [{ ingredient: "truffle-fries/truffle-oil" }],
                add: [],
                pairsWith: [],
                clashesWith: [],
            });
            // Only the recipe: its skips can't be checked against a recipe that isn't there.
            expect(meals(c)?.fieldErrors).toEqual([
                { path: "meals.0.slots.1.options.2.recipe", message: `There's no recipe "truffle-fries".` },
            ]);
        });

        it("the veg skipping pan-seared-steak/butter, another recipe's ingredient", () => {
            const c = content();
            veg(c).skip = [{ ingredient: "pan-seared-steak/butter" }];
            expect(meals(c)?.fieldErrors).toEqual([
                {
                    path: "meals.0.slots.2.options.0.skip.0.ingredient",
                    message: expect.stringMatching(/Seared mixed veg/),
                },
            ]);
        });

        it("the veg skipping seared-mixed-veg/truffle-oil, which the recipe doesn't have", () => {
            const c = content();
            veg(c).skip.push({ ingredient: "seared-mixed-veg/truffle-oil" });
            expect(meals(c)?.fieldErrors).toEqual([
                {
                    path: "meals.0.slots.2.options.0.skip.1.ingredient",
                    message: 'Seared mixed veg has no ingredient "truffle-oil".',
                },
            ]);
        });

        it("a new meal saved over the fixtures' recipes, with no category, is accepted", () => {
            const c = content();
            c.meals.meals.push({ ...structuredClone(steakNight(c)), slug: "steak-night-2", category: "" });
            expect(meals(c)).toBeNull();
        });
    });

    describe("a recipes save that breaks a meal is refused, naming the meals", () => {
        const recipes = (c: Content) => checkContent(c, { saving: "recipes", before: fixtures });

        it("removing the veg's olive-oil line while Steak night skips it", () => {
            const c = content();
            recipe(c, "seared-mixed-veg").ingredients = recipe(c, "seared-mixed-veg").ingredients.filter(
                (l) => l.id !== "olive-oil",
            );
            expect(recipes(c)).toEqual({
                message:
                    "seared-mixed-veg/olive-oil is still skipped by Steak night. Change that meal first. Nothing was saved.",
                fieldErrors: [
                    {
                        path: `recipes.${VEG}.ingredients`,
                        message: "seared-mixed-veg/olive-oil is still skipped by Steak night.",
                    },
                ],
            });
        });

        it("changing the id of the olive-oil line counts as removing it", () => {
            const c = content();
            recipe(c, "seared-mixed-veg").ingredients.find((l) => l.id === "olive-oil")!.id = "evoo";
            expect(recipes(c)?.message).toMatch(/seared-mixed-veg\/olive-oil is still skipped by Steak night/);
        });

        it("rewording the olive-oil line and keeping its id is accepted, and Steak night still skips it", () => {
            const c = content();
            recipe(c, "seared-mixed-veg").ingredients.find((l) => l.id === "olive-oil")!.item =
                "extra virgin olive oil";
            expect(recipes(c)).toBeNull();
            expect(veg(c).skip).toEqual([{ ingredient: "seared-mixed-veg/olive-oil" }]);
        });

        it("removing a seared mixed veg ingredient no meal skips is accepted", () => {
            const c = content();
            recipe(c, "seared-mixed-veg").ingredients = recipe(c, "seared-mixed-veg").ingredients.filter(
                (l) => l.id !== "garlic",
            );
            expect(recipes(c)).toBeNull();
        });

        it("changing plain steamed rice's slug flags the slug and names Steak night", () => {
            const c = content();
            recipe(c, "plain-steamed-rice").slug = "jasmine-rice";
            expect(recipes(c)).toEqual({
                message: "Plain steamed rice is still used by Steak night. Change that meal first. Nothing was saved.",
                fieldErrors: [
                    { path: `recipes.${RICE}.slug`, message: "Plain steamed rice is still used by Steak night." },
                ],
            });
        });

        it("removing seared mixed veg flags the list and names Steak night", () => {
            const c = content();
            c.recipes.recipes = c.recipes.recipes.filter((r) => r.slug !== "seared-mixed-veg");
            expect(recipes(c)?.fieldErrors).toEqual([
                { path: "recipes", message: "Seared mixed veg is still used by Steak night." },
            ]);
        });

        it("a recipe problem and a meal problem in one save are both reported", () => {
            const c = content();
            recipe(c, "pan-seared-steak").category = "fancy";
            c.recipes.recipes = c.recipes.recipes.filter((r) => r.slug !== "gochujang-glaze");
            const problem = recipes(c);
            expect(problem?.message).toMatch(
                /^Some recipes point at .* Gochujang glaze is still used by Steak night\. Change that meal first\. Nothing was saved\.$/,
            );
            expect(problem?.fieldErrors.map((e) => e.path)).toEqual([`recipes.${STEAK}.category`, "recipes"]);
        });
    });

    describe("a categories save that breaks a meal is refused, naming the meals", () => {
        it("removing the bougie category while Steak night has it as its main category", () => {
            const c = content();
            c.categories.categories = c.categories.categories.filter((cat) => cat.slug !== "bougie");
            const problem = checkContent(c, { saving: "categories", before: fixtures });
            expect(problem?.message).toMatch(
                /^The category “Foods that are super bougie.*” is still used by .*Steak night\. Change those recipes and meals first\. Nothing was saved\.$/,
            );
            expect(problem?.fieldErrors.map((e) => e.path)).toEqual(["categories"]);
        });

        it("removing a category only a meal uses names just the meal", () => {
            const c = content();
            steakNight(c).alsoIn = ["no-cook"];
            for (const r of c.recipes.recipes) {
                r.alsoIn = r.alsoIn.filter((slug) => slug !== "no-cook");
                if (r.category === "no-cook") r.category = "mid";
            }
            const before = structuredClone(c);
            c.categories.categories = c.categories.categories.filter((cat) => cat.slug !== "no-cook");
            expect(checkContent(c, { saving: "categories", before })?.message).toMatch(
                /is still used by Steak night\. Change that meal first\. Nothing was saved\.$/,
            );
        });

        it("a scales save never involves meals", () => {
            const c = content();
            steakNight(c).category = "gone"; // Stored inconsistently somehow: not this save's doing.
            expect(checkContent(c, { saving: "scales", before: fixtures })).toBeNull();
        });
    });
});

describe("warnContent: meal spots too close for their insets", () => {
    const STEAK_NIGHT_PHOTO = { width: 1600, height: 1067 };
    const sized = () => STEAK_NIGHT_PHOTO;

    it("warns once about Steak night's starch and sauce, at the sauce's spot, naming the starch", () => {
        expect(warnContent(fixtures, sized)).toEqual([
            {
                path: "meals.0.slots.3.spot",
                message: "Close to the starch spot: if both are swapped, the page moves this inset aside.",
            },
        ]);
    });

    it("says nothing about Steak night's other spots, or a meal whose spots are far apart", () => {
        const c = content();
        c.meals.meals[0].slots[3].spot = { x: 80, y: 85 };
        expect(warnContent(c, sized)).toEqual([]);
    });

    it("gives a small inset less room: 22% of the width apart is fine with one, and too close at full size", () => {
        const c = content();
        c.meals.meals[0].slots[1].spot = { x: 42, y: 20 };
        c.meals.meals[0].slots[3].spot = { x: 20, y: 20 };
        expect(warnContent(c, sized)).toEqual([]);
        c.meals.meals[0].slots[3].smallInset = false;
        expect(warnContent(c, sized)).toHaveLength(1);
    });

    it("says nothing about a slot with no spot", () => {
        const c = content();
        delete c.meals.meals[0].slots[3].spot;
        expect(warnContent(c, sized)).toEqual([]);
    });

    it("measures down the photo in its own proportions", () => {
        // Spots 20% of the height apart: on a wide 3:1 photo that's too close; on a 1:2 portrait, far over.
        const c = content();
        delete c.meals.meals[0].slots[0].spot;
        delete c.meals.meals[0].slots[2].spot;
        c.meals.meals[0].slots[3].spot = { x: 41, y: 38 };
        expect(warnContent(c, () => ({ width: 3000, height: 1000 }))).toHaveLength(1);
        expect(warnContent(c, () => ({ width: 1000, height: 2000 }))).toEqual([]);
    });

    it("uses 3:2 when the photo's size can't be read", () => {
        expect(warnContent(fixtures)).toEqual(warnContent(fixtures, sized));
        expect(warnContent(fixtures, () => undefined)).toHaveLength(1);
        expect(warnContent(fixtures, () => ({ width: 0, height: 0 }))).toHaveLength(1);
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
