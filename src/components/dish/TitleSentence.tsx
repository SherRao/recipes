"use client";

import type { ReactNode } from "react";
import type { TitlePart } from "@/content/title";

export type WordKey = string;

/** A word's key: its scale's id, or "serves". */
export const wordKey = (part: Exclude<TitlePart, { kind: "text" }>): WordKey =>
    part.kind === "level" ? part.scale : "serves";

/**
 * The title sentence. With `word`, each level word and the servings number is rendered by it (a menu button); without,
 * the sentence is plain text, as it is before the page's scripts run. Punctuation right after a word is kept on its
 * line, so a comma never starts one.
 */
export const TitleSentence = ({
    parts,
    word,
}: {
    parts: TitlePart[];
    word?: (part: Exclude<TitlePart, { kind: "text" }>) => ReactNode;
}) => {
    const out: ReactNode[] = [];
    for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        if (part.kind === "text") {
            out.push(part.text);
            continue;
        }
        const rendered = word ? word(part) : part.text;
        const next = parts[i + 1];
        if (next?.kind === "text" && /^[,.]/.test(next.text)) {
            out.push(
                <span className="nb" key={i}>
                    {rendered}
                    {next.text}
                </span>,
            );
            i++;
        } else {
            out.push(<span key={i}>{rendered}</span>);
        }
    }
    return <>{out}</>;
};
