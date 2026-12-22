import Link from "next/link";
import { NBSP } from "@/content/format";
import {
    formatShoppingAmounts,
    type DishLine,
    type MealPlateDetails,
    type PlanStepShown,
    type PlateDish,
    type ShoppingItem,
} from "@/content/meals";
import { formatAmount } from "@/content/quantities";
import { levelNotes, scalesOf, shownLines } from "@/content/scales";
import { typeset } from "@/content/typeset";
import type { Chosen, Recipe, Scale } from "@/content/types";
import { writeVersion } from "@/content/version";
import { DetailsLine } from "./Facts";

type Props = {
    /** The meal's name, typeset: "In Steak night: …". */
    mealName: string;
    dishes: PlateDish[];
    /** Every recipe a slot can pick, by slug, for the alternatives' links. */
    recipes: ReadonlyMap<string, Recipe>;
    /** The meal's scales and their chosen levels. */
    scales: Scale[];
    chosen: Chosen;
    details: MealPlateDetails;
    steps: PlanStepShown[];
    shopping: ShoppingItem[];
    /** Before the page's scripts run (and without them): each slot's other options, as links to their dish pages. */
    alternatives: boolean;
};

/** A recipe's dish page at the plate's levels for the scales it uses, at its own servings. */
const recipeHref = (recipe: Recipe, scales: Scale[], chosen: Chosen) => {
    const own = scalesOf(recipe, scales);
    const serves = recipe.details.serves;
    return `/recipes/${recipe.slug}${writeVersion("", own, serves, { chosen, serves })}`;
};

/** An ingredient line of a dish: struck through when the meal skips it, marked when the meal adds it. */
const Line = ({ line, mealName }: { line: DishLine; mealName: string }) => {
    // The amount and its unit stay on one line: "400 g", not "400" then "g".
    const amount = [formatAmount(line, 1, 1), line.unit].filter(Boolean).join(NBSP);
    const text = (
        <>
            {typeset(line.item)}
            {line.note && <span className="n">, {typeset(line.note)}</span>}
        </>
    );
    if (line.skipped)
        return (
            <li data-s="skip">
                <span className="q">{amount && <del>{amount}</del>}</span>{" "}
                <span className="t">
                    <del>{text}</del>
                    <span className="sr-only"> (skipped in {mealName})</span>
                </span>
            </li>
        );
    if (line.added)
        return (
            <li data-s="add">
                <span className="q">{amount}</span>{" "}
                <span className="t">
                    <ins>{text}</ins>
                    <span className="sr-only"> (added for {mealName})</span>
                </span>
            </li>
        );
    return (
        <li>
            <span className="q">{amount}</span> <span className="t">{text}</span>
        </li>
    );
};

/**
 * Below a meal's hero (add-meals design.md Decision 5): the details the line above the title doesn't say, the game
 * plan for the plate, each dish in slot order with the meal's changes made, and one shopping list for the plate. All
 * in the flow, separated by space and hairlines, no panels.
 */
export const MealBody = ({
    mealName,
    dishes,
    recipes,
    scales,
    chosen,
    details,
    steps,
    shopping,
    alternatives,
}: Props) => (
    <div className="body meal-body">
        <DetailsLine details={details} />

        {steps.length > 0 && (
            <section aria-labelledby="plan-h">
                <h2 className="sec-h" id="plan-h">
                    Game plan
                </h2>
                <ol className="steps plan">
                    {steps.map((step) => (
                        <li key={`${step.number}-${step.text}`}>{typeset(step.text)}</li>
                    ))}
                </ol>
            </section>
        )}

        <section aria-labelledby="dishes-h">
            <h2 className="sec-h" id="dishes-h">
                The recipes
            </h2>
            {dishes.map(({ slot, option, recipe, lines }) => {
                const id = `dish-${slot.id}`;
                const notes = levelNotes(recipe, chosen);
                const others = slot.options
                    .filter((o) => o.recipe !== recipe.slug)
                    .flatMap((o) => {
                        const other = recipes.get(o.recipe);
                        return other ? [other] : [];
                    });
                return (
                    <article key={slot.id} className="dish" aria-labelledby={`${id}-h`}>
                        <div className="dish-h">
                            <p className="dish-slot">{typeset(slot.name)}</p>
                            <h3 id={`${id}-h`}>
                                <Link href={recipeHref(recipe, scales, chosen)}>{typeset(recipe.name)}</Link>
                            </h3>
                        </div>
                        {notes.length > 0 && (
                            <ul className="lvl-notes">
                                {notes.map((n) => {
                                    const scale = scales.find((s) => s.id === n.scale);
                                    const level = scale?.levels.find((l) => l.id === n.level);
                                    return (
                                        <li key={n.scale}>
                                            <b>{typeset(level?.name ?? n.level)}:</b> {typeset(n.text)}
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                        {option.note && (
                            <p className="in-meal">
                                <b>In {mealName}:</b> {typeset(option.note)}
                            </p>
                        )}
                        {alternatives && others.length > 0 && (
                            <p className="alts">
                                Or try{" "}
                                {others.map((other, i) => (
                                    <span key={other.slug}>
                                        {i > 0 && (i === others.length - 1 ? " or " : ", ")}
                                        <Link href={`/recipes/${other.slug}`}>{typeset(other.name)}</Link>
                                    </span>
                                ))}
                                .
                            </p>
                        )}
                        <div className="dish-cols">
                            <div>
                                <h4 className="h4">Ingredients</h4>
                                <ul className="ing">
                                    {lines.map((line) => (
                                        <Line
                                            key={`${line.added ? "+" : ""}${line.id}`}
                                            line={line}
                                            mealName={mealName}
                                        />
                                    ))}
                                </ul>
                            </div>
                            <div>
                                <h4 className="h4">Steps</h4>
                                <ol className="steps">
                                    {shownLines(recipe.steps, chosen).map((step, i) => (
                                        <li key={`${i}-${step.text}`}>{typeset(step.text)}</li>
                                    ))}
                                </ol>
                            </div>
                        </div>
                    </article>
                );
            })}
        </section>

        <section aria-labelledby="shop-h">
            <h2 className="sec-h" id="shop-h">
                Shopping list
            </h2>
            <ul className="shop">
                {shopping.map((entry) => {
                    const amounts = formatShoppingAmounts(entry);
                    return (
                        <li key={entry.item}>
                            <span className="shop-n">{typeset(entry.item)}</span>
                            {amounts && <span className="shop-q">{amounts}</span>}
                        </li>
                    );
                })}
            </ul>
        </section>
    </div>
);
