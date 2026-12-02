import { gallery } from "@/content/select";
import { typeset } from "@/content/typeset";
import type { Category, Recipe, Scale } from "@/content/types";
import { RecipeCard } from "./RecipeCard";

type Props = { categories: Category[]; recipes: Recipe[]; scales: Scale[] };

/**
 * The Gallery (design.md Decision 12): per category in the owner's order, a quiet header with its name and blurb, then
 * the cards of the recipes whose main category it is, so every recipe shows once. Categories that are no recipe's main
 * one, and recipes with no category, are left out.
 */
export const Gallery = ({ categories, recipes, scales }: Props) => (
    <>
        {gallery(categories, recipes).map(({ category, recipes: listed }, i) => (
            <section key={category.slug} className="group" aria-labelledby={`group-${category.slug}`}>
                <header className="group-head">
                    <h2 id={`group-${category.slug}`}>{typeset(category.name)}</h2>
                    <p>{typeset(category.blurb)}</p>
                </header>
                <div className="grid">
                    {listed.map((r, j) => (
                        <RecipeCard
                            key={r.slug}
                            recipe={r}
                            categories={categories}
                            scales={scales}
                            priority={i === 0 && j < 4}
                        />
                    ))}
                </div>
            </section>
        ))}
    </>
);

/** One category's cards, for its own page, where its name is the page's heading. */
export const CategoryCards = ({ listed, categories, scales }: { listed: Recipe[] } & Omit<Props, "recipes">) => (
    <div className="grid is-filtered">
        {listed.map((r, i) => (
            <RecipeCard key={r.slug} recipe={r} categories={categories} scales={scales} heading="h2" priority={i < 4} />
        ))}
    </div>
);
