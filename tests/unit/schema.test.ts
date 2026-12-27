import { describe, expect, it } from "vitest";
import { RESERVED_ADDRESS_WORDS, sectionSchemas, type SectionKey } from "@/content/schema";
import { fixtures } from "@/content/seed";
import { paragraphs } from "@/content/select";
import type { Recipe } from "@/content/types";

/** The field paths a section fails at, as the content API reports them. */
const flagged = (key: SectionKey, data: unknown) => {
    const parsed = sectionSchemas[key].safeParse(data);
    return parsed.success ? [] : parsed.error.issues.map((i) => i.path.join("."));
};

const recipes = () => structuredClone(fixtures.recipes);
const bySlug = (data: { recipes: Recipe[] }, slug: string) => data.recipes.find((r) => r.slug === slug)!;
const indexOf = (slug: string) => fixtures.recipes.recipes.findIndex((r) => r.slug === slug);
const STEAK = indexOf("pan-seared-steak");
const MAPO = indexOf("mapo-tofu");
const RICE = indexOf("plain-steamed-rice");

/** Recipes with one recipe changed by `edit`. */
const editing = (slug: string, edit: (r: Record<string, unknown> & Recipe) => void) => {
    const data = recipes();
    edit(bySlug(data, slug) as Record<string, unknown> & Recipe);
    return data;
};

describe("recipes: rejected saves flag the field at fault", () => {
    it("a recipe with no photo", () => {
        const data = editing("pan-seared-steak", (r) => delete (r as Partial<Recipe>).photo);
        expect(flagged("recipes", data)).toEqual([`recipes.${STEAK}.photo`]);
    });

    it("a photo without alt text", () => {
        expect(
            flagged(
                "recipes",
                editing("pan-seared-steak", (r) => (r.photo.alt = " ")),
            ),
        ).toEqual([`recipes.${STEAK}.photo.alt`]);
        const missing = editing("pan-seared-steak", (r) => delete (r.photo as Partial<Recipe["photo"]>).alt);
        expect(flagged("recipes", missing)).toEqual([`recipes.${STEAK}.photo.alt`]);
    });

    it("a focal point out of range", () => {
        const data = editing("mapo-tofu", (r) => (r.photo.focus = { x: 120, y: 46 }));
        expect(flagged("recipes", data)).toEqual([`recipes.${MAPO}.photo.focus.x`]);
    });

    it("a focal point missing a coordinate", () => {
        const data = editing("mapo-tofu", (r) => (r.photo.focus = { x: 42 } as Recipe["photo"]["focus"]));
        expect(flagged("recipes", data)).toEqual([`recipes.${MAPO}.photo.focus.y`]);
    });

    it("a focal point that isn't a point", () => {
        for (const focus of [42, "42,46", [42, 46], { x: 42, y: 46, z: 1 }, null]) {
            const data = editing("mapo-tofu", (r) => ((r.photo as Record<string, unknown>).focus = focus));
            expect(flagged("recipes", data)[0], JSON.stringify(focus)).toMatch(
                new RegExp(`^recipes\\.${MAPO}\\.photo\\.focus`),
            );
        }
    });

    it("no steps, or no ingredients", () => {
        expect(
            flagged(
                "recipes",
                editing("pan-seared-steak", (r) => (r.steps = [])),
            ),
        ).toEqual([`recipes.${STEAK}.steps`]);
        expect(
            flagged(
                "recipes",
                editing("pan-seared-steak", (r) => (r.ingredients = [])),
            ),
        ).toEqual([`recipes.${STEAK}.ingredients`]);
    });

    it("a recipe with no name", () => {
        expect(
            flagged(
                "recipes",
                editing("pan-seared-steak", (r) => (r.name = "")),
            ),
        ).toEqual([`recipes.${STEAK}.name`]);
    });

    it("two recipes with the same slug flag the second", () => {
        const data = recipes();
        data.recipes.push({ ...structuredClone(data.recipes[STEAK]), name: "Steak, again" });
        expect(flagged("recipes", data)).toEqual([`recipes.${data.recipes.length - 1}.slug`]);
    });

    it("a slug that isn't lowercase words and dashes", () => {
        for (const slug of ["Pan-Seared-Steak", "pan seared steak", "pan--seared", "-steak", "steak/../x"]) {
            expect(
                flagged(
                    "recipes",
                    editing("pan-seared-steak", (r) => (r.slug = slug)),
                ),
            ).toEqual([`recipes.${STEAK}.slug`]);
        }
    });

    it("an extra category without a main one", () => {
        const data = editing("plain-steamed-rice", (r) => (r.alsoIn = ["mid"]));
        expect(flagged("recipes", data)).toEqual([`recipes.${RICE}.category`]);
    });

    it("the main category listed as an extra one too", () => {
        const data = editing("pan-seared-steak", (r) => (r.alsoIn = ["bougie", "crowd"]));
        expect(flagged("recipes", data)).toEqual([`recipes.${STEAK}.alsoIn`]);
    });

    it("two ingredient lines with the same id flag the second", () => {
        const data = editing("pan-seared-steak", (r) => (r.ingredients[4].id = "salt"));
        expect(flagged("recipes", data)).toEqual([`recipes.${STEAK}.ingredients.4.id`]);
    });

    it("a zero quantity", () => {
        const data = editing("pan-seared-steak", (r) => (r.ingredients[0].quantity = 0));
        expect(flagged("recipes", data)).toEqual([`recipes.${STEAK}.ingredients.0.quantity`]);
    });

    it("an upper quantity that isn't above the quantity, or has no quantity", () => {
        const equal = editing("pan-seared-steak", (r) => (r.ingredients[0].quantityMax = 2));
        expect(flagged("recipes", equal)).toEqual([`recipes.${STEAK}.ingredients.0.quantityMax`]);
        const alone = editing("pan-seared-steak", (r) => (r.ingredients[3].quantityMax = 2));
        expect(flagged("recipes", alone)).toEqual([`recipes.${STEAK}.ingredients.3.quantity`]);
    });

    it("hands-on time longer than the total", () => {
        const data = editing("pan-seared-steak", (r) => {
            r.details.totalMinutes = 30;
            r.details.handsOnMinutes = 40;
        });
        expect(flagged("recipes", data)).toEqual([`recipes.${STEAK}.details.handsOnMinutes`]);
    });

    it("servings that aren't a positive whole number, or a cost tier that isn't 1 to 3", () => {
        for (const serves of [0, 2.5, -1]) {
            expect(
                flagged(
                    "recipes",
                    editing("pan-seared-steak", (r) => (r.details.serves = serves)),
                ),
            ).toEqual([`recipes.${STEAK}.details.serves`]);
        }
        const cost = editing("pan-seared-steak", (r) => ((r.details as Record<string, unknown>).cost = 4));
        expect(flagged("recipes", cost)).toEqual([`recipes.${STEAK}.details.cost`]);
    });

    it("two notes for one level flag the second", () => {
        const data = editing("pan-seared-steak", (r) =>
            r.notes.push({ level: "richness:healthy", text: "another healthy note" }),
        );
        expect(flagged("recipes", data)).toEqual([
            `recipes.${STEAK}.notes.${bySlug(data, "pan-seared-steak").notes.length - 1}.level`,
        ]);
    });

    it("a level tagged twice on a line, or a tag that isn't scale:level", () => {
        const twice = editing(
            "pan-seared-steak",
            (r) => (r.ingredients[0].levels = ["richness:healthy", "richness:healthy"]),
        );
        expect(flagged("recipes", twice)).toEqual([`recipes.${STEAK}.ingredients.0.levels`]);
        const malformed = editing("pan-seared-steak", (r) => (r.steps[0].levels = ["fat-ass"]));
        expect(flagged("recipes", malformed)).toEqual([`recipes.${STEAK}.steps.0.levels.0`]);
    });

    it("a photo from another site", () => {
        const data = editing("pan-seared-steak", (r) => (r.photo.src = "https://example.com/steak.jpg"));
        expect(flagged("recipes", data)).toEqual([`recipes.${STEAK}.photo.src`]);
    });
});

describe("recipes: accepted saves", () => {
    it("salt to taste, with no quantity and no unit", () => {
        const salt = bySlug(fixtures.recipes, "pan-seared-steak").ingredients.find((l) => l.id === "salt")!;
        expect(salt).toEqual({ id: "salt", item: "salt", note: "to taste", levels: [] });
        expect(flagged("recipes", fixtures.recipes)).toEqual([]);
    });

    it("a range of 2 to 3 cloves of garlic", () => {
        const data = editing("pan-seared-steak", (r) =>
            r.ingredients.push({
                id: "more-garlic",
                quantity: 2,
                quantityMax: 3,
                unit: "cloves",
                item: "garlic",
                levels: [],
            }),
        );
        expect(flagged("recipes", data)).toEqual([]);
    });

    it("a focal point for mapo tofu at 42 across and 46 down, and none for rice", () => {
        expect(bySlug(fixtures.recipes, "mapo-tofu").photo.focus).toEqual({ x: 42, y: 46 });
        expect(bySlug(fixtures.recipes, "plain-steamed-rice").photo).not.toHaveProperty("focus");
        expect(
            flagged(
                "recipes",
                editing("mapo-tofu", (r) => delete r.photo.focus),
            ),
        ).toEqual([]);
    });

    it("steak serving 2, 30 minutes with 20 hands-on, at $$, in two categories", () => {
        const steak = bySlug(fixtures.recipes, "pan-seared-steak");
        expect(steak.details).toEqual({ serves: 2, totalMinutes: 30, handsOnMinutes: 20, cost: 2 });
        expect([steak.category, steak.alsoIn]).toEqual(["bougie", ["crowd"]]);
    });

    it("plain steamed rice with no category, no scales and no time", () => {
        const rice = bySlug(fixtures.recipes, "plain-steamed-rice");
        expect([rice.category, rice.alsoIn, rice.scales, rice.details]).toEqual(["", [], [], { serves: 2 }]);
    });

    it("missing tags, extra categories, scales, notes and overrides read as none", () => {
        const data = editing("plain-steamed-rice", (r) => {
            const loose = r as Partial<Recipe>;
            delete loose.alsoIn;
            delete loose.scales;
            delete loose.notes;
            delete loose.overrides;
            for (const line of r.ingredients) delete (line as Partial<typeof line>).levels;
        });
        const parsed = sectionSchemas.recipes.parse(data);
        expect(bySlug(parsed, "plain-steamed-rice")).toEqual(bySlug(fixtures.recipes, "plain-steamed-rice"));
    });
});

describe("categories", () => {
    const categories = () => structuredClone(fixtures.categories);

    it("refuse a chip label longer than 24 characters", () => {
        const data = categories();
        data.categories[3].short = data.categories[3].name;
        expect(data.categories[3].short).toBe("Foods that low key are kind of mid, but like are comforting and slap.");
        expect(flagged("categories", data)).toEqual(["categories.3.short"]);
    });

    it("refuse two categories with the same slug, flagging the second", () => {
        const data = categories();
        data.categories.push({ ...data.categories[0], name: "Bougie again" });
        expect(flagged("categories", data)).toEqual([`categories.${data.categories.length - 1}.slug`]);
    });

    it("accept a reorder", () => {
        const data = categories();
        data.categories.unshift(...data.categories.splice(3, 1));
        expect(flagged("categories", data)).toEqual([]);
    });
});

describe("scales", () => {
    const scales = () => structuredClone(fixtures.scales);

    it("accept Richness with Healthy, Normal and Fat-ass, Normal the default", () => {
        expect(fixtures.scales.scales[0]).toMatchObject({ id: "richness", name: "Richness" });
        expect(flagged("scales", fixtures.scales)).toEqual([]);
    });

    it("refuse two defaults, flagging the levels", () => {
        const data = scales();
        data.scales[1].levels[1].default = true;
        expect(flagged("scales", data)).toEqual(["scales.1.levels"]);
    });

    it("refuse no default, flagging the levels", () => {
        const data = scales();
        data.scales[1].levels[0].default = false;
        expect(flagged("scales", data)).toEqual(["scales.1.levels"]);
    });

    it("refuse a single level, flagging the levels list", () => {
        const data = scales();
        data.scales[0].levels = [{ id: "normal", name: "Normal", default: true }];
        expect(flagged("scales", data)).toEqual(["scales.0.levels"]);
    });

    it("refuse a scale id the site's addresses use, like serves", () => {
        for (const word of RESERVED_ADDRESS_WORDS) {
            const data = scales();
            data.scales[0].id = word;
            expect(flagged("scales", data), word).toEqual(["scales.0.id"]);
        }
    });

    it("refuse two levels with the same id, flagging the second", () => {
        const data = scales();
        data.scales[0].levels[2].id = "healthy";
        expect(flagged("scales", data)).toEqual(["scales.0.levels.2.id"]);
    });

    it("refuse two scales with the same id, flagging the second", () => {
        const data = scales();
        data.scales[1].id = "richness";
        expect(flagged("scales", data)).toEqual(["scales.1.id"]);
    });
});

describe("site", () => {
    it("refuses a blank name and a URL that isn't http(s)", () => {
        expect(flagged("site", { ...fixtures.site, name: " ", url: "javascript:alert(1)" })).toEqual(["name", "url"]);
    });

    it("reads content saved before the home page had words as the seeded words", () => {
        const { headline, lede, story, asks, ...before } = fixtures.site;
        expect(sectionSchemas.site.parse(before)).toEqual(fixtures.site);
        expect(paragraphs(story)).toHaveLength(3);
        expect([headline, lede, asks.length]).toEqual([
            "what are we eating?",
            "everything i cook, some mine, some borrowed.",
            4,
        ]);
    });

    it("refuses blank words and asks, and an ask longer than the box takes, but not a site with no asks", () => {
        const site = { ...fixtures.site, headline: " ", story: "", asks: ["ramen", "", "x".repeat(201)] };
        expect(flagged("site", site)).toEqual(["headline", "story", "asks.1", "asks.2"]);
        expect(flagged("site", { ...fixtures.site, asks: [] })).toEqual([]);
    });
});
