/** A non-breaking space, so a number and its unit never split across lines. */
export const NBSP = "\u00a0";

/** Minutes as a recipe would say them: "30 min", "1 hr", "1 hr 15 min", each number kept with its unit. */
export const formatMinutes = (minutes: number) => {
    if (minutes < 60) return `${minutes}${NBSP}min`;
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest ? `${hours}${NBSP}hr ${rest}${NBSP}min` : `${hours}${NBSP}hr`;
};

const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;

/** Minutes in whole words, for screen readers: "25 minutes", "1 hour 15 minutes". */
export const speakMinutes = (minutes: number) => {
    const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
    return [hours && count(hours, "hour"), (rest || !hours) && count(rest, "minute")].filter(Boolean).join(" ");
};

/** A cost tier as dollar signs. */
export const formatCost = (cost: 1 | 2 | 3) => "$".repeat(cost);

/** What a cost tier means, for screen readers. */
export const costLabel = (cost: 1 | 2 | 3) => ["cheap", "mid-priced", "pricey"][cost - 1];

/** Hours, like "3 hours" or "1 hour", the number kept with its unit. */
export const formatHours = (hours: number) => `${hours}${NBSP}${hours === 1 ? "hour" : "hours"}`;
