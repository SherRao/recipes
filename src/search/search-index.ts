import { cacheLife, cacheTag } from "next/cache";
import { contentTag, getCategories, getRecipes, getScales } from "@/content";
import { defaultLevels, everyCombination, resolveDetails, scalesOf, shownLines } from "@/content/scales";
import type { Category, Chosen, Details, Photo, Recipe, Scale } from "@/content/types";
import { normalizeText } from "./normalize";

/*
 * The search index (add-prompt-search design.md Decision 5): one entry per recipe (and, once add-meals lands, per
 * meal), with every level combination's shown ingredients and details worked out ahead, so matching a search is a
 * pure pass over plain data.
 */

/** The details search filters on, besides serves. */
export type DetailField = "totalMinutes" | "handsOnMinutes" | "cost" | "travelsWell" | "holdsHours";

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

const recipeEntry = (recipe: Recipe, position: number, categories: Category[], scales: Scale[]): IndexEntry => {
    const used = scalesOf(recipe, scales);
    // Lenient like the pages: a main category that doesn't exist reads as none.
    const main = categories.findIndex((c) => c.slug === recipe.category);
    const slugs =
        main === -1 ? [] : [recipe.category, ...recipe.alsoIn.filter((s) => categories.some((c) => c.slug === s))];
    const combinations = combinationsOf(used).map((levels, i) => ({
        levels,
        isDefault: i === 0,
        ingredients: shownLines(recipe.ingredients, levels).map((line) => normalizeText(line.item)),
        details: resolveDetails(recipe, levels),
        // TODO(add-prompt-search 2.2, 2.3): fill blank details from current estimates through `effectiveDetails`,
        // marking them here, and tag the index `estimates`.
        estimated: [],
    }));
    return {
        kind: "recipe",
        slug: recipe.slug,
        name: recipe.name,
        photo: recipe.photo,
        category: main === -1 ? undefined : recipe.category,
        categories: slugs,
        nameText: normalizeText(recipe.name),
        categoryText: categoryNames(slugs, categories),
        categoryRank: main === -1 ? Number.MAX_SAFE_INTEGER : main,
        position,
        scales: used.map((s) => s.id),
        combinations,
    };
};

export type IndexContent = { categories: Category[]; scales: Scale[]; recipes: Recipe[] };

/** Builds the index from content. Pure, for the tests; pages use `getSearchIndex`. */
export const buildSearchIndex = ({ categories, scales, recipes }: IndexContent): IndexEntry[] => [
    ...recipes.map((r, i) => recipeEntry(r, i, categories, scales)),
    // TODO(add-meals): add each meal's default plate (add-prompt-search 6.1): scales the union of its dishes',
    // ingredients each dish's shown lines with the meal's skips and adds, and details from add-meals' worked-out
    // meal details, reusing add-meals' functions. Tag the index `content:meals` too.
];

/** The index through the Next.js cache, kept until a save to any section it reads expires it. */
export const getSearchIndex = async (): Promise<IndexEntry[]> => {
    "use cache";
    cacheTag(contentTag("recipes"), contentTag("categories"), contentTag("scales"));
    cacheLife("max");
    const [categories, scales, recipes] = await Promise.all([getCategories(), getScales(), getRecipes()]);
    return buildSearchIndex({ categories, scales, recipes });
};
