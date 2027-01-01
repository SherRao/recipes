/* Phrases more than one screen uses. Client components import this, so keep server-only copy out. */

export const common = {
    allRecipes: "all recipes",
    seeAllRecipes: "see all recipes",
    browseByVibe: "browse by vibe",
    whyThisExists: "why this exists",
    topPicks: "top picks",
    search: "search",
    /** What the search boxes are called: the home page's and the header's. */
    searchLabel: "ask for something, or search by name",
    searchPlaceholder: "ask for something…",
    and: "and",
    or: "or",
    /** The end of a list: "a, b and c". */
    listEnd: "{rest} and {last}",
    /** What a cost tier means, cheapest first. */
    costWords: ["cheap", "mid-priced", "pricey"],
    /** Times as a recipe says them, each number kept with its unit. */
    duration: {
        minutes: "{minutes}\u00a0min",
        hours: "{hours}\u00a0hr",
        hoursMinutes: "{hours}\u00a0hr {minutes}\u00a0min",
        spelledHours: { one: "{count}\u00a0hour", other: "{count}\u00a0hours" },
    },
};
