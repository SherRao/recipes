"use client";

import { Fragment, type ReactNode } from "react";
import type { SentencePart } from "@/content/meals";
import type { TitlePart } from "@/content/title";

/** A piece of a dish page's sentence: a title's, or a dish word of a meal's. */
export type Part = TitlePart | SentencePart;

/** A piece that can be a control: a level, the servings or a dish. */
export type Word = Exclude<Part, { kind: "text" }>;

/** The menu a slot's words and spot open. Prefixed: a scale can have the same id as a slot. */
export const slotKey = (slot: string) => `slot:${slot}`;

/** The menu a word opens: its scale's id, its slot's key, or "serves". */
export const wordKey = (part: Word) =>
    part.kind === "level" ? part.scale : part.kind === "dish" ? slotKey(part.slot) : "serves";

/**
 * A sentence whose words can be controls. With `word`, each level, dish and servings number is rendered by it (a menu
 * button); without, the sentence is plain text, as it is before the page's scripts run. Punctuation right after a word
 * is kept on its line, so a comma never starts one. Words are keyed by what they open, so one keeps its focus when the
 * sentence around it changes.
 */
export const TitleSentence = <P extends Part>({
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
            out.push(<Fragment key={`text-${i}`}>{part.text}</Fragment>);
            continue;
        }
        const next = parts[i + 1];
        const glued = next?.kind === "text" && /^[,.]/.test(next.text) ? next.text : null;
        // Only the mark sticks to the word: ", " may still break after it.
        const mark = glued?.charAt(0);
        out.push(
            <span className={mark && "nb"} key={wordKey(part)}>
                {word ? word(part as Exclude<P, { kind: "text" }>) : part.text}
                {mark}
            </span>,
        );
        if (glued !== null) {
            if (glued.length > 1) out.push(<Fragment key={`after-${i}`}>{glued.slice(1)}</Fragment>);
            i++;
        }
    }
    return <>{out}</>;
};
