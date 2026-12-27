import type { SearchVocab } from "./filters";
import { toFind, type Find } from "./finds";
import { parseKeywords } from "./keyword-parser";
import { search, type Result } from "./match";
import { normalizeText, words } from "./normalize";
import type { IndexEntry } from "./search-index";

/** What the browser searches while someone types, from `/api/search`. */
export type SearchData = { index: IndexEntry[]; vocab: SearchVocab };

const starts = (text: string, start: string) => words(text).some((word) => word.startsWith(start));

/** The entries, at the versions, where some word starts with `start`. */
const startingWith = (index: IndexEntry[], start: string) =>
    index.flatMap((entry) => {
        const combinations =
            starts(entry.nameText, start) || entry.categoryText.some((t) => starts(t, start))
                ? entry.combinations
                : entry.combinations.filter((c) => c.ingredients.some((i) => starts(i, start)));
        return combinations.length ? [{ ...entry, combinations }] : [];
    });

/**
 * Results for a request that's still being typed (redesign-home-page design.md Decision 2): what submitting it by
 * keyword gives, then everything that fits the words before the last one and has a word starting with it. So complete
 * words always give at least what submitting gives, and "mush" already finds mushrooms.
 */
export const typedResults = (text: string, { index, vocab }: SearchData): Result[] => {
    const filters = parseKeywords(text, vocab);
    const submitted = search(index, filters);
    const last = /\S+$/.exec(text)?.[0];
    const start = last && words(normalizeText(last)).at(-1);
    if (!last || !start) return submitted;
    const before = parseKeywords(text.slice(0, -last.length), vocab);
    // "no nu" is on its way to leaving nuts out, not to finding them.
    if (filters.exclude.join() !== before.exclude.join()) return submitted;
    const keyOf = ({ entry }: Result) => `${entry.kind}:${entry.slug}`;
    const found = new Set(submitted.map(keyOf));
    const partly = search(startingWith(index, start), before).filter((r) => !found.has(keyOf(r)));
    // "sal" is more likely a salad than something salted.
    const named = (r: Result) => starts(r.entry.nameText, start);
    return [...submitted, ...partly.filter(named), ...partly.filter((r) => !named(r))];
};

/** The cards for what's typed so far. */
export const typedFinds = (text: string, data: SearchData): Find[] => {
    const filters = parseKeywords(text, data.vocab);
    return typedResults(text, data).map((r) => toFind(r, filters, data.vocab));
};
