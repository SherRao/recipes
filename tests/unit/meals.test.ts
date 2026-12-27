import { describe, expect, it } from "vitest";
import {
    clashedWith,
    clashLines,
    defaultMealVersion,
    defaultPlate,
    dishesOf,
    mealAnnouncement,
    mealScales,
    nudge,
    nudgeParts,
    pairedWith,
    partOf,
    plateScales,
    readMealVersion,
    resolvePlate,
    sentenceText,
    shortName,
    slotMenu,
    usableMeal,
    withPick,
    writeMealVersion,
} from "@/content/meals";
import { fixtures } from "@/content/seed";
import type { Meal } from "@/content/types";

/*
 * Meal logic on Steak night (add-meals design.md Decisions 5 to 7). Slots: main (steak, fixed), starch (mash*, rice),
 * veg (seared veg*, fixed), sauce (dijon sauce*, soy-butter sauce, gochujang glaze).
 */

const { recipes } = fixtures.recipes;
const { scales } = fixtures.scales;
const steakNight = () => usableMeal(structuredClone(fixtures.meals.meals[0]), recipes);
const meal = steakNight();
const dishes = dishesOf(meal, recipes);
const SCALES = mealScales(meal, dishes, scales);

const DEFAULT = {
    main: "pan-seared-steak",
    starch: "restaurant-mash",
    veg: "seared-mixed-veg",
    sauce: "dijon-worcestershire-pan-sauce",
};

describe("resolvePlate", () => {
    it("puts every slot on its default with no picks", () => {
        expect(resolvePlate(meal)).toEqual(DEFAULT);
        expect(defaultPlate(meal)).toEqual(DEFAULT);
        expect(Object.keys(resolvePlate(meal))).toEqual(["main", "starch", "veg", "sauce"]);
    });

    it("puts valid picks in their slots, whatever their order, and leaves the other slots on their default", () => {
        expect(resolvePlate(meal, ["gochujang-glaze", "plain-steamed-rice"])).toEqual({
            ...DEFAULT,
            starch: "plain-steamed-rice",
            sauce: "gochujang-glaze",
        });
    });

    it("ignores a pick that isn't an option, like mapo tofu", () => {
        expect(resolvePlate(meal, ["mapo-tofu"])).toEqual(DEFAULT);
        expect(resolvePlate(meal, ["mapo-tofu", "plain-steamed-rice"])).toEqual({
            ...DEFAULT,
            starch: "plain-steamed-rice",
        });
    });

    it("keeps the first of two picks in one slot", () => {
        expect(resolvePlate(meal, ["soy-butter-pan-sauce", "gochujang-glaze"]).sauce).toBe("soy-butter-pan-sauce");
        expect(resolvePlate(meal, ["gochujang-glaze", "soy-butter-pan-sauce"]).sauce).toBe("gochujang-glaze");
    });

    it("changes one slot with withPick, and nothing for a recipe that isn't an option", () => {
        const rice = withPick(meal, DEFAULT, "plain-steamed-rice");
        expect(rice).toEqual({ ...DEFAULT, starch: "plain-steamed-rice" });
        expect(withPick(meal, rice, "mapo-tofu")).toBe(rice);
    });
});

describe("the meal's address", () => {
    const read = (search: string) => readMealVersion(search, meal, SCALES, 2);
    const write = (version: ReturnType<typeof read>, search = "") => writeMealVersion(search, meal, SCALES, 2, version);

    it("is bare for the default plate, levels and servings", () => {
        expect(read("")).toEqual({ plate: DEFAULT, chosen: { richness: "normal", heat: "mild" }, serves: 2 });
        expect(write(read(""))).toBe("");
    });

    it("reads and writes the owner's fat-ass rice and gochujang plate for four", () => {
        const search = "?with=plain-steamed-rice,gochujang-glaze&richness=fat-ass&serves=4";
        const version = read(search);
        expect(version).toEqual({
            plate: { ...DEFAULT, starch: "plain-steamed-rice", sauce: "gochujang-glaze" },
            chosen: { richness: "fat-ass", heat: "mild" },
            serves: 4,
        });
        expect(write(version)).toBe(search);
    });

    it("lists the changed picks in slot order, whatever order they were made in", () => {
        const plate = withPick(meal, withPick(meal, DEFAULT, "gochujang-glaze"), "plain-steamed-rice");
        expect(write({ plate, chosen: { richness: "normal", heat: "mild" }, serves: 2 })).toBe(
            "?with=plain-steamed-rice,gochujang-glaze",
        );
    });

    it("keeps a level of a scale not on the plate, so it comes back with its dish", () => {
        expect(write({ plate: DEFAULT, chosen: { richness: "normal", heat: "spicy" }, serves: 2 })).toBe("?heat=spicy");
        expect(read("?heat=spicy").chosen.heat).toBe("spicy");
    });

    it("falls back to the defaults for bad picks, levels and servings", () => {
        expect(read("?with=mapo-tofu,,%20&richness=obscene&heat=&serves=99")).toEqual(read(""));
        expect(read("?serves=0").serves).toBe(2);
        expect(read("?serves=8").serves).toBe(8);
        expect(read("?serves=9").serves).toBe(2);
        expect(read("?serves=2.5").serves).toBe(2);
    });

    it("drops a stale with when back on the default plate, and keeps parameters it doesn't own", () => {
        expect(write(read(""), "?with=plain-steamed-rice&utm=x")).toBe("?utm=x");
    });
});

describe("usableMeal: lenient reads", () => {
    const broken = (): Meal => {
        const m = structuredClone(fixtures.meals.meals[0]);
        m.slots[1].options[0].recipe = "gone-mash"; // the starch's default
        m.slots[1].options[1].pairsWith.push("gone-sauce");
        m.slots[3].options = m.slots[3].options.map((o) => ({ ...o, recipe: `gone-${o.recipe}` }));
        m.slots[2].options[0].skip.push({ ingredient: "seared-mixed-veg/truffle-oil" });
        m.gamePlan.push({ text: "only for gone things", when: ["gone-mash"] });
        return m;
    };

    it("drops missing options, empty slots, unknown skips and tags, and steps only for dropped options", () => {
        const m = usableMeal(broken(), recipes);
        expect(m.slots.map((s) => s.id)).toEqual(["main", "starch", "veg"]);
        expect(m.slots[1].options).toEqual([
            expect.objectContaining({ recipe: "plain-steamed-rice", default: true, pairsWith: [] }),
        ]);
        expect(m.slots[2].options[0].skip).toEqual([{ ingredient: "seared-mixed-veg/olive-oil" }]);
        expect(m.gamePlan.map((g) => g.text)).not.toContain("start the mash");
        expect(m.gamePlan.map((g) => g.text)).not.toContain("only for gone things");
        expect(m.gamePlan.map((g) => g.text)).toContain("start the rice, 25 min before the steak");
    });

    it("changes nothing in a meal that holds", () => {
        expect(usableMeal(fixtures.meals.meals[0], recipes)).toEqual(fixtures.meals.meals[0]);
    });
});

const RICE = "plain-steamed-rice";
const MASH = "restaurant-mash";
const DIJON = "dijon-worcestershire-pan-sauce";
const SOY = "soy-butter-pan-sauce";
const GOCHU = "gochujang-glaze";
const plateWith = (...picks: string[]) => resolvePlate(meal, picks);
/** A menu's options as [recipe, labels]. */
const menu = (plate: ReturnType<typeof plateWith>, slot: string) =>
    slotMenu(meal, plate, slot, dishes).map((o) => [o.recipe, o.labels]);

describe("pairings and clashes hold both ways", () => {
    it("rice pairs with soy-butter sauce and gochujang glaze, and they pair with rice without listing it", () => {
        expect([...pairedWith(meal, RICE)]).toEqual([SOY, GOCHU]);
        expect([...pairedWith(meal, SOY)]).toEqual([RICE]);
        expect([...pairedWith(meal, GOCHU)]).toEqual([RICE]);
        expect([...pairedWith(meal, DIJON)]).toEqual([]);
    });

    it("mash clashes with gochujang glaze, and the glaze with mash", () => {
        expect([...clashedWith(meal, MASH)]).toEqual([GOCHU]);
        expect([...clashedWith(meal, GOCHU)]).toEqual([MASH]);
    });
});

describe("slot menus", () => {
    it("with rice as the starch, the sauce menu puts soy-butter sauce and the glaze first, going with rice", () => {
        expect(menu(plateWith(RICE), "sauce")).toEqual([
            [SOY, ["goes with rice"]],
            [GOCHU, ["goes with rice"]],
            [DIJON, []],
        ]);
    });

    it("with the glaze as the sauce, the starch menu puts rice first and labels mash as not really working", () => {
        expect(menu(plateWith(GOCHU), "starch")).toEqual([
            [RICE, ["goes with gochujang glaze"]],
            [MASH, ["doesn't really work with gochujang glaze"]],
        ]);
    });

    it("with mash as the starch, the sauce menu labels the glaze as not really working with mash", () => {
        expect(menu(defaultPlate(meal), "sauce")).toEqual([
            [DIJON, []],
            [SOY, []],
            [GOCHU, ["doesn't really work with mash"]],
        ]);
    });

    it("marks the current pick and keeps every option, for a fixed slot too", () => {
        const sauces = slotMenu(meal, plateWith(RICE, DIJON), "sauce", dishes);
        expect(sauces.filter((o) => o.picked).map((o) => o.recipe)).toEqual([DIJON]);
        expect(sauces).toHaveLength(3);
        expect(slotMenu(meal, defaultPlate(meal), "main", dishes).map((o) => o.recipe)).toEqual(["pan-seared-steak"]);
        expect(slotMenu(meal, defaultPlate(meal), "dessert", dishes)).toEqual([]);
    });
});

describe("the nudge", () => {
    const said = (plate: ReturnType<typeof plateWith>) => {
        const found = nudge(meal, plate);
        return found && sentenceText(nudgeParts(meal, found, dishes));
    };

    it("rice with the dijon sauce suggests the sauces that go with rice", () => {
        expect(nudge(meal, plateWith(RICE))).toEqual({ slot: "sauce", because: RICE, options: [SOY, GOCHU] });
        expect(said(plateWith(RICE))).toBe(
            "Going with rice? Try soy-butter sauce or gochujang glaze for the sauce instead.",
        );
    });

    it("the glaze with mash suggests rice for the starch: the later slot nudges the earlier one", () => {
        expect(said(plateWith(GOCHU))).toBe("Going with gochujang glaze? Try rice for the starch instead.");
    });

    it("offers each suggestion as a pick in its slot", () => {
        const parts = nudgeParts(meal, nudge(meal, plateWith(RICE))!, dishes);
        expect(parts.filter((p) => p.kind === "dish")).toEqual([
            { kind: "dish", text: "soy-butter sauce", slot: "sauce", recipe: SOY },
            { kind: "dish", text: "gochujang glaze", slot: "sauce", recipe: GOCHU },
        ]);
    });

    it("says nothing on the default plate, or once a pairing is followed", () => {
        expect(nudge(meal, defaultPlate(meal))).toBeNull();
        expect(nudge(meal, plateWith(RICE, SOY))).toBeNull();
        expect(nudge(meal, plateWith(RICE, GOCHU))).toBeNull();
    });

    it("is at most one per plate: the first qualifying slot in slot order", () => {
        // Rice pairs into the sauce and the veg; the veg comes first.
        const m = structuredClone(meal);
        m.slots[2].options.push({
            recipe: "chimichurri",
            default: false,
            skip: [],
            add: [],
            pairsWith: [RICE],
            clashesWith: [],
        });
        const d = dishesOf(m, recipes);
        const found = nudge(m, resolvePlate(m, [RICE]));
        expect(found).toEqual({ slot: "veg", because: RICE, options: ["chimichurri"] });
        expect(sentenceText(nudgeParts(m, found!, d))).toBe("Going with rice? Try chimichurri for the veg instead.");
    });
});

describe("clash lines", () => {
    it("say mash doesn't really work with gochujang glaze, whichever is picked last", () => {
        expect(clashLines(meal, plateWith(GOCHU), dishes)).toEqual([
            { a: MASH, b: GOCHU, text: "mash doesn't really work with gochujang glaze" },
        ]);
    });

    it("are none when nothing on the plate clashes", () => {
        expect(clashLines(meal, defaultPlate(meal), dishes)).toEqual([]);
        expect(clashLines(meal, plateWith(RICE, GOCHU), dishes)).toEqual([]);
    });
});

describe("short names", () => {
    it("use the recipe's short name, or its name in lowercase", () => {
        expect(shortName(dishes.get(RICE)!)).toBe("rice");
        expect(shortName({ name: "Seared mixed veg" })).toBe("seared mixed veg");
        expect(shortName({ name: "Seared mixed veg", short: " " })).toBe("seared mixed veg");
    });
});

describe("the plate's level words", () => {
    const words = (plate: ReturnType<typeof plateWith>) => plateScales(meal, plate, dishes, scales).map((s) => s.id);

    it("default Steak night names Richness only, since steak and mash share it", () => {
        expect(words(defaultPlate(meal))).toEqual(["richness"]);
    });

    it("the gochujang glaze brings in Heat, after Richness in the scales section's order", () => {
        expect(words(plateWith(GOCHU))).toEqual(["richness", "heat"]);
    });

    it("the meal keeps a level for every scale any option uses, so a Heat level chosen earlier comes back", () => {
        expect(SCALES.map((s) => s.id)).toEqual(["richness", "heat"]);
        // Spicy chosen with the glaze, the glaze swapped away (Heat's word goes), then back.
        let version = readMealVersion(`?with=${GOCHU}&heat=spicy`, meal, SCALES, 2);
        version = { ...version, plate: withPick(meal, version.plate, DIJON) };
        expect(words(version.plate)).toEqual(["richness"]);
        version = { ...version, plate: withPick(meal, version.plate, GOCHU) };
        expect(words(version.plate)).toEqual(["richness", "heat"]);
        expect(version.chosen.heat).toBe("spicy");
    });

    it("a plate with no scales names no levels", () => {
        expect(plateScales(meal, defaultPlate(meal), dishes, [])).toEqual([]);
    });
});

describe("partOf", () => {
    const [steakNight] = fixtures.meals.meals;

    it("links a default to the meal, and an alternative to the meal with it picked", () => {
        expect(partOf("pan-seared-steak", [steakNight], recipes)).toEqual([
            { name: "Steak night", href: "/meals/steak-night" },
        ]);
        expect(partOf("plain-steamed-rice", [steakNight], recipes)).toEqual([
            { name: "Steak night", href: "/meals/steak-night?with=plain-steamed-rice" },
        ]);
    });

    it("lists every meal that offers it in the section's order, uncategorized ones too, and none for mapo tofu", () => {
        const second = { ...steakNight, slug: "second", name: "Second", category: "" };
        expect(partOf("restaurant-mash", [second, steakNight], recipes).map((m) => m.name)).toEqual([
            "Second",
            "Steak night",
        ]);
        expect(partOf("mapo-tofu", [second, steakNight], recipes)).toEqual([]);
    });
});

describe("mealAnnouncement", () => {
    const start = defaultMealVersion(meal, SCALES, 2);
    const says = (after: Partial<typeof start>, before = start) =>
        mealAnnouncement(meal, dishes, scales, before, { ...before, ...after });
    const rice = withPick(meal, start.plate, "plain-steamed-rice");

    it("says which dish a slot changed to and where it shows, then the levels and servings", () => {
        expect(says({ plate: rice })).toBe(
            "Starch is now Plain steamed rice, shown on top of the photo. Showing Normal, 2 servings.",
        );
        expect(says({ plate: start.plate }, { ...start, plate: rice })).toBe(
            "Starch is now Restaurant mash, in the photo. Showing Normal, 2 servings.",
        );
    });

    it("names the plate's levels only, and no dish when only a level or the servings changed", () => {
        expect(says({ plate: withPick(meal, start.plate, "gochujang-glaze") })).toContain("Showing Normal and Mild,");
        expect(says({ serves: 4 })).toBe("Showing Normal, 4 servings.");
    });
});
