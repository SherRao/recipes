import { EstimateNote } from "@/components/dish/Detail";
import { gallery, listedIn } from "@/content/select";
import { typeset } from "@/content/typeset";
import type { Category, Meal, Recipe, Scale } from "@/content/types";
import type { Estimates } from "@/estimates/effective";
import { DishCard, mealCard, recipeCard, type CardDish } from "./DishCard";

type Props = { categories: Category[]; recipes: Recipe[]; meals: Meal[]; scales: Scale[]; estimates: Estimates };

/** Whether a card shows an estimate (it has time and cost), so its page explains the mark. */
const marked = (dish: CardDish) => dish.shown.estimated.some((f) => f === "totalMinutes" || f === "cost");

/**
 * The Gallery (design.md Decision 12): per category in the owner's order, a quiet header with its name and blurb, then
 * the cards of the meals and then the recipes whose main category it is, so each shows once. Categories that are
 * nothing's main one, and dishes with no category, are left out.
 */
export const Gallery = ({ categories, recipes, meals, scales, estimates }: Props) => {
    const groups = gallery(categories, recipes, meals).map(({ category, ...listed }) => ({
        category,
        dishes: [
            // Every recipe, not just this group's: a meal's dishes can be listed anywhere, or nowhere.
            ...listed.meals.map((m) => mealCard(m, recipes, scales, estimates)),
            ...listed.recipes.map((r) => recipeCard(r, scales, estimates)),
        ],
    }));
    return (
        <>
            {groups.map(({ category, dishes }, i) => (
                <section key={category.slug} className="group" aria-labelledby={`group-${category.slug}`}>
                    <header className="group-head">
                        <h2 id={`group-${category.slug}`}>{typeset(category.name)}</h2>
                        <p>{typeset(category.blurb)}</p>
                    </header>
                    <div className="grid">
                        {dishes.map((dish, j) => (
                            <DishCard key={dish.href} dish={dish} categories={categories} eager={i === 0 && j < 4} />
                        ))}
                    </div>
                </section>
            ))}
            {groups.some((g) => g.dishes.some(marked)) && <EstimateNote />}
        </>
    );
};

/** One category's cards, main and extra, for its own page, where its name is the page's heading. */
export const CategoryCards = ({ slug, categories, recipes, meals, scales, estimates }: { slug: string } & Props) => {
    const dishes = [
        ...listedIn(slug, meals, categories).map((m) => mealCard(m, recipes, scales, estimates)),
        ...listedIn(slug, recipes, categories).map((r) => recipeCard(r, scales, estimates)),
    ];
    return (
        <>
            <div className="grid is-filtered">
                {dishes.map((dish, i) => (
                    <DishCard key={dish.href} dish={dish} categories={categories} heading="h2" eager={i < 4} />
                ))}
            </div>
            {dishes.some(marked) && <EstimateNote />}
        </>
    );
};
