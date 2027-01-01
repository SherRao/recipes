import type { Chosen, Scale } from "./types";
import { common } from "./en/common";
import { dish } from "./en/dish";

/*
 * The dish page's title: one sentence naming the version on screen, whose level words and servings number are its
 * controls (design.md Decision 10). "Mapo tofu, fat-ass and unhinged, for 4."
 */

/** A piece of the title: plain text, or a word that opens a menu (a scale's level, or the servings). */
export type TitlePart =
    | { kind: "text"; text: string }
    | { kind: "level"; text: string; scale: string; level: string }
    | { kind: "serves"; text: string };

/**
 * The title as parts: the name, each scale's chosen level name in lowercase (in the recipe's scale order, joined
 * "a and b" or "a, b and c"), then "for N." A recipe with no scales reads "Plain steamed rice, for 2." Default levels
 * are named too, so every level can be tapped.
 */
export const titleParts = (name: string, scales: Scale[], chosen: Chosen, serves: number): TitlePart[] => {
    const parts: TitlePart[] = [{ kind: "text", text: `${name},` }];
    scales.forEach((scale, i) => {
        const level = scale.levels.find((l) => l.id === chosen[scale.id]) ?? scale.levels[0];
        if (i > 0) parts.push({ kind: "text", text: i === scales.length - 1 ? ` ${common.and} ` : ", " });
        else parts.push({ kind: "text", text: " " });
        parts.push({ kind: "level", text: level.name.toLowerCase(), scale: scale.id, level: level.id });
        if (i === scales.length - 1) parts.push({ kind: "text", text: "," });
    });
    parts.push(
        { kind: "text", text: ` ${dish.titleFor} ` },
        { kind: "serves", text: String(serves) },
        { kind: "text", text: "." },
    );
    return parts;
};

/** The title as one plain sentence. */
export const titleText = (parts: TitlePart[]) => parts.map((p) => p.text).join("");
