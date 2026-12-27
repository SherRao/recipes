import { describe, expect, it } from "vitest";
import { mealsSchema, recipesSchema } from "@/content/schema";
import { fixtures } from "@/content/seed";
import type { Meal, MealOption } from "@/content/types";

/*
 * The meals schema on its own (add-meals specs/meal-content): what holds within one meal. References to recipes,
 * ingredients and categories are checked across sections (consistency.test.ts).
 */

const option = (recipe: string, extra: Partial<MealOption> = {}): MealOption => ({
    recipe,
    default: false,
    skip: [],
    add: [],
    pairsWith: [],
    clashesWith: [],
    ...extra,
});

/** Steak night as the specs describe it. Slots: 0 main, 1 starch, 2 veg, 3 sauce. */
const steakNight = (): Meal => ({
    slug: "steak-night",
    name: "Steak night",
    story: "a steak, a starch, some veg and a sauce.",
    photo: { src: "/fixtures/steak-night.webp", alt: "Steak night as I plate it." },
    category: "bougie",
    alsoIn: [],
    details: {},
    gamePlan: [
        { text: "start the mash", when: ["restaurant-mash"] },
        { text: "start the rice, 25 min before the steak", when: ["plain-steamed-rice"] },
        { text: "sear the steak", when: [] },
        { text: "veg goes in the steak pan while it rests", when: [] },
        { text: "sauce last, plate it all", when: [] },
    ],
    slots: [
        { id: "main", name: "Main", spot: { x: 30, y: 66 }, options: [option("pan-seared-steak", { default: true })] },
        {
            id: "starch",
            name: "Starch",
            spot: { x: 41, y: 18 },
            options: [
                option("restaurant-mash", { default: true, clashesWith: ["gochujang-glaze"] }),
                option("plain-steamed-rice", { pairsWith: ["soy-butter-pan-sauce", "gochujang-glaze"] }),
            ],
        },
        {
            id: "veg",
            name: "Veg",
            spot: { x: 73, y: 42 },
            options: [
                option("seared-mixed-veg", {
                    default: true,
                    note: "once the steak is resting, cook the veg in the same pan with the drippings, then deglaze with the dijon and worcestershire for a pan sauce",
                    skip: [{ ingredient: "seared-mixed-veg/olive-oil" }],
                    add: [
                        { id: "dijon", quantity: 1, unit: "tsp", item: "dijon mustard" },
                        { id: "worcestershire", quantity: 1, unit: "tsp", item: "worcestershire sauce" },
                    ],
                }),
            ],
        },
        {
            id: "sauce",
            name: "Sauce",
            spot: { x: 20, y: 22 },
            options: [
                option("dijon-worcestershire-pan-sauce", { default: true }),
                option("soy-butter-pan-sauce"),
                option("gochujang-glaze"),
            ],
        },
    ],
});

type Edit = (meal: Meal & Record<string, unknown>) => void;

/** The paths a meals section with Steak night changed by `edit` fails at, as the content API reports them. */
const flagged = (edit: Edit = () => {}, meals: Meal[] = [steakNight()]) => {
    edit(meals[0] as Meal & Record<string, unknown>);
    const parsed = mealsSchema.safeParse({ meals });
    return parsed.success ? [] : parsed.error.issues.map((i) => i.path.join("."));
};

describe("meals: accepted saves", () => {
    it("Steak night with its spots, a fixed main, the veg's skip, adds and note, pairings, a clash and a game plan", () => {
        const parsed = mealsSchema.parse({ meals: [steakNight()] });
        expect(parsed.meals[0]).toEqual(steakNight());
        expect(parsed.meals[0].slots.map((s) => s.spot)).toEqual([
            { x: 30, y: 66 },
            { x: 41, y: 18 },
            { x: 73, y: 42 },
            { x: 20, y: 22 },
        ]);
        expect(parsed.meals[0].gamePlan.map((g) => g.text)).toEqual(steakNight().gamePlan.map((g) => g.text));
    });

    it("a sauce slot with no spot", () => {
        expect(flagged((m) => delete m.slots[3].spot)).toEqual([]);
    });

    it("a slot with a small inset, a full-size one, or nothing said about it", () => {
        expect(steakNight().slots.map((s) => s.smallInset)).toEqual([undefined, undefined, undefined, undefined]);
        expect(flagged((m) => (m.slots[3].smallInset = true))).toEqual([]);
        expect(flagged((m) => (m.slots[1].smallInset = false))).toEqual([]);
        expect(mealsSchema.parse(fixtures.meals).meals[0].slots[3].smallInset).toBe(true);
    });

    it("no category, and owner details left blank or sent as empty strings", () => {
        expect(flagged((m) => (m.category = ""))).toEqual([]);
        const meal = steakNight() as unknown as Record<string, unknown>;
        meal.details = { serves: "", totalMinutes: "", handsOnMinutes: "", cost: "" };
        const parsed = mealsSchema.parse({ meals: [meal] });
        expect(Object.values(parsed.meals[0].details).filter((v) => v !== undefined)).toEqual([]);
    });

    it("owner details: serves 2, 50 minutes with 40 hands-on, $$", () => {
        expect(flagged((m) => (m.details = { serves: 2, totalMinutes: 50, handsOnMinutes: 40, cost: 2 }))).toEqual([]);
    });

    it("missing lists read as none", () => {
        const meal = steakNight() as unknown as Record<string, unknown>;
        delete meal.alsoIn;
        delete meal.details;
        delete meal.gamePlan;
        const slots = meal.slots as Record<string, unknown>[];
        const options = slots[0].options as Record<string, unknown>[];
        for (const key of ["skip", "add", "pairsWith", "clashesWith"]) delete options[0][key];
        const parsed = mealsSchema.parse({ meals: [meal] });
        expect(parsed.meals[0]).toMatchObject({ alsoIn: [], details: {}, gamePlan: [] });
        expect(parsed.meals[0].slots[0].options[0]).toMatchObject({
            skip: [],
            add: [],
            pairsWith: [],
            clashesWith: [],
        });
    });

    it("an added line with an empty levels list", () => {
        expect(flagged((m) => ((m.slots[2].options[0].add[0] as Record<string, unknown>).levels = []))).toEqual([]);
    });
});

describe("meals: rejected saves flag the field at fault", () => {
    it("a meal with no slots", () => {
        expect(
            flagged((m) => {
                m.slots = [];
                m.gamePlan = [];
            }),
        ).toEqual(["meals.0.slots"]);
    });

    it("two meals with the same slug flag the second", () => {
        expect(flagged(() => {}, [steakNight(), steakNight()])).toEqual(["meals.1.slug"]);
    });

    it("a meal with no photo", () => {
        expect(flagged((m) => delete (m as Partial<Meal>).photo)).toEqual(["meals.0.photo"]);
    });

    it("a photo without alt text", () => {
        expect(flagged((m) => (m.photo.alt = " "))).toEqual(["meals.0.photo.alt"]);
        expect(flagged((m) => delete (m.photo as Partial<Meal["photo"]>).alt)).toEqual(["meals.0.photo.alt"]);
    });

    it("a focal point 101% down", () => {
        expect(flagged((m) => (m.photo.focus = { x: 50, y: 101 }))).toEqual(["meals.0.photo.focus.y"]);
    });

    it("a spot 140% across", () => {
        expect(flagged((m) => (m.slots[1].spot = { x: 140, y: 18 }))).toEqual(["meals.0.slots.1.spot.x"]);
    });

    it("a spot with an across value but no down value", () => {
        expect(flagged((m) => (m.slots[1].spot = { x: 41 } as Meal["slots"][0]["spot"]))).toEqual([
            "meals.0.slots.1.spot.y",
        ]);
    });

    it("a spot that isn't a point", () => {
        for (const spot of [41, "41,18", [41, 18], { x: 41, y: 18, z: 0 }, null]) {
            const paths = flagged((m) => ((m.slots[1] as Record<string, unknown>).spot = spot));
            expect(paths.length, JSON.stringify(spot)).toBeGreaterThan(0);
            for (const path of paths) expect(path, JSON.stringify(spot)).toMatch(/^meals\.0\.slots\.1\.spot/);
        }
    });

    it("an extra category without a main one, or the main one again", () => {
        expect(
            flagged((m) => {
                m.category = "";
                m.alsoIn = ["crowd"];
            }),
        ).toEqual(["meals.0.category"]);
        expect(flagged((m) => (m.alsoIn = ["bougie"]))).toEqual(["meals.0.alsoIn"]);
    });

    it("two slots with the same id flag the second", () => {
        expect(flagged((m) => (m.slots[3].id = "starch"))).toEqual(["meals.0.slots.3.id"]);
    });

    it("a slot with no options", () => {
        expect(
            flagged((m) => {
                m.slots[3].options = [];
                m.slots[1].options.forEach((o) => ((o.pairsWith = []), (o.clashesWith = [])));
            }),
        ).toEqual(["meals.0.slots.3.options"]);
    });

    it("a slot with two options and neither the default", () => {
        expect(flagged((m) => (m.slots[1].options[0].default = false))).toEqual(["meals.0.slots.1.options"]);
    });

    it("a slot with two defaults", () => {
        expect(flagged((m) => (m.slots[1].options[1].default = true))).toEqual(["meals.0.slots.1.options"]);
    });

    it("an option with no recipe picked", () => {
        expect(flagged((m) => (m.slots[3].options[0].recipe = ""))).toEqual(["meals.0.slots.3.options.0.recipe"]);
    });

    it("the same recipe in two slots flags the second", () => {
        expect(flagged((m) => m.slots[2].options.push(option("plain-steamed-rice")))).toEqual([
            "meals.0.slots.2.options.1.recipe",
        ]);
    });

    it("a skip that isn't recipe/ingredient, or no ingredient picked", () => {
        for (const ingredient of ["olive-oil", "seared-mixed-veg:olive-oil", "Seared mixed veg/olive oil", ""]) {
            expect(
                flagged((m) => (m.slots[2].options[0].skip = [{ ingredient }])),
                ingredient,
            ).toEqual(["meals.0.slots.2.options.0.skip.0.ingredient"]);
        }
    });

    it("the same ingredient skipped twice flags the second", () => {
        expect(flagged((m) => m.slots[2].options[0].skip.push({ ingredient: "seared-mixed-veg/olive-oil" }))).toEqual([
            "meals.0.slots.2.options.0.skip.1.ingredient",
        ]);
    });

    it("an added line with zero quantity", () => {
        expect(flagged((m) => (m.slots[2].options[0].add[0].quantity = 0))).toEqual([
            "meals.0.slots.2.options.0.add.0.quantity",
        ]);
    });

    it("an added line with an upper quantity that isn't above the quantity", () => {
        expect(flagged((m) => (m.slots[2].options[0].add[0].quantityMax = 1))).toEqual([
            "meals.0.slots.2.options.0.add.0.quantityMax",
        ]);
    });

    it("an added line with no item", () => {
        expect(flagged((m) => (m.slots[2].options[0].add[0].item = ""))).toEqual([
            "meals.0.slots.2.options.0.add.0.item",
        ]);
    });

    it("an added line tagged with a level", () => {
        expect(
            flagged((m) => ((m.slots[2].options[0].add[0] as Record<string, unknown>).levels = ["richness:fat-ass"])),
        ).toEqual(["meals.0.slots.2.options.0.add.0.levels"]);
    });

    it("two added lines with the same id flag the second", () => {
        expect(flagged((m) => (m.slots[2].options[0].add[1].id = "dijon"))).toEqual([
            "meals.0.slots.2.options.0.add.1.id",
        ]);
    });

    it("pairing within the same slot", () => {
        expect(flagged((m) => m.slots[1].options[1].pairsWith.push("restaurant-mash"))).toEqual([
            "meals.0.slots.1.options.1.pairsWith",
        ]);
    });

    it("pairing with a recipe not in the meal", () => {
        expect(flagged((m) => m.slots[1].options[1].pairsWith.push("mapo-tofu"))).toEqual([
            "meals.0.slots.1.options.1.pairsWith",
        ]);
    });

    it("a clash within the same slot, or with a recipe not in the meal", () => {
        expect(flagged((m) => m.slots[3].options[1].clashesWith.push("gochujang-glaze"))).toEqual([
            "meals.0.slots.3.options.1.clashesWith",
        ]);
        expect(flagged((m) => m.slots[3].options[1].clashesWith.push("mapo-tofu"))).toEqual([
            "meals.0.slots.3.options.1.clashesWith",
        ]);
    });

    it("pairing and clashing with the same option, written on one side, flags the clash", () => {
        expect(flagged((m) => m.slots[1].options[1].clashesWith.push("gochujang-glaze"))).toEqual([
            "meals.0.slots.1.options.1.clashesWith",
        ]);
    });

    it("pairing and clashing with the same option, written on opposite sides, flags the clash", () => {
        expect(flagged((m) => m.slots[3].options[2].clashesWith.push("plain-steamed-rice"))).toEqual([
            "meals.0.slots.3.options.2.clashesWith",
        ]);
    });

    it("a recipe listed twice in pairings", () => {
        expect(flagged((m) => m.slots[1].options[1].pairsWith.push("gochujang-glaze"))).toEqual([
            "meals.0.slots.1.options.1.pairsWith",
        ]);
    });

    it("a game plan step tagged with mapo tofu, which isn't an option", () => {
        expect(flagged((m) => (m.gamePlan[2].when = ["mapo-tofu"]))).toEqual(["meals.0.gamePlan.2.when"]);
    });

    it("a game plan step tagged twice with one option", () => {
        expect(flagged((m) => (m.gamePlan[0].when = ["restaurant-mash", "restaurant-mash"]))).toEqual([
            "meals.0.gamePlan.0.when",
        ]);
    });

    it("a game plan step with no text", () => {
        expect(flagged((m) => (m.gamePlan[2].text = " "))).toEqual(["meals.0.gamePlan.2.text"]);
    });

    it("60 minutes hands-on and 50 minutes total flags the hands-on time", () => {
        expect(flagged((m) => (m.details = { totalMinutes: 50, handsOnMinutes: 60 }))).toEqual([
            "meals.0.details.handsOnMinutes",
        ]);
    });

    it("one time without the other flags the blank one, sent as nothing or as an empty string", () => {
        for (const blank of [undefined, ""] as unknown as undefined[]) {
            expect(flagged((m) => (m.details = { totalMinutes: 50, handsOnMinutes: blank }))).toEqual([
                "meals.0.details.handsOnMinutes",
            ]);
            expect(flagged((m) => (m.details = { totalMinutes: blank, handsOnMinutes: 40 }))).toEqual([
                "meals.0.details.totalMinutes",
            ]);
        }
    });

    it("a small inset that isn't yes or no", () => {
        expect(flagged((m) => ((m.slots[3] as Record<string, unknown>).smallInset = "yes"))).toEqual([
            "meals.0.slots.3.smallInset",
        ]);
    });

    it("serves that aren't a positive whole number", () => {
        for (const serves of [0, -2, 2.5, "two"]) {
            expect(
                flagged((m) => ((m.details as Record<string, unknown>).serves = serves)),
                String(serves),
            ).toEqual(["meals.0.details.serves"]);
        }
    });

    it("a cost tier that isn't 1 to 3", () => {
        for (const cost of [0, 4, "$$"]) {
            expect(
                flagged((m) => ((m.details as Record<string, unknown>).cost = cost)),
                String(cost),
            ).toEqual(["meals.0.details.cost"]);
        }
    });
});

describe("recipes: short names", () => {
    const at = fixtures.recipes.recipes.findIndex((r) => r.slug === "plain-steamed-rice");
    const withShort = (short: string) => {
        const data = structuredClone(fixtures.recipes);
        data.recipes[at].short = short;
        return recipesSchema.safeParse(data);
    };

    it("accept a short name like rice, and none", () => {
        expect(withShort("rice").success).toBe(true);
        expect(withShort("").success).toBe(true);
        expect(recipesSchema.safeParse(fixtures.recipes).success).toBe(true);
    });

    it("refuse a short name of 30 characters, flagging it", () => {
        expect(withShort("x".repeat(30)).error?.issues.map((i) => i.path.join("."))).toEqual([`recipes.${at}.short`]);
    });
});
