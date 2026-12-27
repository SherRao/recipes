import { mealDetails, plateRecipes, type Dishes, type MealPlateDetails, type Plate } from "@/content/meals";
import { resolveDetails } from "@/content/scales";
import type { Chosen, Details, Meal, Recipe } from "@/content/types";

/*
 * The owner's details with the blanks filled from estimates (add-prompt-search design.md Decision 10). Pure, so the
 * dish pages work it out in the browser as levels change. Only current estimates are passed in (`getEstimates`).
 */

/** The details that can be estimated: every one but serves, which the owner always sets. */
export const DETAIL_FIELDS = ["totalMinutes", "handsOnMinutes", "cost", "travelsWell", "holdsHours"] as const;
export type DetailField = (typeof DETAIL_FIELDS)[number];

/** One recipe's estimated details. A blank one couldn't be told from the recipe. */
export type Estimate = Partial<Pick<Details, DetailField>>;

/** Current estimates by recipe slug. */
export type Estimates = Record<string, Estimate>;

/** Details as shown, and which of them are estimates. */
export type Effective<D = Details> = { details: D; estimated: DetailField[] };

/**
 * A recipe's details at the chosen levels: the owner's, level overrides included, then each blank one from the
 * estimate. The estimate was made for the default levels, so a value that contradicts the owner's at these levels is
 * left out: hands-on time above the total, or hours held by a dish that doesn't travel.
 */
export const effectiveDetails = (
    recipe: Pick<Recipe, "details" | "scales" | "overrides">,
    chosen: Chosen,
    estimate: Estimate = {},
): Effective => {
    const owner = resolveDetails(recipe, chosen);
    const guess: Estimate = Object.fromEntries(
        DETAIL_FIELDS.filter((f) => owner[f] === undefined && estimate[f] !== undefined).map((f) => [f, estimate[f]]),
    );
    if (guess.travelsWell === false && owner.holdsHours !== undefined) delete guess.travelsWell;
    if ((owner.travelsWell ?? guess.travelsWell) === false) delete guess.holdsHours;
    const total = owner.totalMinutes ?? guess.totalMinutes;
    const handsOn = owner.handsOnMinutes ?? guess.handsOnMinutes;
    if (total !== undefined && handsOn !== undefined && handsOn > total) {
        if (owner.handsOnMinutes === undefined) delete guess.handsOnMinutes;
        else delete guess.totalMinutes;
    }
    return { details: { ...owner, ...guess }, estimated: DETAIL_FIELDS.filter((f) => f in guess) };
};

/**
 * A meal's details worked out from its dishes' effective ones. One is an estimate if any dish's value it was worked
 * out from is. The owner's own values for the meal never are.
 */
export const effectiveMealDetails = (
    meal: Meal,
    plate: Plate,
    chosen: Chosen,
    dishes: Dishes,
    estimates: Estimates,
): Effective<MealPlateDetails> => {
    const each = new Map(
        plateRecipes(meal, plate, dishes).map((r) => [r.slug, effectiveDetails(r, chosen, estimates[r.slug])]),
    );
    const details = mealDetails(meal, plate, chosen, dishes, (r) => each.get(r.slug)!.details);
    const owner: Partial<Details> = meal.details;
    return {
        details,
        estimated: DETAIL_FIELDS.filter(
            (f) =>
                details[f] !== undefined &&
                owner[f] === undefined &&
                [...each.values()].some((e) => e.estimated.includes(f)),
        ),
    };
};
