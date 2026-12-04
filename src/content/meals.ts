import { defaultLevels } from "./scales";
import type { Chosen, Meal, MealOption, MealSlot, Recipe, Scale } from "./types";
import { readVersion, writeVersion } from "./version";

/*
 * Meals (add-meals design.md Decisions 5 to 7): which dish is on the plate, the address that shares it, and everything
 * worked out from the plate. Pure, so the dish page and the tests share them. Every function takes a meal that has
 * been through `usableMeal`, so options whose recipe is missing are already gone.
 */

/** The recipe picked in each slot, by slot id, in slot order: `{ main: "pan-seared-steak", starch: "plain-steamed-rice" }`. */
export type Plate = Record<string, string>;

/** The recipes a meal's options use, by slug. */
export type Dishes = ReadonlyMap<string, Recipe>;

/** The recipes a meal's options use, by slug, from every recipe. */
export const dishesOf = (meal: Meal, recipes: Recipe[]): Dishes => {
    const used = new Set(meal.slots.flatMap((s) => s.options.map((o) => o.recipe)));
    return new Map(recipes.filter((r) => used.has(r.slug)).map((r) => [r.slug, r]));
};

/**
 * A meal as the page can show it (design.md Decision 4, lenient reads): options whose recipe doesn't exist are dropped,
 * then slots left with no options; a slot whose default was dropped defaults to its first option; skips of unknown
 * ingredients and pairings, clashes and game-plan tags naming dropped options are dropped; and game-plan steps whose
 * tags all named dropped options are dropped. Stored content passes the save checks, so this normally changes nothing.
 */
export const usableMeal = (meal: Meal, recipes: Recipe[]): Meal => {
    const bySlug = new Map(recipes.map((r) => [r.slug, r]));
    const slots = meal.slots
        .map((slot) => {
            const options = slot.options.filter((o) => bySlug.has(o.recipe));
            const hasDefault = options.some((o) => o.default);
            return {
                ...slot,
                options: options.map((o, i) => ({ ...o, default: hasDefault ? o.default : i === 0 })),
            };
        })
        .filter((slot) => slot.options.length > 0);
    const kept = new Set(slots.flatMap((s) => s.options.map((o) => o.recipe)));
    const keep = (list: string[]) => list.filter((r) => kept.has(r));
    return {
        ...meal,
        slots: slots.map((slot) => ({
            ...slot,
            options: slot.options.map((o) => {
                const ids = new Set(bySlug.get(o.recipe)!.ingredients.map((l) => l.id));
                return {
                    ...o,
                    skip: o.skip.filter((s) => {
                        const [recipe, id] = s.ingredient.split("/");
                        return recipe === o.recipe && ids.has(id);
                    }),
                    pairsWith: keep(o.pairsWith),
                    clashesWith: keep(o.clashesWith),
                };
            }),
        })),
        gamePlan: meal.gamePlan
            .filter((step) => !step.when.length || step.when.some((r) => kept.has(r)))
            .map((step) => ({ ...step, when: keep(step.when) })),
    };
};

/** A slot's default option. */
export const defaultOption = (slot: MealSlot): MealOption => slot.options.find((o) => o.default) ?? slot.options[0];

/** The slot a recipe is an option in, if any. A recipe is in at most one slot of a meal. */
export const slotOf = (meal: Meal, recipe: string) =>
    meal.slots.find((s) => s.options.some((o) => o.recipe === recipe));

/** The option picked in a slot. */
export const pickedOption = (slot: MealSlot, plate: Plate): MealOption =>
    slot.options.find((o) => o.recipe === plate[slot.id]) ?? defaultOption(slot);

/**
 * The plate for some picks: a pick wins if its recipe is an option in some slot of this meal, otherwise each slot has
 * its default. If two picks land in one slot, the first wins. Unknown picks are ignored.
 */
export const resolvePlate = (meal: Meal, picks: string[] = []): Plate => {
    const plate: Plate = {};
    for (const recipe of picks) {
        const slot = slotOf(meal, recipe);
        if (slot && !(slot.id in plate)) plate[slot.id] = recipe;
    }
    return Object.fromEntries(meal.slots.map((s) => [s.id, plate[s.id] ?? defaultOption(s).recipe]));
};

/** The plate with every slot on its default. */
export const defaultPlate = (meal: Meal): Plate => resolvePlate(meal);

/** The plate with one slot's pick changed, every other slot as it was. A recipe that isn't an option changes nothing. */
export const withPick = (meal: Meal, plate: Plate, recipe: string): Plate => {
    const slot = slotOf(meal, recipe);
    return slot ? { ...plate, [slot.id]: recipe } : plate;
};

/** The picks that differ from the default, in slot order. */
export const changedPicks = (meal: Meal, plate: Plate) =>
    meal.slots.filter((s) => plate[s.id] !== defaultOption(s).recipe).map((s) => plate[s.id]);

/**
 * Every scale any option of the meal uses, in the scales section's order. The chosen level of each is kept for the
 * whole visit, so a level word that goes away on a swap comes back as it was (design.md Decision 6).
 */
export const mealScales = (meal: Meal, dishes: Dishes, scales: Scale[]) => {
    const used = new Set(meal.slots.flatMap((s) => s.options.flatMap((o) => dishes.get(o.recipe)?.scales ?? [])));
    return scales.filter((s) => used.has(s.id));
};

/** A meal's dish page state: what's on the plate, the chosen level of each of the meal's scales, and the servings. */
export type MealVersion = { plate: Plate; chosen: Chosen; serves: number };

/** The default state: the default plate at each scale's default level, for the meal's serves. */
export const defaultMealVersion = (meal: Meal, scales: Scale[], serves: number): MealVersion => ({
    plate: defaultPlate(meal),
    chosen: defaultLevels(scales),
    serves,
});

/**
 * The state an address asks for: `?with=plain-steamed-rice,gochujang-glaze&richness=fat-ass&serves=4`. `with` names
 * the picks; the scale keys and `serves` are the recipe dish page's (`readVersion`), at the meal's scales and serves.
 * Anything unknown or invalid falls back to the default.
 */
export const readMealVersion = (search: string, meal: Meal, scales: Scale[], serves: number): MealVersion => {
    const picks = (new URLSearchParams(search).get("with") ?? "")
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean);
    return { plate: resolvePlate(meal, picks), ...readVersion(search, scales, serves) };
};

/**
 * The address's query for a state: `with` lists only the picks that differ from the default, in slot order, then the
 * levels and servings that differ from their defaults. Other parameters in `search` are kept. "" for the default.
 */
export const writeMealVersion = (search: string, meal: Meal, scales: Scale[], serves: number, version: MealVersion) => {
    const params = new URLSearchParams(writeVersion(search, scales, serves, version));
    params.delete("with");
    const changed = changedPicks(meal, version.plate);
    // `with` first, so the address reads in the order of the title, with its commas left readable.
    const ordered = new URLSearchParams([...(changed.length ? [["with", changed.join(",")]] : []), ...params]);
    const query = ordered.toString().replaceAll("%2C", ",");
    return query ? `?${query}` : "";
};
