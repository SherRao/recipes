import Link from "next/link";
import { costLabel, formatCost, formatHours, formatMinutes } from "@/content/format";
import { levelNotes } from "@/content/scales";
import { paragraphs } from "@/content/select";
import { typeset } from "@/content/typeset";
import type { Category, Chosen, Details, Recipe, Scale } from "@/content/types";
import { dish } from "@/content/en/dish";
import { fill } from "@/content/template";

/* The parts of a dish page that a recipe's and a meal's both show. */

/** The muted line above the title: the main category's link, the time and the cost. Nothing when all are blank. */
export const Kicker = ({
    category,
    details,
}: {
    category: Pick<Category, "slug" | "short"> | null;
    details: Partial<Details>;
}) => {
    if (!category && details.totalMinutes === undefined && details.cost === undefined) return null;
    return (
        <p className="kick">
            {category && (
                <Link className="cat" href={`/categories/${category.slug}`}>
                    {typeset(category.short)}
                </Link>
            )}
            {details.totalMinutes !== undefined && <span>{formatMinutes(details.totalMinutes)}</span>}
            {details.cost !== undefined && (
                <span>
                    <span aria-hidden="true">{formatCost(details.cost)}</span>
                    <span className="sr-only">{costLabel(details.cost)}</span>
                </span>
            )}
        </p>
    );
};

/**
 * The details the line above the title doesn't already say (it has time and cost), as one quiet line, or nothing when
 * they're all blank.
 */
export const DetailsLine = ({ details }: { details: Partial<Details> }) => {
    const items = [
        details.handsOnMinutes !== undefined &&
            fill(dish.details.handsOn, { time: formatMinutes(details.handsOnMinutes) }),
        details.travelsWell && dish.details.travelsWell,
        details.holdsHours !== undefined && fill(dish.details.holds, { time: formatHours(details.holdsHours) }),
    ].filter(Boolean);
    if (!items.length) return null;
    return (
        <p className="details">
            {items.map((item, i) => (
                <span key={i}>{item}</span>
            ))}
        </p>
    );
};

export const StoryText = ({ story }: { story: string }) => paragraphs(story).map((p) => <p key={p}>{typeset(p)}</p>);

/** A recipe's notes for the chosen levels: "Fat-ass: no regrets." */
export const LevelNotes = ({ recipe, scales, chosen }: { recipe: Recipe; scales: Scale[]; chosen: Chosen }) => {
    const notes = levelNotes(recipe, chosen).flatMap((n) => {
        const level = scales.find((s) => s.id === n.scale)?.levels.find((l) => l.id === n.level);
        return level ? [{ ...n, name: level.name }] : [];
    });
    if (!notes.length) return null;
    return (
        <ul className="lvl-notes">
            {notes.map((n) => (
                <li key={n.scale}>
                    <b>{typeset(n.name)}:</b> {typeset(n.text)}
                </li>
            ))}
        </ul>
    );
};

/** An ingredient line as shown. `change` is what a meal does to it, and the words a screen reader hears for that. */
export type ShownLine = {
    key: string;
    amount: string;
    item: string;
    note?: string;
    change?: { kind: "skipped" | "added"; says: string };
};

export const Ingredients = ({ lines }: { lines: ShownLine[] }) => (
    <ul className="ing">
        {lines.map(({ key, amount, item, note, change }) => {
            const text = (
                <>
                    {typeset(item)}
                    {note && <span className="n">, {typeset(note)}</span>}
                </>
            );
            return (
                <li key={key} data-change={change?.kind}>
                    <span className="q">{amount}</span>{" "}
                    <span className="t">
                        {change?.kind === "skipped" ? <del>{text}</del> : change ? <ins>{text}</ins> : text}
                        {change && <span className="sr-only">, {change.says}</span>}
                    </span>
                </li>
            );
        })}
    </ul>
);

export const Steps = ({ steps }: { steps: { text: string }[] }) => (
    <ol className="steps">
        {steps.map((step, i) => (
            <li key={`${i}-${step.text}`}>{typeset(step.text)}</li>
        ))}
    </ol>
);
