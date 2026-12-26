import Link from "next/link";
import { PhotoCrop } from "@/components/dish/PhotoCrop";
import { costLabel, formatCost, formatMinutes } from "@/content/format";
import { defaultLevels, resolveDetails, scalesOf } from "@/content/scales";
import { mainCategory } from "@/content/select";
import { typeset } from "@/content/typeset";
import type { Category, Recipe, Scale } from "@/content/types";

/** The image widths a card shows at: four columns up to 1360px, two below 1024px. */
const CARD_SIZES = "(max-width: 1023px) 50vw, 330px";

/**
 * A recipe's card: its photo cropped around its focal point, its name (the link to its dish page), its main category,
 * and its time and cost at its default levels when they aren't blank.
 */
export const RecipeCard = ({
    recipe,
    categories,
    scales,
    heading: Heading = "h3",
    eager = false,
}: {
    recipe: Recipe;
    categories: Category[];
    scales: Scale[];
    /** h3 under its category's h2 on the home page; h2 on a category's own page, under its h1. */
    heading?: "h2" | "h3";
    /** In the first row: loaded straight away. */
    eager?: boolean;
}) => {
    const details = resolveDetails(recipe, defaultLevels(scalesOf(recipe, scales)));
    const category = mainCategory(recipe, categories);
    return (
        <article className="item card">
            <div className="clip">
                <PhotoCrop photo={recipe.photo} sizes={CARD_SIZES} load={eager ? "eager" : "lazy"} />
            </div>
            <Heading className="card-name">
                <Link href={`/recipes/${recipe.slug}`} prefetch>
                    {typeset(recipe.name)}
                </Link>
            </Heading>
            <p className="meta">
                {category && <span>{typeset(category.short)}</span>}
                {details.totalMinutes !== undefined && <span>{formatMinutes(details.totalMinutes)}</span>}
                {details.cost !== undefined && (
                    <span>
                        <span aria-hidden="true">{formatCost(details.cost)}</span>
                        <span className="sr-only">{costLabel(details.cost)}</span>
                    </span>
                )}
            </p>
        </article>
    );
};
