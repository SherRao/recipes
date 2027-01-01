/* What the site says back to a request. Server only. */

export const answer = {
    /** The ask restated from the filters. */
    ask: {
        /** By cost range, cheapest tier to dearest. */
        cost: {
            "1-1": "cheap",
            "2-2": "mid-priced",
            "3-3": "pricey",
            "1-2": "not too pricey",
            "2-3": "not cheap",
        } as Record<string, string>,
        meal: "meal",
        recipe: "recipe",
        something: "something",
        somethingDescribed: "something {description}",
        aMeal: "a {head}",
        with: "{head} with {terms}",
        without: "{head} without {terms}",
        anything: "anything",
        question: "{ask}?",
        plainWords: "“{words}”?",
    },
    reply: {
        fallbackAsk: "smart search is down right now.",
        fallbackMatch: "plain word match: the {name}.",
        fallbackNone: "and nothing has those words in it.",
        none: "nothing fits all of that.",
        keyword: "that's the {name}.",
        pick: "go with the {name}.",
    },
    count: { one: "{count} recipe fits.", other: "{count} recipes fit." },
    noCount: "no",
    nothingElse: "nothing else fits that.",
    relax: {
        question: "want me to drop “{filter}”?",
        drop: "drop “{filter}”",
        fits: { one: "{count} fits", other: "{count} fit" },
        nothingClose: "nothing comes close. try asking with fewer words.",
    },
};
