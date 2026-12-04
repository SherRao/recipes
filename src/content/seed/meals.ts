import type { Meal, MealOption } from "@/content/types";

/** An option. Only the keys given are set, so the fixture reads back from the store exactly as written. */
const option = (
    recipe: string,
    { skip = [], add = [], pairsWith = [], clashesWith = [], ...rest }: Partial<Omit<MealOption, "recipe">> = {},
): MealOption => ({ recipe, default: false, ...rest, skip, add, pairsWith, clashesWith });

/**
 * Steak night (add-meals design.md Decision 10): a fixed steak, a starch, a veg and a sauce. Steak and mash share
 * Richness and the glaze brings Heat, so it exercises a shared level word, a level word appearing, merging butter, a
 * dish with no time (the rice), pairings and a clash seen from both sides, tagged game-plan steps and every
 * adjustment. Its photo and spots are the `prototypes/dish-plate/` Hotspots demo's; the starch and sauce spots are
 * closer than an inset, so it also gets the spot warning.
 */
const steakNight: Meal = {
    slug: "steak-night",
    name: "Steak night",
    story: [
        "this is the meal i make when i want someone to think i have my life together. a steak, a starch, some veg and a sauce, which sounds boring until you realize basically everything gets cooked in the same pan and the sauce is free.",
        "the default plate is the restaurant one. but honestly, swap whatever. rice with soy-butter is a whole different vibe and it slaps just as hard.",
        "one rule. do not wash the pan between things. that brown crusty stuff on the bottom is the entire point.",
    ].join("\n\n"),
    photo: {
        src: "/fixtures/steak-night.webp",
        alt: "Steak night as I plate it: a peppered steak, a scoop of mash, a heap of crunchy veg and pan sauce in a little jug, on a white plate.",
    },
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
        {
            id: "main",
            name: "Main",
            spot: { x: 30, y: 66 },
            options: [option("pan-seared-steak", { default: true })],
        },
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
};

/** The meals section. Until the section is wired in, `fixtures` doesn't carry it. */
export const meals: { meals: Meal[] } = { meals: [steakNight] };
