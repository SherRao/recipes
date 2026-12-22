"use client";

import type { ReactNode } from "react";
import type { MealTitlePart } from "@/content/meals";
import type { TitlePart } from "@/content/title";

export type WordKey = string;

/** A word of a title: a level word, the servings number, or a meal's dish word. */
export type WordPart = Exclude<TitlePart | MealTitlePart, { kind: "text" }>;

/** A word's key, which is also its menu's: its scale's id, "serves", or "slot-" and its slot's id. */
export const wordKey = (part: WordPart): WordKey =>
    part.kind === "level" ? part.scale : part.kind === "dish" ? `slot-${part.slot}` : "serves";

/**
 * The title sentence. With `word`, each word (a level, the servings number, a meal's dish) is rendered by it (a menu
 * button); without, the sentence is plain text, as it is before the page's scripts run. Punctuation right after a word
 * is kept on its line, so a comma never starts one. Words are keyed by what they are, not where they sit, so a word
 * keeps its element (and its focus) when a dish word before it comes or goes.
 */
export const TitleSentence = <P extends TitlePart | MealTitlePart>({
    parts,
    word,
}: {
    parts: P[];
    word?: (part: Exclude<P, { kind: "text" }>) => ReactNode;
}) => {
    const out: ReactNode[] = [];
    for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        if (part.kind === "text") {
            out.push(part.text);
            continue;
        }
        const w = part as Exclude<P, { kind: "text" }>;
        const key = wordKey(w);
        const rendered = word ? word(w) : w.text;
        const next = parts[i + 1];
        if (next?.kind === "text" && /^[,.]/.test(next.text)) {
            out.push(
                <span className="nb" key={key}>
                    {rendered}
                    {next.text}
                </span>,
            );
            i++;
        } else {
            out.push(<span key={key}>{rendered}</span>);
        }
    }
    return <>{out}</>;
};
