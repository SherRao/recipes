import { parseToken } from "@/content/schema";
import type { Chosen } from "@/content/types";
import { chipMinutes, costChip } from "./address";
import type { SearchFilters, SearchVocab } from "./filters";
import { normalizeText, words } from "./normalize";
import type { Combination, DetailField, IndexEntry } from "./search-index";
import { common } from "@/content/en/common";
import { search as copy } from "@/content/en/search";
import { fill } from "@/content/template";

/*
 * Matching, ranking and relaxing (add-prompt-search design.md Decisions 5 and 6). Pure code over the index: the same
 * filters on the same content always give the same results in the same order.
 */

/** A word's forms with a trailing "s" or "es" taken off, so "egg" matches "eggs" and "tomato" "tomatoes". */
export const stems = (word: string) => {
    const out = [word];
    if (word.length > 3 && word.endsWith("s")) out.push(word.slice(0, -1));
    if (word.length > 4 && word.endsWith("es")) out.push(word.slice(0, -2));
    return out;
};

const sameWord = (a: string, b: string) => {
    const bs = stems(b);
    return stems(a).some((s) => bs.includes(s));
};

/**
 * Whether a term matches normalized text: all of the term's words, in order and next to each other, each whole and
 * plural-insensitive. "instant ramen" matches "instant ramen noodles 1 pack"; "ram" doesn't.
 */
export const termMatches = (term: string, text: string) => {
    const want = words(normalizeText(term));
    const have = words(text);
    if (!want.length) return false;
    for (let i = 0; i + want.length <= have.length; i++) {
        if (want.every((w, j) => sameWord(w, have[i + j]))) return true;
    }
    return false;
};

/** Where one keyword was found, for ranking. */
type KeywordHit = { name: boolean; category: boolean; ingredient: boolean };

export type Match = {
    entry: IndexEntry;
    /** The version that matched: the default when it passes, else the first other one that does. */
    combination: Combination;
    hits: KeywordHit[];
};

/** The detail fields a search filters on. */
export const filteredDetails = (f: SearchFilters): DetailField[] => [
    ...(f.maxTotalMinutes !== undefined ? (["totalMinutes"] as const) : []),
    ...(f.maxHandsOnMinutes !== undefined ? (["handsOnMinutes"] as const) : []),
    ...(f.costMin !== undefined || f.costMax !== undefined ? (["cost"] as const) : []),
    ...(f.travelsHours !== undefined ? (["travelsWell", "holdsHours"] as const) : []),
];

/** Whether a combination's details pass the detail filters. A blank detail fails its filter. */
const detailsPass = ({ details: d }: Combination, f: SearchFilters) => {
    if (f.maxTotalMinutes !== undefined && !(d.totalMinutes !== undefined && d.totalMinutes <= f.maxTotalMinutes)) {
        return false;
    }
    if (
        f.maxHandsOnMinutes !== undefined &&
        !(d.handsOnMinutes !== undefined && d.handsOnMinutes <= f.maxHandsOnMinutes)
    ) {
        return false;
    }
    if (f.costMin !== undefined || f.costMax !== undefined) {
        if (d.cost === undefined || d.cost < (f.costMin ?? 1) || d.cost > (f.costMax ?? 3)) return false;
    }
    if (f.minServes !== undefined && d.serves < f.minServes) return false;
    if (f.travelsHours !== undefined) {
        if (d.travelsWell !== true || d.holdsHours === undefined || d.holdsHours < f.travelsHours) return false;
    }
    return true;
};

/** Each keyword's hits at a combination, or null if one keyword matches nothing. */
const keywordHits = (entry: IndexEntry, c: Combination, keywords: string[]): KeywordHit[] | null => {
    const hits: KeywordHit[] = [];
    for (const keyword of keywords) {
        const hit = {
            name: termMatches(keyword, entry.nameText),
            category: entry.categoryText.some((t) => termMatches(keyword, t)),
            ingredient: c.ingredients.some((i) => termMatches(keyword, i)),
        };
        if (!hit.name && !hit.category && !hit.ingredient) return null;
        hits.push(hit);
    }
    return hits;
};

/** The levels the filters fix, by scale id. */
const fixedLevels = (levels: string[]): Chosen =>
    Object.fromEntries(levels.flatMap((t) => (parseToken(t) ? [[parseToken(t)!.scale, parseToken(t)!.level]] : [])));

/**
 * Whether an entry passes every filter, and at which version. Kind and categories are checked once; a level filter
 * fixes its scale (an entry that doesn't use that scale fails); then the combinations are tried in order, default
 * first, and the first that passes the details, ingredients and keywords is the match.
 */
export const matchEntry = (entry: IndexEntry, f: SearchFilters): Match | null => {
    if (f.kind && entry.kind !== f.kind) return null;
    if (f.categories.length && !f.categories.some((slug) => entry.categories.includes(slug))) return null;
    const fixed = fixedLevels(f.levels);
    if (Object.keys(fixed).some((scale) => !entry.scales.includes(scale))) return null;

    for (const combination of entry.combinations) {
        if (Object.entries(fixed).some(([scale, level]) => combination.levels[scale] !== level)) continue;
        if (!detailsPass(combination, f)) continue;
        const shown = combination.ingredients;
        if (!f.include.every((term) => shown.some((i) => termMatches(term, i)))) continue;
        if (f.exclude.some((term) => shown.some((i) => termMatches(term, i)))) continue;
        const hits = keywordHits(entry, combination, f.keywords);
        if (!hits) continue;
        return { entry, combination, hits };
    }
    return null;
};

export type Result = Match & { score: number; estimatedHits: number };

/** The most results a search shows. */
export const MAX_RESULTS = 50;

const scoreOf = (m: Match) =>
    m.hits.reduce((n, h) => n + (h.name ? 3 : 0) + (h.category ? 2 : 0) + (h.ingredient ? 1 : 0), 0) +
    (m.combination.isDefault ? 1 : 0);

/**
 * Every entry that passes the filters, best first: keyword hits (3 in the name, 2 in a category name, 1 in an
 * ingredient) plus 1 at the default levels; then fewer estimated values among the filtered details; then the main
 * category's place in the owner's order (none last); then place in its section, recipes before meals. At most 50.
 */
export const search = (index: IndexEntry[], f: SearchFilters): Result[] => {
    const filtered = filteredDetails(f);
    return index
        .flatMap((entry) => {
            const m = matchEntry(entry, f);
            if (!m) return [];
            const estimatedHits = filtered.filter((d) => m.combination.estimated.includes(d)).length;
            return [{ ...m, score: scoreOf(m), estimatedHits }];
        })
        .sort(
            (a, b) =>
                b.score - a.score ||
                a.estimatedHits - b.estimatedHits ||
                a.entry.categoryRank - b.entry.categoryRank ||
                a.entry.position - b.entry.position ||
                (a.entry.kind === b.entry.kind ? 0 : a.entry.kind === "recipe" ? -1 : 1),
        )
        .slice(0, MAX_RESULTS);
};

/** A filter the no-results answer can offer to drop, and what's left without it. */
export type Relaxation = { label: string; without: SearchFilters; count: number };

/**
 * The removable filters, in the order ties are broken: detail limits, levels, kind, the categories as one,
 * excludes, includes, keywords.
 */
const removable = (f: SearchFilters, vocab: SearchVocab): Omit<Relaxation, "count">[] => {
    const out: Omit<Relaxation, "count">[] = [];
    const add = (label: string, without: Partial<SearchFilters>) => out.push({ label, without: { ...f, ...without } });
    const drop = (list: string[], item: string) => list.filter((x) => x !== item);
    if (f.maxTotalMinutes !== undefined)
        add(fill(copy.filters.under, { time: chipMinutes(f.maxTotalMinutes) }), { maxTotalMinutes: undefined });
    if (f.maxHandsOnMinutes !== undefined) {
        add(fill(copy.filters.handsOnUnder, { time: chipMinutes(f.maxHandsOnMinutes) }), {
            maxHandsOnMinutes: undefined,
        });
    }
    if (f.costMin !== undefined || f.costMax !== undefined)
        add(costChip(f), { costMin: undefined, costMax: undefined });
    if (f.minServes !== undefined) add(fill(copy.filters.feeds, { count: f.minServes }), { minServes: undefined });
    if (f.travelsHours !== undefined)
        add(fill(copy.filters.travels, { hours: f.travelsHours }), { travelsHours: undefined });
    for (const token of f.levels) {
        const parsed = parseToken(token);
        const scale = vocab.scales.find((s) => s.id === parsed?.scale);
        const level = scale?.levels.find((l) => l.id === parsed?.level);
        add(scale && level ? fill(copy.filters.level, { scale: scale.name, level: level.name }) : token, {
            levels: drop(f.levels, token),
        });
    }
    if (f.kind) add(f.kind === "meal" ? copy.filters.mealsOnly : copy.filters.recipesOnly, { kind: undefined });
    if (f.categories.length) {
        const shorts = f.categories.map((slug) => vocab.categories.find((c) => c.slug === slug)?.short ?? slug);
        add(shorts.join(` ${common.or} `), { categories: [] });
    }
    for (const term of f.exclude) add(fill(copy.filters.exclude, { term }), { exclude: drop(f.exclude, term) });
    for (const term of f.include) add(fill(copy.filters.include, { term }), { include: drop(f.include, term) });
    for (const word of f.keywords) add(word, { keywords: drop(f.keywords, word) });
    return out;
};

/**
 * For a search with no results: the one filter whose removal brings back the most, with how many it brings back.
 * Ties go to the earlier filter in `removable`'s order. Null when no single removal brings anything back, and the
 * page suggests a shorter request instead.
 */
export const relax = (index: IndexEntry[], f: SearchFilters, vocab: SearchVocab): Relaxation | null => {
    let best: Relaxation | null = null;
    for (const option of removable(f, vocab)) {
        const count = index.filter((entry) => matchEntry(entry, option.without)).length;
        if (count > (best?.count ?? 0)) best = { ...option, count };
    }
    return best;
};
