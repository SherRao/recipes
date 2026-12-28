import { costLabel, formatCost, formatHours, formatMinutes, speakMinutes } from "@/content/format";
import type { Details } from "@/content/types";
import type { DetailField, Effective } from "./effective";

/** What "~" means, wherever one shows. */
export const ESTIMATE_NOTE = "~ is our best guess from the recipe, not measured.";

/** A detail as shown, and as it's read out when that's different. */
export type DetailText = { text: string; spoken?: string };

/** A detail in words: shown, read out when it's shown as signs, and read out as an estimate. */
type Words = DetailText & { guess: string };

const WORDS: { [K in DetailField]: (value: NonNullable<Details[K]>) => Words | null } = {
    totalMinutes: (m) => ({ text: formatMinutes(m), guess: `about ${speakMinutes(m)}` }),
    handsOnMinutes: (m) => ({ text: `${formatMinutes(m)} hands-on`, guess: `about ${speakMinutes(m)} hands-on` }),
    cost: (c) => ({ text: formatCost(c), spoken: costLabel(c), guess: `about ${costLabel(c)}` }),
    travelsWell: (travels) => (travels ? { text: "travels well", guess: "probably travels well" } : null),
    holdsHours: (h) => ({ text: `holds ${formatHours(h)}`, guess: `holds about ${formatHours(h)}` }),
};

/** An estimate, marked: "~25 min", read out as "about 25 minutes, estimated". */
export const estimateText = (text: string, guess: string): DetailText => ({
    text: `~${text}`,
    spoken: `${guess}, estimated`,
});

/** One detail in words, or null when it's blank (or a dish doesn't travel, which isn't said). */
export const detailText = (
    field: DetailField,
    { details, estimated }: Effective<Partial<Details>>,
): DetailText | null => {
    const value = details[field];
    if (value === undefined) return null;
    const words = (WORDS[field] as (v: typeof value) => Words | null)(value);
    if (!words) return null;
    const { guess, ...plain } = words;
    return estimated.includes(field) ? estimateText(plain.text, guess) : plain;
};
