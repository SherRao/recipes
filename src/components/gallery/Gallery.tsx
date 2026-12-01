import { gallery } from "@/content/select";
import type { Category, Recipe, Scale } from "@/content/types";
import { RecipeCard } from "./RecipeCard";

type Props = { categories: Category[]; recipes: Recipe[]; scales: Scale[] };

/** A category's tile: its name as a heading and its blurb. */
const CategoryTile = ({ category }: { category: Category }) => (
    <section className="item tile" aria-labelledby={`tile-${category.slug}`}>
        <p className="tile-short" aria-hidden="true">
            {category.short}
        </p>
        <h2 id={`tile-${category.slug}`}>{category.name}</h2>
        <p className="tile-blurb">{category.blurb}</p>
    </section>
);

/**
 * The Gallery grid (design.md Decision 12): per category in the owner's order, its tile and then its recipes' cards,
 * the tile alternating sides. Categories with no recipes, and recipes with no category, are left out.
 */
export const Gallery = ({ categories, recipes, scales }: Props) => (
    <div className="grid">
        {gallery(categories, recipes).flatMap(({ category, recipes: listed }, i) => {
            const tile = <CategoryTile key={`tile-${category.slug}`} category={category} />;
            const cards = listed.map((r, j) => (
                <RecipeCard
                    key={`${category.slug}-${r.slug}`}
                    recipe={r}
                    categories={categories}
                    scales={scales}
                    priority={i === 0 && j < 3}
                />
            ));
            return i % 2 ? [...cards, tile] : [tile, ...cards];
        })}
    </div>
);

/** One category's cards, for its own page, where its name is the page's heading. */
export const CategoryCards = ({ listed, categories, scales }: { listed: Recipe[] } & Omit<Props, "recipes">) => (
    <div className="grid is-filtered">
        {listed.map((r, i) => (
            <RecipeCard key={r.slug} recipe={r} categories={categories} scales={scales} heading="h2" priority={i < 4} />
        ))}
    </div>
);
