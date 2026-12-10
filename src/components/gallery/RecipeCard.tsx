import Link from "next/link";
import { PhotoCrop } from "@/components/dish/PhotoCrop";
import { listOf } from "@/content/consistency";
import { costLabel, formatCost, formatMinutes } from "@/content/format";
import { defaultPlate, dishesOf, mealDetails, mealScales, plateRecipes, usableMeal } from "@/content/meals";
import { defaultLevels, resolveDetails, scalesOf } from "@/content/scales";
import { mainCategory } from "@/content/select";
import { typeset } from "@/content/typeset";
import type { Category, Chosen, Details, Meal, Recipe, Scale } from "@/content/types";

/** The image widths a card shows at: four columns up to 1360px, two below 1024px. */
const CARD_SIZES = "(max-width: 1023px) 50vw, 330px";

type Shared = {
    categories: Category[];
    scales: Scale[];
    /** h3 under its category's h2 on the home page; h2 on a category's own page, under its h1. */
    heading?: "h2" | "h3";
    /** In the first row: loaded straight away. */
    eager?: boolean;
};

type Props = Shared &
    (
        | {
              kind?: "recipe";
              recipe: Recipe;
              /** The version a search matched: its levels, its label when it isn't the default, and its address. */
              version?: { levels: Chosen; label: string | undefined; href: string };
          }
        | {
              /** A meal's card (add-meals Decision 8): every recipe, so it can name its default plate. */
              kind: "meal";
              meal: Meal;
              recipes: Recipe[];
          }
    );

/** What a card shows, whichever kind it is. */
type Shown = {
    photo: Recipe["photo"];
    name: string;
    href: string;
    category: Category | undefined;
    details: Partial<Details>;
    label?: string;
    /** A meal's default dishes: "pan-seared steak, restaurant mash, seared mixed veg and dijon-worcestershire pan sauce". */
    dishes?: string;
};

const shown = (props: Props): Shown => {
    if (props.kind === "meal") {
        const meal = usableMeal(props.meal, props.recipes);
        const dishes = dishesOf(meal, props.recipes);
        const plate = defaultPlate(meal);
        return {
            photo: meal.photo,
            name: meal.name,
            href: `/meals/${meal.slug}`,
            category: mainCategory(meal, props.categories),
            details: mealDetails(meal, plate, defaultLevels(mealScales(meal, dishes, props.scales)), dishes),
            dishes: listOf(plateRecipes(meal, plate, dishes).map((r) => r.name.toLowerCase())),
        };
    }
    const { recipe, version } = props;
    return {
        photo: recipe.photo,
        name: recipe.name,
        href: version?.href ?? `/recipes/${recipe.slug}`,
        category: mainCategory(recipe, props.categories),
        details: resolveDetails(recipe, version?.levels ?? defaultLevels(scalesOf(recipe, props.scales))),
        label: version?.label,
    };
};

/**
 * A recipe's or meal's card: its photo cropped around its focal point, its name (the link to its dish page), its main
 * category, and its time and cost at its default levels when they aren't blank. A meal's card is marked "meal" and
 * names the dishes on its default plate, with that plate's worked-out details. A search result shows the version that
 * matched instead: its details at those levels, a label like "fat-ass version", and a link to that version.
 */
export const RecipeCard = (props: Props) => {
    const { heading: Heading = "h3", eager = false } = props;
    const { photo, name, href, category, details, label, dishes } = shown(props);
    const meal = props.kind === "meal";
    return (
        <article className="item card" data-kind={meal ? "meal" : undefined}>
            <div className="clip">
                <PhotoCrop photo={photo} sizes={CARD_SIZES} load={eager ? "eager" : "lazy"} />
            </div>
            <Heading className="card-name">
                <Link href={href} prefetch>
                    {typeset(name)}
                </Link>
            </Heading>
            {dishes && <p className="card-dishes">{typeset(dishes)}</p>}
            <p className="meta">
                {meal && <span className="kind">meal</span>}
                {label && <span>{label}</span>}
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
