import Link from "next/link";
import { PhotoCrop } from "@/components/dish/PhotoCrop";
import { listOf } from "@/content/consistency";
import { costLabel, formatCost, formatMinutes } from "@/content/format";
import { defaultPlate, dishesOf, mealDetails, mealScales, plateRecipes, usableMeal } from "@/content/meals";
import { defaultLevels, resolveDetails, scalesOf } from "@/content/scales";
import { mainCategory } from "@/content/select";
import { typeset } from "@/content/typeset";
import type { Category, Details, Meal, Photo, Recipe, Scale } from "@/content/types";
import { gallery } from "@/content/en/gallery";

/** The image widths a card shows at: four columns up to 1360px, two below 1024px. */
const CARD_SIZES = "(max-width: 1023px) 50vw, 330px";

/** What a card shows: a recipe, or a meal with the dishes on its default plate. */
export type CardDish = {
    href: string;
    name: string;
    photo: Photo;
    category: string;
    /** At its default levels. */
    details: Partial<Details>;
} & ({ kind: "recipe" } | { kind: "meal"; plate: string });

export const recipeCard = (recipe: Recipe, scales: Scale[]): CardDish => ({
    kind: "recipe",
    href: `/recipes/${recipe.slug}`,
    name: recipe.name,
    photo: recipe.photo,
    category: recipe.category,
    details: resolveDetails(recipe, defaultLevels(scalesOf(recipe, scales))),
});

export const mealCard = (stored: Meal, recipes: Recipe[], scales: Scale[]): CardDish => {
    const meal = usableMeal(stored, recipes);
    const dishes = dishesOf(meal, recipes);
    const plate = defaultPlate(meal);
    return {
        kind: "meal",
        href: `/meals/${meal.slug}`,
        name: meal.name,
        photo: meal.photo,
        category: meal.category,
        details: mealDetails(meal, plate, defaultLevels(mealScales(meal, dishes, scales)), dishes),
        plate: listOf(plateRecipes(meal, plate, dishes).map((r) => r.name.toLowerCase())),
    };
};

/**
 * A recipe's or meal's card: its photo cropped around its focal point, its name (the link to its dish page), its main
 * category, and its time and cost at its default levels when they aren't blank. A meal's is marked as one and names
 * its dishes.
 */
export const DishCard = ({
    dish,
    categories,
    heading: Heading = "h3",
    eager = false,
}: {
    dish: CardDish;
    categories: Category[];
    /** h3 under its category's h2 on `/recipes`; h2 on a category's own page, under its h1. */
    heading?: "h2" | "h3";
    /** In the first row: loaded straight away. */
    eager?: boolean;
}) => {
    const { details } = dish;
    const category = mainCategory(dish, categories);
    return (
        <article className="item card">
            <div className="clip">
                <PhotoCrop photo={dish.photo} sizes={CARD_SIZES} load={eager ? "eager" : "lazy"} />
            </div>
            <Heading className="card-name">
                <Link href={dish.href} prefetch>
                    {typeset(dish.name)}
                </Link>
            </Heading>
            {dish.kind === "meal" && <p className="card-plate">{typeset(dish.plate)}</p>}
            <p className="meta">
                {dish.kind === "meal" && <span className="card-kind">{gallery.card.mealKind}</span>}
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
