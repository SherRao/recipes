/*
 * A search's filters and results in words. The browser searches too, while someone types, so client code ships this:
 * the answer's own sentences are in `./answer`.
 */

export const search = {
    filters: {
        under: "under {time}",
        handsOnUnder: "hands-on under {time}",
        feeds: "feeds {count}+",
        travels: "travels {hours} hr",
        costOnly: "{cost} only",
        costRange: "{min} to {max}",
        mealsOnly: "meals only",
        recipesOnly: "recipes only",
        kindPhrase: { meal: "meals", recipe: "recipes" },
        level: "{scale}: {level}",
        include: "with {term}",
        exclude: "no {term}",
        keywordPhrase: "“{word}”",
        /** Minutes as a filter says them. */
        duration: {
            minutes: "{minutes} min",
            hours: "{hours} hr",
            hoursMinutes: "{hours} hr {minutes} min",
        },
    },
    sentence: {
        leadThat: "looking for something that",
        leadNamed: "looking for",
        leadSomething: "looking for something",
        drop: "drop",
        hint: ". tap a dotted bit to drop it.",
    },
    result: {
        meal: "meal, {count} dishes",
        serves: "serves {count}",
        version: "{levels} version",
    },
};
