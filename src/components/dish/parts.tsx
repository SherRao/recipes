import Link from "next/link";
import { levelNotes } from "@/content/scales";
import { paragraphs } from "@/content/select";
import { typeset } from "@/content/typeset";
import type { Category, Chosen, Recipe, Scale } from "@/content/types";
import { Detail, EstimateNote, type ShownDetails } from "./Detail";

/* The parts of a dish page that a recipe's and a meal's both show. */

/** The muted line above the title: the main category's link, the time and the cost. Nothing when all are blank. */
export const Kicker = ({
    category,
    shown,
}: {
    category: Pick<Category, "slug" | "short"> | null;
    shown: ShownDetails;
}) => {
    if (!category && shown.details.totalMinutes === undefined && shown.details.cost === undefined) return null;
    return (
        <p className="kick">
            {category && (
                <Link className="cat" href={`/categories/${category.slug}`}>
                    {typeset(category.short)}
                </Link>
            )}
            <Detail field="totalMinutes" of={shown} />
            <Detail field="cost" of={shown} />
        </p>
    );
};

/** The details the line above the title leaves out (it has time and cost). */
const QUIET_FIELDS = ["handsOnMinutes", "travelsWell", "holdsHours"] as const;

/**
 * The details the line above the title doesn't already say, as one quiet line, or nothing when they're all blank. Then
 * what "~" means, if any detail on the page is an estimate.
 */
export const DetailsLine = ({ shown }: { shown: ShownDetails }) => {
    const { details, estimated } = shown;
    const any = details.handsOnMinutes !== undefined || details.travelsWell || details.holdsHours !== undefined;
    // An estimate that a dish doesn't travel isn't said, so there's nothing to explain.
    const marked = estimated.some((f) => f !== "travelsWell" || details.travelsWell);
    if (!any && !marked) return null;
    return (
        <div className="details">
            {any && (
                <p>
                    {QUIET_FIELDS.map((field) => (
                        <Detail key={field} field={field} of={shown} />
                    ))}
                </p>
            )}
            {marked && <EstimateNote />}
        </div>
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
