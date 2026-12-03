import { z } from "zod";
import { parseToken } from "@/content/schema";
import type { Category, Scale } from "@/content/types";

/*
 * The filter model (add-prompt-search design.md Decision 2): the one shape the AI parser, the keyword parser and the
 * home page's address all produce, and the only thing search filters on. Everything that comes in (a model's answer,
 * an address someone edited) goes through `sanitizeFilters` first, so filters only ever name categories and levels
 * the site has, with numbers in sensible bounds.
 */

const cost = z.union([z.literal(1), z.literal(2), z.literal(3)]);
const minutes = z.number().int().min(1).max(2880);
const terms = z.array(z.string()).default([]);

export const searchFiltersSchema = z.object({
    /** Absent: both recipes and meals. */
    kind: z.enum(["recipe", "meal"]).optional(),
    /** Category slugs; any one matches. */
    categories: terms,
    maxTotalMinutes: minutes.optional(),
    maxHandsOnMinutes: minutes.optional(),
    costMin: cost.optional(),
    costMax: cost.optional(),
    /** Ingredient terms; all must match a shown line. */
    include: terms,
    /** Ingredient terms; none may match a shown line. */
    exclude: terms,
    minServes: z.number().int().min(1).max(100).optional(),
    /** Travels well and holds at least this many hours. */
    travelsHours: z.number().min(0.5).max(48).optional(),
    /** Level tokens (`richness:fat-ass`), at most one per scale. */
    levels: terms,
    /** Matched against names, category names and ingredients. */
    keywords: terms,
});

export type SearchFilters = z.output<typeof searchFiltersSchema>;
export type Cost = z.output<typeof cost>;

export const emptyFilters = (): SearchFilters => ({
    categories: [],
    include: [],
    exclude: [],
    levels: [],
    keywords: [],
});

/** Whether no filter is set. */
export const isEmpty = (f: SearchFilters) =>
    f.kind === undefined &&
    f.maxTotalMinutes === undefined &&
    f.maxHandsOnMinutes === undefined &&
    f.costMin === undefined &&
    f.costMax === undefined &&
    f.minServes === undefined &&
    f.travelsHours === undefined &&
    [f.categories, f.include, f.exclude, f.levels, f.keywords].every((list) => list.length === 0);

/** What requests can name: the owner's categories and scales, in the owner's order. */
export type SearchVocab = {
    categories: Pick<Category, "slug" | "name" | "short" | "blurb">[];
    scales: Scale[];
};

export const buildVocab = (categories: Category[], scales: Scale[]): SearchVocab => ({
    categories: categories.map(({ slug, name, short, blurb }) => ({ slug, name, short, blurb })),
    scales: scales.map(({ id, name, levels }) => ({
        id,
        name,
        levels: levels.map((l) => ({ id: l.id, name: l.name, default: l.default })),
    })),
});

/** The most entries a list filter keeps, and the longest term. */
export const MAX_LIST = 5;
export const MAX_TERM = 40;

/** A field's value if it passes its schema, else undefined. Null (the AI's "not set") reads as unset. */
const valid = <T>(schema: z.ZodType<T>, value: unknown): T | undefined => {
    if (value === null || value === undefined) return undefined;
    const result = schema.safeParse(value);
    return result.success ? result.data : undefined;
};

const strings = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

/**
 * Trimmed, lowercased, single-spaced, no duplicates, at most MAX_LIST of at most MAX_TERM characters, and only the
 * ones `keep` accepts (checked before the cap, so unknown entries can't crowd out known ones).
 */
const cleanTerms = (value: unknown, keep: (term: string) => boolean = () => true) => {
    const out: string[] = [];
    for (const raw of strings(value)) {
        const term = raw.trim().toLowerCase().replace(/\s+/g, " ");
        if (!term || term.length > MAX_TERM || out.includes(term) || !keep(term)) continue;
        out.push(term);
        if (out.length === MAX_LIST) break;
    }
    return out;
};

/** Minutes as whole numbers, so "1.5 hr" read as 90.0000001 still counts. */
const wholeMinutes = (value: unknown) =>
    valid(minutes, typeof value === "number" && Number.isFinite(value) ? Math.round(value) : value);

/**
 * Checks raw filters (from the AI, the keyword parser or an address) against the schema and the vocabulary, field by
 * field: unknown category slugs and level tokens are dropped, only the first level per scale is kept, a reversed cost
 * range is swapped, numbers out of bounds are dropped, terms are trimmed and lowercased with duplicates removed, and
 * each list keeps at most 5 entries of at most 40 characters. A cost bound that doesn't narrow anything ($ at least,
 * $$$ at most) is dropped, so each range has one way to be written.
 */
export const sanitizeFilters = (raw: unknown, vocab: SearchVocab): SearchFilters => {
    const input = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const out = emptyFilters();

    const kind = valid(searchFiltersSchema.shape.kind, input.kind);
    if (kind) out.kind = kind;

    const slugs = new Set(vocab.categories.map((c) => c.slug));
    out.categories = cleanTerms(input.categories, (slug) => slugs.has(slug));

    const total = wholeMinutes(input.maxTotalMinutes);
    if (total !== undefined) out.maxTotalMinutes = total;
    const handsOn = wholeMinutes(input.maxHandsOnMinutes);
    if (handsOn !== undefined) out.maxHandsOnMinutes = handsOn;

    let costMin = valid(cost, input.costMin);
    let costMax = valid(cost, input.costMax);
    if (costMin !== undefined && costMax !== undefined && costMin > costMax) [costMin, costMax] = [costMax, costMin];
    if (costMin !== undefined && costMin > 1) out.costMin = costMin;
    if (costMax !== undefined && costMax < 3) out.costMax = costMax;

    out.include = cleanTerms(input.include);
    out.exclude = cleanTerms(input.exclude);

    const serves = valid(searchFiltersSchema.shape.minServes, input.minServes);
    if (serves !== undefined) out.minServes = serves;
    const hours = valid(searchFiltersSchema.shape.travelsHours, input.travelsHours);
    if (hours !== undefined) out.travelsHours = hours;

    const seen = new Set<string>();
    out.levels = cleanTerms(input.levels, (value) => {
        const token = parseToken(value);
        const scale = token && vocab.scales.find((s) => s.id === token.scale);
        if (!token || !scale || seen.has(scale.id) || !scale.levels.some((l) => l.id === token.level)) return false;
        seen.add(scale.id);
        return true;
    });

    out.keywords = cleanTerms(input.keywords);
    return out;
};
