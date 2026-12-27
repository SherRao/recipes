import { cacheLife, cacheTag } from "next/cache";
import { contentTag, getCategories, getMeals, getRecipes, getScales } from "@/content";
import {
    defaultPlate,
    dishesOf,
    mealServes,
    plateDishes,
    plateRecipes,
    plateScales,
    usableMeal,
} from "@/content/meals";
import { defaultLevels, everyCombination, scalesOf, shownLines } from "@/content/scales";
import type { Category, Chosen, Details, Meal, Photo, Recipe, Scale } from "@/content/types";
import { ESTIMATES_TAG, getEstimates } from "@/estimates";
import { effectiveDetails, effectiveMealDetails, type DetailField, type Estimates } from "@/estimates/effective";
import { normalizeText } from "./normalize";

/*
 * The search index (add-prompt-search design.md Decision 5): one entry per recipe and per meal (its default plate),
 * with every level combination's shown ingredients and details worked out ahead, so matching a search is a
 * pure pass over plain data.
 */

/** One version of an entry: its levels, the ingredients it shows and its details at those levels. */
export type Combination = {
    levels: Chosen;
    isDefault: boolean;
    /** Each shown ingredient's item, normalized. */
    ingredients: string[];
    details: Details;
    /** The details that are estimates, not the owner's. */
    estimated: DetailField[];
};

export type IndexEntry = {
    kind: "recipe" | "meal";
    slug: string;
    name: string;
    photo: Photo;
    /** The main category's slug, if it has one. */
    category: string | undefined;
    /** Main and extra category slugs. */
    categories: string[];
    /** The name, normalized. */
    nameText: string;
    /** Each of its categories' name and chip label, normalized. */
    categoryText: string[];
    /** The main category's place in the owner's order; entries with none sort last. */
    categoryRank: number;
    /** Its place in its section. */
    position: number;
    /** The ids of the scales it uses. */
    scales: string[];
    /** Default first. */
    combinations: Combination[];
    /** For a meal: how many dishes its default plate has. */
    dishes?: number;
};

/** The most combinations an entry gets in full; past it, the default and every single-scale change from it. */
export const MAX_COMBINATIONS = 64;

/** The level combinations to index for these scales: default first, then the rest in the scales' own order. */
export const combinationsOf = (scales: Scale[]): Chosen[] => {
    const defaults = defaultLevels(scales);
    const same = (c: Chosen) => scales.every((s) => c[s.id] === defaults[s.id]);
    const total = scales.reduce((n, s) => n * s.levels.length, 1);
    if (total <= MAX_COMBINATIONS) return [defaults, ...everyCombination(scales).filter((c) => !same(c))];
    const single = scales.flatMap((s) =>
        s.levels.filter((l) => l.id !== defaults[s.id]).map((l) => ({ ...defaults, [s.id]: l.id })),
    );
    return [defaults, ...single];
};

const categoryNames = (slugs: string[], categories: Category[]) =>
    slugs.flatMap((slug) => {
        const c = categories.find((x) => x.slug === slug);
        return c ? [normalizeText(c.name), normalizeText(c.short)] : [];
    });

/** What a recipe and a meal share: their words, and their place among the categories. */
const listing = (item: Recipe | Meal, position: number, categories: Category[]) => {
    // Lenient like the pages: a main category that doesn't exist reads as none.
    const main = categories.findIndex((c) => c.slug === item.category);
    const slugs =
        main === -1 ? [] : [item.category, ...item.alsoIn.filter((s) => categories.some((c) => c.slug === s))];
    return {
        slug: item.slug,
        name: item.name,
        photo: item.photo,
        category: main === -1 ? undefined : item.category,
        categories: slugs,
        nameText: normalizeText(item.name),
        categoryText: categoryNames(slugs, categories),
        categoryRank: main === -1 ? Number.MAX_SAFE_INTEGER : main,
        position,
    };
};

export type IndexContent = {
    categories: Category[];
    scales: Scale[];
    recipes: Recipe[];
    meals?: Meal[];
    /** Current estimates, for the details the owner left blank. */
    estimates?: Estimates;
};

const recipeEntry = (
    recipe: Recipe,
    position: number,
    { categories, scales, estimates = {} }: IndexContent,
): IndexEntry => {
    const used = scalesOf(recipe, scales);
    return {
        kind: "recipe",
        ...listing(recipe, position, categories),
        scales: used.map((s) => s.id),
        combinations: combinationsOf(used).map((levels, i) => ({
            levels,
            isDefault: i === 0,
            ingredients: shownLines(recipe.ingredients, levels).map((line) => normalizeText(line.item)),
            ...effectiveDetails(recipe, levels, estimates[recipe.slug]),
        })),
    };
};

/**
 * A meal's default plate. Its scales are those of the dishes on that plate, not of every option, so a level filter
 * can't match a meal that doesn't show it. Null for a meal with no dishes left.
 */
const mealEntry = (
    stored: Meal,
    position: number,
    { categories, scales, recipes, estimates = {} }: IndexContent,
): IndexEntry | null => {
    const meal = usableMeal(stored, recipes);
    const dishes = dishesOf(meal, recipes);
    const plate = defaultPlate(meal);
    const count = plateRecipes(meal, plate, dishes).length;
    if (!count) return null;
    const used = plateScales(meal, plate, dishes, scales);
    const serves = mealServes(meal, dishes);
    return {
        kind: "meal",
        ...listing(meal, position, categories),
        scales: used.map((s) => s.id),
        combinations: combinationsOf(used).map((levels, i) => {
            const { details, estimated } = effectiveMealDetails(meal, plate, levels, dishes, estimates);
            return {
                levels,
                isDefault: i === 0,
                ingredients: plateDishes(meal, plate, dishes, levels, serves).flatMap((dish) =>
                    dish.lines.filter((line) => !line.skipped).map((line) => normalizeText(line.item)),
                ),
                details: { ...details, serves },
                estimated,
            };
        }),
        dishes: count,
    };
};

/** Builds the index from content. Pure, for the tests; pages use `getSearchIndex`. */
export const buildSearchIndex = (content: IndexContent): IndexEntry[] => [
    ...content.recipes.map((r, i) => recipeEntry(r, i, content)),
    ...(content.meals ?? []).flatMap((m, i) => mealEntry(m, i, content) ?? []),
];

/** The estimates are passed in, so an index made while they couldn't be read is never the one kept for later. */
const build = async (estimates: Estimates): Promise<IndexEntry[]> => {
    "use cache";
    cacheTag(contentTag("recipes"), contentTag("meals"), contentTag("categories"), contentTag("scales"), ESTIMATES_TAG);
    cacheLife("max");
    const [categories, scales, recipes, meals] = await Promise.all([
        getCategories(),
        getScales(),
        getRecipes(),
        getMeals(),
    ]);
    return buildSearchIndex({ categories, scales, recipes, meals, estimates });
};

/** The index through the Next.js cache, kept until a save to any section it reads, or a new estimate, expires it. */
export const getSearchIndex = async () => build(await getEstimates());
