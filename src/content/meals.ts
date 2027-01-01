import { listOf } from "./consistency";
import { NBSP } from "./format";
import { formatAmount } from "./quantities";
import { defaultLevels, resolveDetails, shownLines } from "./scales";
import { titleParts, type TitlePart } from "./title";
import type { Chosen, Details, Meal, MealOption, MealSlot, Recipe, Scale } from "./types";
import { readVersion, versionAnnouncement, writeVersion } from "./version";
import { common } from "./en/common";
import { meal as copy } from "./en/meal";
import { fill } from "./template";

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

/* Names in sentences ------------------------------------------------------------------------------------------- */

/** How a meal's sentences name a dish: its short name, or its name in lowercase. "rice", "seared mixed veg". */
export const shortName = (recipe: Pick<Recipe, "name" | "short">) => recipe.short?.trim() || recipe.name.toLowerCase();

/** A recipe's short name by slug, or the slug if it's somehow unknown. */
const nameIn = (dishes: Dishes) => (slug: string) => {
    const recipe = dishes.get(slug);
    return recipe ? shortName(recipe) : slug;
};

/* Pairings and clashes (design.md Decision 6) ------------------------------------------------------------------- */

/** Every option `field` links `recipe` to, whichever of the two options it's written on. */
const twoWay = (meal: Meal, recipe: string, field: "pairsWith" | "clashesWith") => {
    const linked = new Set<string>();
    for (const slot of meal.slots) {
        for (const option of slot.options) {
            if (option.recipe === recipe) option[field].forEach((r) => linked.add(r));
            else if (option[field].includes(recipe)) linked.add(option.recipe);
        }
    }
    linked.delete(recipe);
    return linked;
};

/** The options `recipe` goes with: those it lists and those that list it. */
export const pairedWith = (meal: Meal, recipe: string) => twoWay(meal, recipe, "pairsWith");

/** The options `recipe` doesn't really work with: those it lists and those that list it. */
export const clashedWith = (meal: Meal, recipe: string) => twoWay(meal, recipe, "clashesWith");

/** The current picks in the slots other than `slot`, in slot order. */
const otherPicks = (meal: Meal, plate: Plate, slot: MealSlot) =>
    meal.slots.filter((s) => s.id !== slot.id).map((s) => plate[s.id]);

/** One option in a slot's menu, with the picks in other slots it goes with and doesn't really work with. */
export type MenuOption = {
    recipe: string;
    picked: boolean;
    goesWith: string[];
    clashesWith: string[];
    /** "goes with rice", "doesn't really work with mash": nothing, one or both. */
    labels: string[];
};

/**
 * A slot's menu: options that go with a current pick in another slot first, then the rest, each group in the owner's
 * order. Each is labelled with the picks it goes with or doesn't really work with. Nothing is hidden or disabled.
 */
export const slotMenu = (meal: Meal, plate: Plate, slotId: string, dishes: Dishes): MenuOption[] => {
    const slot = meal.slots.find((s) => s.id === slotId);
    if (!slot) return [];
    const others = otherPicks(meal, plate, slot);
    const name = nameIn(dishes);
    const items = slot.options.map((option): MenuOption => {
        const paired = pairedWith(meal, option.recipe);
        const clashed = clashedWith(meal, option.recipe);
        const goesWith = others.filter((r) => paired.has(r));
        const clashesWith = others.filter((r) => clashed.has(r));
        return {
            recipe: option.recipe,
            picked: plate[slot.id] === option.recipe,
            goesWith,
            clashesWith,
            labels: [
                ...(goesWith.length ? [fill(copy.menu.goesWith, { dishes: listOf(goesWith.map(name)) })] : []),
                ...(clashesWith.length ? [fill(copy.menu.clashesWith, { dishes: listOf(clashesWith.map(name)) })] : []),
            ],
        };
    });
    return [...items.filter((i) => i.goesWith.length), ...items.filter((i) => !i.goesWith.length)];
};

/** The nudge: the pick that suggests a change, the slot it's about and what it suggests, in the owner's order. */
export type Nudge = { slot: string; because: string; options: string[] };

/**
 * The one nudge for a plate, or null (design.md Decision 6). A slot qualifies when another slot's pick has pairings
 * into it and its own pick isn't one of them. The first qualifying slot in slot order wins, and within it the first
 * other pick in slot order, so a plate gets the same nudge however it was reached.
 */
export const nudge = (meal: Meal, plate: Plate): Nudge | null => {
    for (const slot of meal.slots) {
        for (const other of otherPicks(meal, plate, slot)) {
            const paired = pairedWith(meal, other);
            const options = slot.options.map((o) => o.recipe).filter((r) => paired.has(r));
            if (options.length && !options.includes(plate[slot.id])) return { slot: slot.id, because: other, options };
        }
    }
    return null;
};

/** A piece of a meal sentence: plain text, or a dish that can be picked (or opens its slot's menu). */
export type SentencePart =
    | { kind: "text"; text: string }
    | { kind: "dish"; text: string; slot: string; recipe: string };

/** The nudge as a sentence: "Going with rice? Try soy-butter sauce or gochujang glaze for the sauce instead." */
export const nudgeParts = (meal: Meal, found: Nudge, dishes: Dishes): SentencePart[] => {
    const name = nameIn(dishes);
    const slot = meal.slots.find((s) => s.id === found.slot)!;
    const parts: SentencePart[] = [{ kind: "text", text: fill(copy.nudge.ask, { dish: name(found.because) }) }];
    found.options.forEach((recipe, i) => {
        if (i > 0) parts.push({ kind: "text", text: i === found.options.length - 1 ? ` ${common.or} ` : ", " });
        parts.push({ kind: "dish", text: name(recipe), slot: slot.id, recipe });
    });
    parts.push({ kind: "text", text: fill(copy.nudge.forSlot, { slot: slot.name.toLowerCase() }) });
    return parts;
};

/** A sentence's text. */
export const sentenceText = (parts: { text: string }[]) => parts.map((p) => p.text).join("");

/**
 * One soft line for each pair of current picks that don't really work together, whichever side it's written on,
 * earlier slot first: "mash doesn't really work with gochujang glaze".
 */
export const clashLines = (meal: Meal, plate: Plate, dishes: Dishes) => {
    const name = nameIn(dishes);
    const picks = meal.slots.map((s) => plate[s.id]);
    return picks.flatMap((a, i) =>
        picks
            .slice(i + 1)
            .filter((b) => clashedWith(meal, a).has(b))
            .map((b) => ({ a, b, text: fill(copy.clash, { a: name(a), b: name(b) }) })),
    );
};

/* Level words (design.md Decision 6) ---------------------------------------------------------------------------- */

/** The recipes on the plate, in slot order. */
export const plateRecipes = (meal: Meal, plate: Plate, dishes: Dishes) =>
    meal.slots.flatMap((s) => {
        const recipe = dishes.get(plate[s.id]);
        return recipe ? [recipe] : [];
    });

/**
 * The scales the dishes on the plate use, once each, in the scales section's order: the title's level words. A plate
 * has no single recipe to take an order from.
 */
export const plateScales = (meal: Meal, plate: Plate, dishes: Dishes, scales: Scale[]) => {
    const used = new Set(plateRecipes(meal, plate, dishes).flatMap((r) => r.scales));
    return scales.filter((s) => used.has(s.id));
};

/* Dishes, servings and the shopping list (design.md Decision 7) ------------------------------------------------- */

/** An ingredient line of a dish on the plate, at the plate's servings. */
export type DishLine = {
    id: string;
    /** Added for this meal (it's bought for it). */
    added: boolean;
    /** One of the recipe's own lines that this meal leaves out: kept in the dish's list, left off the shopping list. */
    skipped: boolean;
    quantity?: number;
    quantityMax?: number;
    unit?: string;
    item: string;
    note?: string;
};

type Line = { id: string; quantity?: number; quantityMax?: number; unit?: string; item: string; note?: string };

/** A line as a dish line, its quantities times `ratio`. Only the keys it has are set. */
const scaledLine = (l: Line, ratio: number, added: boolean, skipped: boolean): DishLine => ({
    id: l.id,
    added,
    skipped,
    ...(l.quantity !== undefined && { quantity: l.quantity * ratio }),
    ...(l.quantityMax !== undefined && { quantityMax: l.quantityMax * ratio }),
    ...(l.unit && { unit: l.unit }),
    item: l.item,
    ...(l.note && { note: l.note }),
});

/**
 * A dish's ingredient lines in a meal: the recipe's lines shown at the chosen levels, each marked skipped if the
 * option skips it, then the option's added lines, every quantity multiplied by `ratio` (the plate's servings over the
 * recipe's own). A skipped line that isn't shown at these levels stays hidden.
 */
export const dishLines = (recipe: Recipe, option: MealOption, chosen: Chosen, ratio: number): DishLine[] => {
    const skipped = new Set(option.skip.map((s) => s.ingredient));
    return [
        ...shownLines(recipe.ingredients, chosen).map((l) =>
            scaledLine(l, ratio, false, skipped.has(`${recipe.slug}/${l.id}`)),
        ),
        ...option.add.map((l) => scaledLine(l, ratio, true, false)),
    ];
};

/** One dish on the plate: its slot, the option picked, its recipe, and its lines at the plate's levels and servings. */
export type PlateDish = { slot: MealSlot; option: MealOption; recipe: Recipe; ratio: number; lines: DishLine[] };

/** The dishes on the plate in slot order, each scaled to `serves` from its recipe's own serves. */
export const plateDishes = (meal: Meal, plate: Plate, dishes: Dishes, chosen: Chosen, serves: number): PlateDish[] =>
    meal.slots.flatMap((slot) => {
        const option = pickedOption(slot, plate);
        const recipe = dishes.get(option.recipe);
        if (!recipe) return [];
        const ratio = serves / recipe.details.serves;
        return [{ slot, option, recipe, ratio, lines: dishLines(recipe, option, chosen, ratio) }];
    });

/** An amount on the shopping list, in one unit as first written ("" for none). */
export type ShoppingAmount = { unit: string; quantity: number; quantityMax?: number };

/** One thing to buy: its item as first written, and its amounts, one per unit (none for "salt, to taste"). */
export type ShoppingItem = { item: string; amounts: ShoppingAmount[] };

/** Item text as the list merges it: trimmed, lowercase, spaces collapsed. */
const itemKey = (item: string) => item.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * What to buy for these lines, skipped ones left out: one entry per item (by its text, normalized), in the order
 * items first appear. Within an item, amounts in the same unit are added, a range adding its low and high ends
 * separately (a fixed amount adds to both); different units stay side by side. Lines with no quantity add no amount.
 * Notes are left off. Units are never converted.
 */
export const shoppingList = (lines: DishLine[]): ShoppingItem[] => {
    type Sum = { unit: string; low: number; high: number; range: boolean };
    const items = new Map<string, { item: string; units: Map<string, Sum> }>();
    for (const line of lines) {
        if (line.skipped) continue;
        const key = itemKey(line.item);
        const entry = items.get(key) ?? { item: line.item.trim(), units: new Map<string, Sum>() };
        items.set(key, entry);
        if (line.quantity === undefined) continue;
        const unit = (line.unit ?? "").trim();
        const sum = entry.units.get(unit.toLowerCase()) ?? { unit, low: 0, high: 0, range: false };
        sum.low += line.quantity;
        sum.high += line.quantityMax ?? line.quantity;
        sum.range ||= line.quantityMax !== undefined;
        entry.units.set(unit.toLowerCase(), sum);
    }
    return [...items.values()].map(({ item, units }) => ({
        item,
        amounts: [...units.values()].map(({ unit, low, high, range }) => ({
            unit,
            quantity: low,
            ...(range && { quantityMax: high }),
        })),
    }));
};

/** A shopping list entry's amounts: "7 tbsp", "2 tbsp + 100 g", "1 to 2 cups", or "" for none. Units don't wrap. */
export const formatShoppingAmounts = (entry: ShoppingItem) =>
    entry.amounts.map((a) => [formatAmount(a, 1, 1), a.unit].filter(Boolean).join(NBSP)).join(" + ");

/* Details (design.md Decision 7) -------------------------------------------------------------------------------- */

/** The sum of some numbers, or undefined if any is. */
const sumOf = (values: (number | undefined)[]) =>
    values.some((v) => v === undefined) ? undefined : (values as number[]).reduce((a, b) => a + b, 0);

/** The smallest or largest of some numbers, or undefined if any is (or there are none). */
const extreme = (values: (number | undefined)[], pick: (...n: number[]) => number) =>
    !values.length || values.some((v) => v === undefined) ? undefined : pick(...(values as number[]));

/** A meal's details: each one the owner's, worked out from the dishes, or left out when blank. */
export type MealPlateDetails = Partial<Details>;

/**
 * A meal's details for a plate at the chosen levels: each dish's details after its level overrides, then serves =
 * the smallest, total and hands-on = the sums, cost = the highest tier, travels well = all do, holds = the shortest.
 * Any dish blank makes that detail blank. The owner's values replace the worked-out ones for every plate. Blank
 * details are left out.
 */
export const mealDetails = (meal: Meal, plate: Plate, chosen: Chosen, dishes: Dishes): MealPlateDetails => {
    const each = plateRecipes(meal, plate, dishes).map((r) => resolveDetails(r, chosen));
    const of = <K extends keyof Details>(key: K) => each.map((d) => d[key]);
    const travels = of("travelsWell");
    const details: MealPlateDetails = {
        serves: meal.details.serves ?? extreme(of("serves"), Math.min),
        totalMinutes: meal.details.totalMinutes ?? sumOf(of("totalMinutes")),
        handsOnMinutes: meal.details.handsOnMinutes ?? sumOf(of("handsOnMinutes")),
        cost: meal.details.cost ?? (extreme(of("cost"), Math.max) as Details["cost"]),
        travelsWell: !travels.length || travels.some((t) => t === undefined) ? undefined : travels.every(Boolean),
        holdsHours: extreme(of("holdsHours"), Math.min),
    };
    return Object.fromEntries(Object.entries(details).filter(([, v]) => v !== undefined)) as MealPlateDetails;
};

/** The servings a meal is written for: the owner's, or the smallest of its default plate's dishes (2 if unknown). */
export const mealServes = (meal: Meal, dishes: Dishes) => mealDetails(meal, defaultPlate(meal), {}, dishes).serves ?? 2;

/* The title and the plate line (design.md Decision 5) ----------------------------------------------------------- */

/** A piece of a meal's title: a recipe title's part, or a dish word that opens its slot's menu. */
export type MealTitlePart = TitlePart | { kind: "dish"; text: string; slot: string; recipe: string };

/** Dish words for some slots' picks, by short name, joined "a and b" or "a, b and c". */
const dishWords = (meal: Meal, plate: Plate, dishes: Dishes, slots: MealSlot[]): MealTitlePart[] => {
    const name = nameIn(dishes);
    return slots.flatMap((slot, i): MealTitlePart[] => [
        ...(i > 0 ? [{ kind: "text" as const, text: i === slots.length - 1 ? ` ${common.and} ` : ", " }] : []),
        { kind: "dish", text: name(plate[slot.id]), slot: slot.id, recipe: plate[slot.id] },
    ]);
};

/**
 * The meal's title: its name, then "with" and the short names of the picks that differ from the default (in slot
 * order), then the level word of each scale on the plate and the servings, as a recipe's title says them. "Steak
 * night, normal, for 2." and "Steak night with rice and soy-butter sauce, fat-ass, for 4." `scales` are the plate's
 * (`plateScales`).
 */
export const mealTitleParts = (
    meal: Meal,
    plate: Plate,
    dishes: Dishes,
    scales: Scale[],
    chosen: Chosen,
    serves: number,
): MealTitlePart[] => {
    const changed = meal.slots.filter((s) => plate[s.id] !== defaultOption(s).recipe);
    // A recipe title's parts after its "Name,": the level words, then "for N."
    const [, ...rest] = titleParts("", scales, chosen, serves);
    return [
        { kind: "text", text: meal.name },
        ...(changed.length
            ? [{ kind: "text" as const, text: ` ${copy.title.with} ` }, ...dishWords(meal, plate, dishes, changed)]
            : []),
        { kind: "text", text: "," },
        ...rest,
    ];
};

/**
 * The plate line: "On the plate: steak, rice, seared veg and soy-butter sauce." Every dish in slot order. Each dish
 * word says whether its slot has alternatives (a menu to open) or is fixed.
 */
export const plateLineParts = (meal: Meal, plate: Plate, dishes: Dishes) => [
    { kind: "text" as const, text: copy.plateLine },
    ...dishWords(meal, plate, dishes, meal.slots).map((p) =>
        p.kind === "dish" ? { ...p, fixed: (meal.slots.find((s) => s.id === p.slot)?.options.length ?? 0) < 2 } : p,
    ),
    { kind: "text" as const, text: "." },
];

/* The game plan (design.md Decision 2) -------------------------------------------------------------------------- */

/** A game-plan step as shown: numbered in the order shown. */
export type PlanStepShown = { number: number; text: string };

/**
 * The game plan for a plate: untagged steps always, and a tagged step when, for every slot it's tagged for, that
 * slot's pick is one of its tags (each recipe is in one slot). Tags naming no option of the meal are ignored. Steps
 * keep the owner's order and are numbered as shown. A meal with no steps gets none.
 */
export const planSteps = (meal: Meal, plate: Plate): PlanStepShown[] =>
    meal.gamePlan
        .filter((step) => {
            const bySlot = new Map<string, Set<string>>();
            for (const recipe of step.when) {
                const slot = slotOf(meal, recipe);
                if (!slot) continue;
                bySlot.set(slot.id, (bySlot.get(slot.id) ?? new Set()).add(recipe));
            }
            return [...bySlot].every(([slot, tags]) => tags.has(plate[slot]));
        })
        .map((step, i) => ({ number: i + 1, text: step.text }));

/* Around the meal's page ---------------------------------------------------------------------------------------- */

/** A meal a recipe is part of, and the address that opens it with the recipe picked. */
export type MealLink = { name: string; href: string };

/** Every meal that offers a recipe in any slot, in the meals section's order (design.md Decision 8). */
export const partOf = (recipe: string, meals: Meal[], recipes: Recipe[]): MealLink[] =>
    meals.flatMap((stored) => {
        const meal = usableMeal(stored, recipes);
        const slot = slotOf(meal, recipe);
        if (!slot) return [];
        const picked = defaultOption(slot).recipe === recipe ? "" : `?with=${recipe}`;
        return [{ name: meal.name, href: `/meals/${meal.slug}${picked}` }];
    });

/**
 * What a screen reader hears after a change: each dish that was swapped and where it now shows, then the levels and
 * servings. "Starch is now Plain steamed rice, shown on top of the photo. Showing Normal, 2 servings."
 */
export const mealAnnouncement = (
    meal: Meal,
    dishes: Dishes,
    scales: Scale[],
    before: MealVersion,
    after: MealVersion,
) => {
    const swaps = meal.slots
        .filter((slot) => after.plate[slot.id] !== before.plate[slot.id])
        .map((slot) => {
            const recipe = after.plate[slot.id];
            const where = defaultOption(slot).recipe === recipe ? copy.announcement.inPhoto : copy.announcement.onTop;
            return fill(copy.announcement.swap, {
                slot: slot.name,
                dish: dishes.get(recipe)?.name ?? recipe,
                where: slot.spot ? where : "",
            });
        });
    return [...swaps, versionAnnouncement(plateScales(meal, after.plate, dishes, scales), after)].join(" ");
};
