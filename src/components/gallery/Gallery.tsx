import { gallery } from "@/content/select";
import { typeset } from "@/content/typeset";
import type { Category, Meal, Recipe, Scale } from "@/content/types";
import { RecipeCard } from "./RecipeCard";

type Props = { categories: Category[]; recipes: Recipe[]; meals: Meal[]; scales: Scale[] };

/**
 * The Gallery (design.md Decision 12): per category in the owner's order, a quiet header with its name and blurb, then
 * the cards of the meals and recipes whose main category it is, meals first (add-meals Decision 8), so each shows once.
 * Categories that are nothing's main one, and meals or recipes with no category, are left out.
 */
export const Gallery = ({ categories, recipes, meals, scales }: Props) => (
    <>
        {gallery(categories, recipes, meals).map(({ category, meals: mealsHere, recipes: listed }, i) => (
            <section key={category.slug} className="group" aria-labelledby={`group-${category.slug}`}>
                <header className="group-head">
                    <h2 id={`group-${category.slug}`}>{typeset(category.name)}</h2>
                    <p>{typeset(category.blurb)}</p>
                </header>
                <div className="grid">
                    {mealsHere.map((m, j) => (
                        <RecipeCard
                            key={`meal-${m.slug}`}
                            kind="meal"
                            meal={m}
                            recipes={recipes}
                            categories={categories}
                            scales={scales}
                            eager={i === 0 && j < 4}
                        />
                    ))}
                    {listed.map((r, j) => (
                        <RecipeCard
                            key={r.slug}
                            recipe={r}
                            categories={categories}
                            scales={scales}
                            eager={i === 0 && mealsHere.length + j < 4}
                        />
                    ))}
                </div>
            </section>
        ))}
    </>
);

/** One category's cards, for its own page, where its name is the page's heading: its meals, then its recipes. */
export const CategoryCards = ({
    listed,
    meals,
    recipes,
    categories,
    scales,
}: {
    listed: Recipe[];
    meals: Meal[];
    recipes: Recipe[];
    categories: Category[];
    scales: Scale[];
}) => (
    <div className="grid is-filtered">
        {meals.map((m, i) => (
            <RecipeCard
                key={`meal-${m.slug}`}
                kind="meal"
                meal={m}
                recipes={recipes}
                categories={categories}
                scales={scales}
                heading="h2"
                eager={i < 4}
            />
        ))}
        {listed.map((r, i) => (
            <RecipeCard
                key={r.slug}
                recipe={r}
                categories={categories}
                scales={scales}
                heading="h2"
                eager={meals.length + i < 4}
            />
        ))}
    </div>
);
