import { levelToken, parseToken } from "@/content/schema";
import { sanitizeFilters, type SearchFilters, type SearchVocab } from "./filters";
import { search as copy } from "@/content/en/search";
import { fill } from "@/content/template";

/*
 * The home page's address (add-prompt-search design.md Decision 4): the request and every filter, so a search can be
 * shared and reopened without asking the AI again. Levels are written as on dish pages (`richness=fat-ass`), and no
 * other key reuses a dish page word: `has` and `feeds`, never `with` or `serves`. Every fixed key is one of
 * `RESERVED_ADDRESS_WORDS`, so no scale id can collide with it.
 */

/** How a search's filters were made: by the AI, by the keyword parser, or from the cache of AI reads. */
export type Via = "ai" | "kw" | "cache";
const VIAS: readonly Via[] = ["ai", "kw", "cache"];

/** The address's keys for filters (levels use their scale's id). */
export const FILTER_KEYS = [
    "kind",
    "cat",
    "time",
    "hands",
    "cost",
    "has",
    "without",
    "feeds",
    "travels",
    "kw",
] as const;
export const ADDRESS_KEYS = ["q", "via", ...FILTER_KEYS] as const;

/** Next's `searchParams`, or URLSearchParams. */
export type QueryParams = URLSearchParams | Record<string, string | string[] | undefined>;

const all = (params: QueryParams, key: string): string[] => {
    if (params instanceof URLSearchParams) return params.getAll(key);
    const value = params[key];
    return value === undefined ? [] : Array.isArray(value) ? value : [value];
};
const first = (params: QueryParams, key: string) => all(params, key)[0];

const whole = (value: string | undefined) => (value && /^\d+$/.test(value) ? Number(value) : undefined);
const decimal = (value: string | undefined) => (value && /^\d+(\.\d+)?$/.test(value) ? Number(value) : undefined);

/** What a home page address holds. */
export type Address =
    /** No query: the idle gallery. */
    | { mode: "idle" }
    /** Only a request: interpret it. */
    | { mode: "request"; q: string }
    /** Filters (or `via`): show them, never asking the AI. Invalid values are already dropped. */
    | { mode: "filters"; q: string | undefined; via: Via | undefined; filters: SearchFilters };

export const decodeAddress = (params: QueryParams, vocab: SearchVocab): Address => {
    const q = first(params, "q")?.trim() || undefined;
    const levelKeys = vocab.scales.map((s) => s.id);
    const hasFilters = ["via", ...FILTER_KEYS, ...levelKeys].some((key) => all(params, key).length > 0);
    if (!hasFilters) return q ? { mode: "request", q } : { mode: "idle" };

    const via = first(params, "via") as Via | undefined;
    const cost = /^([123])(?:-([123]))?$/.exec(first(params, "cost") ?? "");
    const raw = {
        kind: first(params, "kind"),
        categories: all(params, "cat"),
        maxTotalMinutes: whole(first(params, "time")),
        maxHandsOnMinutes: whole(first(params, "hands")),
        costMin: cost ? Number(cost[1]) : undefined,
        costMax: cost ? Number(cost[2] ?? cost[1]) : undefined,
        include: all(params, "has"),
        exclude: all(params, "without"),
        minServes: whole(first(params, "feeds")),
        travelsHours: decimal(first(params, "travels")),
        levels: levelKeys.flatMap((id) => {
            const level = first(params, id);
            return level ? [levelToken(id, level)] : [];
        }),
        keywords: all(params, "kw"),
    };
    return {
        mode: "filters",
        q,
        via: via && VIAS.includes(via) ? via : undefined,
        filters: sanitizeFilters(raw, vocab),
    };
};

/** A cost range as the address writes it: "1" for one tier, "1-2" for a range; unset bounds are $ and $$$. */
const costParam = (f: SearchFilters) => {
    if (f.costMin === undefined && f.costMax === undefined) return undefined;
    const [min, max] = [f.costMin ?? 1, f.costMax ?? 3];
    return min === max ? `${min}` : `${min}-${max}`;
};

/** The query string (no "?") for a search, keys in a fixed order so the same search always has one address. */
export const encodeAddress = (search: { q?: string; via?: Via; filters: SearchFilters }) => {
    const { q, via, filters: f } = search;
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (via) params.set("via", via);
    if (f.kind) params.set("kind", f.kind);
    for (const slug of f.categories) params.append("cat", slug);
    if (f.maxTotalMinutes !== undefined) params.set("time", `${f.maxTotalMinutes}`);
    if (f.maxHandsOnMinutes !== undefined) params.set("hands", `${f.maxHandsOnMinutes}`);
    const cost = costParam(f);
    if (cost) params.set("cost", cost);
    for (const term of f.include) params.append("has", term);
    for (const term of f.exclude) params.append("without", term);
    if (f.minServes !== undefined) params.set("feeds", `${f.minServes}`);
    if (f.travelsHours !== undefined) params.set("travels", `${f.travelsHours}`);
    for (const token of f.levels) {
        const parsed = parseToken(token);
        if (parsed) params.set(parsed.scale, parsed.level);
    }
    for (const word of f.keywords) params.append("kw", word);
    return params.toString();
};

/** The home page's address for a search: `/` when nothing is set. */
export const searchHref = (search: { q?: string; via?: Via; filters: SearchFilters }) => {
    const query = encodeAddress(search);
    return query ? `/?${query}` : "/";
};

/** Minutes for a chip, like "30 min", "1 hr" or "1 hr 15 min". */
export const chipMinutes = (m: number) => {
    const { duration } = copy.filters;
    if (m < 60) return fill(duration.minutes, { minutes: m });
    const values = { hours: Math.floor(m / 60), minutes: m % 60 };
    return fill(values.minutes ? duration.hoursMinutes : duration.hours, values);
};

const COST_SIGNS = { 1: "$", 2: "$$", 3: "$$$" } as const;

/** A cost range in words: "$ only", "$$ to $$$". */
export const costChip = (f: Pick<SearchFilters, "costMin" | "costMax">) => {
    const [min, max] = [f.costMin ?? 1, f.costMax ?? 3] as const;
    return min === max
        ? fill(copy.filters.costOnly, { cost: COST_SIGNS[min] })
        : fill(copy.filters.costRange, { min: COST_SIGNS[min], max: COST_SIGNS[max] });
};

export type ChipType =
    | "kind"
    | "category"
    | "level"
    | "time"
    | "hands"
    | "cost"
    | "feeds"
    | "travels"
    | "include"
    | "exclude"
    | "keyword";

/**
 * One filter in use, with the filters left when it's removed. `label` stands on its own ("Richness: Fat-ass"), and
 * `phrase` is how the answer's sentence says it ("fat-ass").
 */
export type Chip = { id: string; type: ChipType; label: string; phrase: string; without: SearchFilters };

/** The chips for a search's filters, in a fixed order: what it is, then levels, limits, ingredients and words. */
export const chipsFor = (f: SearchFilters, vocab: SearchVocab): Chip[] => {
    const chips: Chip[] = [];
    const add = (id: string, type: ChipType, label: string, without: Partial<SearchFilters>, phrase = label) =>
        chips.push({ id, type, label, phrase, without: { ...f, ...without } });
    const drop = (list: string[], item: string) => list.filter((x) => x !== item);

    if (f.kind)
        add(
            "kind",
            "kind",
            f.kind === "meal" ? copy.filters.mealsOnly : copy.filters.recipesOnly,
            { kind: undefined },
            copy.filters.kindPhrase[f.kind],
        );
    for (const slug of f.categories) {
        const category = vocab.categories.find((c) => c.slug === slug);
        if (category) add(`cat:${slug}`, "category", category.short, { categories: drop(f.categories, slug) });
    }
    for (const token of f.levels) {
        const parsed = parseToken(token);
        const scale = parsed && vocab.scales.find((s) => s.id === parsed.scale);
        const level = scale?.levels.find((l) => l.id === parsed!.level);
        if (scale && level)
            add(
                `level:${token}`,
                "level",
                fill(copy.filters.level, { scale: scale.name, level: level.name }),
                { levels: drop(f.levels, token) },
                level.name.toLowerCase(),
            );
    }
    if (f.maxTotalMinutes !== undefined) {
        add("time", "time", fill(copy.filters.under, { time: chipMinutes(f.maxTotalMinutes) }), {
            maxTotalMinutes: undefined,
        });
    }
    if (f.maxHandsOnMinutes !== undefined) {
        add("hands", "hands", fill(copy.filters.handsOnUnder, { time: chipMinutes(f.maxHandsOnMinutes) }), {
            maxHandsOnMinutes: undefined,
        });
    }
    if (f.costMin !== undefined || f.costMax !== undefined) {
        add("cost", "cost", costChip(f), { costMin: undefined, costMax: undefined });
    }
    if (f.minServes !== undefined)
        add("feeds", "feeds", fill(copy.filters.feeds, { count: f.minServes }), { minServes: undefined });
    if (f.travelsHours !== undefined)
        add("travels", "travels", fill(copy.filters.travels, { hours: f.travelsHours }), { travelsHours: undefined });
    for (const term of f.include)
        add(`has:${term}`, "include", fill(copy.filters.include, { term }), { include: drop(f.include, term) });
    for (const term of f.exclude)
        add(`without:${term}`, "exclude", fill(copy.filters.exclude, { term }), { exclude: drop(f.exclude, term) });
    for (const word of f.keywords)
        add(
            `kw:${word}`,
            "keyword",
            word,
            { keywords: drop(f.keywords, word) },
            fill(copy.filters.keywordPhrase, { word }),
        );
    return chips;
};

/** What the filter sentence opens with, so its first phrase reads on from it: "looking for something under 30 min". */
export const sentenceLead = (chips: Chip[]) => {
    const first = chips[0]?.type;
    if (first === "feeds" || first === "travels") return copy.sentence.leadThat;
    const names = first === "kind" || first === "category" || first === "level" || first === "keyword";
    return names ? copy.sentence.leadNamed : copy.sentence.leadSomething;
};
