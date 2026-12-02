/*
 * Typography for text the owner types in the admin app, applied when it's shown: straight quotes become curly ones,
 * three dots become an ellipsis, and a number keeps its unit on the same line ("8 oz", "3 minutes"). The stored
 * content stays as typed. Measurements keep their straight marks: a quote right after a number with no letter after it
 * is feet or inches (5', 12"), not a quote.
 */

/** A straight quote here opens: at the start, or after a space, an opening bracket, a dash or another opening quote. */
const OPENS_AFTER = /[\s([{—–“‘-]/;

/** Words that start with an apostrophe for a dropped letter, not an opening quote: 'em, 'til, rock 'n' roll. */
const ELISION = /^(em|n|til|cause|tis|twas|bout)\b/i;

/** A number (digits or a fraction like ¼), a space, then a unit a recipe uses. */
const NUMBER_UNIT =
    /([\d\u00bc-\u00be\u2150-\u215e]) (?=(?:g|kg|mg|ml|l|oz|lb|lbs|tsp|tbsp|cups?|inch|inches|cm|mm|min|mins|minutes?|hrs?|hours?|seconds?|secs?|°[cf]?)(?![\p{L}\d]))/giu;

const isDigit = (c: string | undefined) => c !== undefined && c >= "0" && c <= "9";
const isLetter = (c: string | undefined) => c !== undefined && /\p{L}/u.test(c);

/** `text` with curly quotes and apostrophes, "…" for "...", and a non-breaking space between a number and its unit. */
export const typeset = (text: string) => {
    let out = "";
    let doubleOpen = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        const prev = text[i - 1];
        const next = text[i + 1];
        const opens = prev === undefined || OPENS_AFTER.test(prev);
        if (c === "'") {
            if (isDigit(prev) && !isLetter(next)) out += c;
            else if (!opens) out += "’";
            else if (isDigit(next) || ELISION.test(text.slice(i + 1))) out += "’";
            else out += "‘";
        } else if (c === '"') {
            if (isDigit(prev) && !isLetter(next) && !doubleOpen) out += c;
            else if (opens && !doubleOpen) {
                out += "“";
                doubleOpen = true;
            } else {
                out += "”";
                doubleOpen = false;
            }
        } else if (c === "." && next === "." && text[i + 2] === "." && prev !== "." && text[i + 3] !== ".") {
            out += "…";
            i += 2;
        } else out += c;
    }
    return out.replace(NUMBER_UNIT, "$1\u00a0");
};
