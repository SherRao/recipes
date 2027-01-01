import { dish } from "./en/dish";
import { fill } from "./template";

/*
 * Quantities scaled to the servings on screen (design.md Decision 7). Units are printed as written: no conversion and
 * no pluralizing.
 */

/** A quantity written for `from` servings, for `to` servings. */
export const scaleQuantity = (quantity: number, from: number, to: number) => (quantity * to) / from;

/** The fractions a quantity is shown as when it's close to one: halves, thirds, quarters and the outer eighths. */
const FRACTIONS: [number, string][] = [
    [1 / 8, "⅛"],
    [1 / 4, "¼"],
    [1 / 3, "⅓"],
    [1 / 2, "½"],
    [2 / 3, "⅔"],
    [3 / 4, "¾"],
    [7 / 8, "⅞"],
];

/** How close a quantity has to be to a whole number or a fraction to be shown as one. */
const TOLERANCE = 0.02;

/**
 * A quantity as a recipe writes it: a whole number, a fraction or a mixed number ("1⅓") when it's within 0.02 of one,
 * otherwise rounded to at most two decimals.
 */
export const formatQuantity = (n: number) => {
    const whole = Math.floor(n);
    const rest = n - whole;
    if (rest < TOLERANCE) return String(whole);
    if (rest > 1 - TOLERANCE) return String(whole + 1);
    const fraction = FRACTIONS.find(([value]) => Math.abs(value - rest) < TOLERANCE);
    if (fraction) return `${whole || ""}${fraction[1]}`;
    return String(Math.round(n * 100) / 100);
};

/**
 * An ingredient line's amount for the servings on screen: "4", "4 to 6" for a range, or "" for a line with no
 * quantity ("salt, to taste").
 */
export const formatAmount = (line: { quantity?: number; quantityMax?: number }, from: number, to: number) => {
    if (line.quantity === undefined) return "";
    const low = formatQuantity(scaleQuantity(line.quantity, from, to));
    if (line.quantityMax === undefined) return low;
    return fill(dish.amountRange, { low, high: formatQuantity(scaleQuantity(line.quantityMax, from, to)) });
};

/** An ingredient line as text: "4 tbsp oil, avocado or canola", "salt, to taste". */
export const ingredientText = (
    line: { quantity?: number; quantityMax?: number; unit?: string; item: string; note?: string },
    from: number,
    to: number,
) => {
    const head = [formatAmount(line, from, to), line.unit, line.item].filter(Boolean).join(" ");
    return line.note ? `${head}, ${line.note}` : head;
};
