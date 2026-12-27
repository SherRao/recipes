import { gallery, listedIn } from "@/content/select";
import { typeset } from "@/content/typeset";
import type { Category, Meal, Recipe, Scale } from "@/content/types";
import { DishCard, mealCard, recipeCard } from "./DishCard";

type Props = { categories: Category[]; recipes: Recipe[]; meals: Meal[]; scales: Scale[] };

/**
 * The Gallery (design.md Decision 12): per category in the owner's order, a quiet header with its name and blurb, then
 * the cards of the meals and then the recipes whose main category it is, so each shows once. Categories that are
 * nothing's main one, and dishes with no category, are left out.
 */
export const Gallery = ({ categories, recipes, meals, scales }: Props) => (
    <>
        {gallery(categories, recipes, meals).map(({ category, ...listed }, i) => (
            <section key={category.slug} className="group" aria-labelledby={`group-${category.slug}`}>
                <header className="group-head">
                    <h2 id={`group-${category.slug}`}>{typeset(category.name)}</h2>
                    <p>{typeset(category.blurb)}</p>
                </header>
                <div className="grid">
                    {[
                        // Every recipe, not just this group's: a meal's dishes can be listed anywhere, or nowhere.
                        ...listed.meals.map((m) => mealCard(m, recipes, scales)),
                        ...listed.recipes.map((r) => recipeCard(r, scales)),
                    ].map((dish, j) => (
                        <DishCard key={dish.href} dish={dish} categories={categories} eager={i === 0 && j < 4} />
                    ))}
                </div>
            </section>
        ))}
    </>
);

/** One category's cards, main and extra, for its own page, where its name is the page's heading. */
export const CategoryCards = ({ slug, categories, recipes, meals, scales }: { slug: string } & Props) => (
    <div className="grid is-filtered">
        {[
            ...listedIn(slug, meals, categories).map((m) => mealCard(m, recipes, scales)),
            ...listedIn(slug, recipes, categories).map((r) => recipeCard(r, scales)),
        ].map((dish, i) => (
            <DishCard key={dish.href} dish={dish} categories={categories} heading="h2" eager={i < 4} />
        ))}
    </div>
);
