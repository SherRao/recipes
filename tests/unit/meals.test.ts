import { describe, expect, it } from "vitest";
import {
    defaultPlate,
    dishesOf,
    mealScales,
    readMealVersion,
    resolvePlate,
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
