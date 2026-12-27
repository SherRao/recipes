import type { Category, Meal, Recipe } from "./types";

/*
 * Picking what pages show from the content. Lenient: if stored content is somehow inconsistent (it shouldn't be,
 * since every save is checked across sections), an unknown category reads as none instead of failing the page.
 */

/** What puts a recipe or a meal in the owner's categories. */
type Listed = Pick<Recipe | Meal, "category" | "alsoIn">;

/** A recipe's or meal's main category, or undefined if it has none (or names one that doesn't exist). */
export const mainCategory = (item: Pick<Listed, "category">, categories: Category[]) =>
    item.category ? categories.find((c) => c.slug === item.category) : undefined;

/**
 * The recipes or meals listed in a category: each that has it as its main or an extra category, once, in the order
 * given. One whose main category doesn't exist is listed nowhere, like one with none.
 */
export const listedIn = <T extends Listed>(slug: string, items: T[], categories: Category[]) =>
    items.filter((r) => mainCategory(r, categories) && (r.category === slug || r.alsoIn.includes(slug)));

/**
 * The categories with at least one of these recipes and meals listed in them (as main or extra), in the owner's order:
 * the chip row's categories, each of which has a page worth opening.
 */
export const listedCategories = (categories: Category[], items: Listed[]) =>
    categories.filter((c) => listedIn(c.slug, items, categories).length > 0);

/**
 * The groups on `/recipes`: each category with the recipes and meals whose main category it is, in the owner's order,
 * so each shows once. Categories that are nothing's main one are left out (their extras are on their own page). Left
 * out, there are no meals: today's picks are recipes only.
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

export const findMeal = (slug: string, meals: Meal[]) => meals.find((m) => m.slug === slug);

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
