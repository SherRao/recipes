import type { Category, Meal, Recipe } from "./types";

/*
 * Picking what pages show from the content. Lenient: if stored content is somehow inconsistent (it shouldn't be,
 * since every save is checked across sections), an unknown category reads as none instead of failing the page.
 */

/** A recipe's main category, or undefined if it has none (or names one that doesn't exist). */
export const mainCategory = (recipe: Pick<Recipe, "category">, categories: Category[]) =>
    recipe.category ? categories.find((c) => c.slug === recipe.category) : undefined;

/**
 * The recipes listed in a category: every recipe that has it as its main or an extra category, once each, in the
 * order of the recipes section. A recipe whose main category doesn't exist is listed nowhere, like one with none.
 */
export const recipesIn = (slug: string, recipes: Recipe[], categories: Category[]) =>
    recipes.filter((r) => mainCategory(r, categories) && (r.category === slug || r.alsoIn.includes(slug)));

/**
 * The meals listed in a category, like `recipesIn`: main or extra category, in the meals section's order. A meal with
 * no category (or one that doesn't exist) is listed nowhere; its own page still works (add-meals Decision 8).
 */
export const mealsIn = (slug: string, meals: Meal[], categories: Category[]) =>
    meals.filter((m) => mainCategory(m, categories) && (m.category === slug || m.alsoIn.includes(slug)));

/**
 * The categories with at least one recipe or meal listed in them (as main or extra), in the owner's order: the chip
 * row's categories, each of which has a page worth opening.
 */
export const listedCategories = (categories: Category[], recipes: Recipe[], meals: Meal[] = []) =>
    categories.filter(
        (c) => recipesIn(c.slug, recipes, categories).length > 0 || mealsIn(c.slug, meals, categories).length > 0,
    );

/**
 * The home page's groups: each category with the meals and recipes whose main category it is, in the owner's order,
 * so each shows once. Categories that are no recipe's or meal's main one are left out (their extras are on their own
 * page).
 */
export const gallery = (categories: Category[], recipes: Recipe[], meals: Meal[] = []) =>
    categories
        .map((category) => ({
            category,
            meals: meals.filter((m) => m.category === category.slug),
            recipes: recipes.filter((r) => r.category === category.slug),
        }))
        .filter((g) => g.recipes.length > 0 || g.meals.length > 0);

export const findRecipe = (slug: string, recipes: Recipe[]) => recipes.find((r) => r.slug === slug);

export const findCategory = (slug: string, categories: Category[]) => categories.find((c) => c.slug === slug);

/** A story's paragraphs: split on blank lines. */
export const paragraphs = (story: string) =>
    story
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean);

/** The first sentences of a story, up to about `max` characters, for descriptions and link previews. */
export const excerpt = (story: string, max = 160) => {
    const text = paragraphs(story).join(" ").replace(/\s+/g, " ");
    if (text.length <= max) return text;
    const sentences = text.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [];
    let out = "";
    for (const sentence of sentences) {
        if ((out + sentence).trim().length > max) break;
        out += sentence;
    }
    return out.trim() || `${text.slice(0, max - 1).trimEnd()}…`;
};
