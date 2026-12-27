import { parseToken } from "@/content/schema";
import { chipMinutes, type Via } from "./address";
import type { SearchFilters, SearchVocab } from "./filters";
import { normalizeRequest } from "./normalize";

/*
 * The answer line (add-prompt-search design.md Decision 14): a restatement of the ask, then the site's reply naming
 * the pick. The AI's restatement is shown only to the person who typed the request, on the answer its call made;
 * everything else (shared and crafted addresses, edited chips, cache hits, keyword searches) gets the template.
 */

/** The longest restatement shown. */
export const MAX_RESTATEMENT = 80;

/** A web address, or a bare `name.tld` of any ending. "1.5 hr" isn't one: its dot is followed by a digit. */
const URLISH = /https?:|www\.|[\p{L}\p{N}]\.\p{L}{2,}/iu;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;

/**
 * The AI's restatement if it's fit to show: one line of at most 80 characters ending in "?", with no link, email,
 * `@` handle or markup, for a request it understood. Null otherwise, and the template is used.
 */
export const checkRestatement = (answer: string | null | undefined, understood: boolean) => {
    const text = answer?.trim();
    if (!text || !understood) return null;
    if (text.length > MAX_RESTATEMENT || /[\r\n]/.test(text) || !text.endsWith("?")) return null;
    if (URLISH.test(text) || EMAIL.test(text) || /@\w/.test(text) || /[<>]/.test(text)) return null;
    return text;
};

/**
 * Whether this answer may show the AI's restatement: a request typed into the site's own search box (an address
 * with only `q`, sent from a page of this site) that a new AI call just read, with `SEARCH_AI_ANSWER` on.
 */
export const mayShowRestatement = (ctx: {
    /** The address held only a request, no filters or `via`. */
    requestOnly: boolean;
    /** How this response got its filters. */
    via: Via;
    /** The request's `Sec-Fetch-Site` header, if any. */
    secFetchSite: string | null | undefined;
    answerSetting: boolean;
}) => ctx.answerSetting && ctx.requestOnly && ctx.via === "ai" && ctx.secFetchSite === "same-origin";

const COST_WORDS: Record<string, string> = {
    "1-1": "cheap",
    "2-2": "mid-priced",
    "3-3": "pricey",
    "1-2": "not too pricey",
    "2-3": "not cheap",
};

/** The ask restated from the filters, like "something bougie, under 30 min?" or "fat-ass steak, under 45 min?". */
export const templateAsk = (f: SearchFilters, vocab: SearchVocab) => {
    const levels = f.levels.flatMap((token) => {
        const parsed = parseToken(token);
        const scale = vocab.scales.find((s) => s.id === parsed?.scale);
        const level = scale?.levels.find((l) => l.id === parsed?.level);
        return level ? [level.name.toLowerCase()] : [];
    });
    const cost =
        f.costMin !== undefined || f.costMax !== undefined
            ? COST_WORDS[`${f.costMin ?? 1}-${f.costMax ?? 3}`]
            : undefined;
    const categories = f.categories.flatMap((slug) => vocab.categories.find((c) => c.slug === slug)?.short ?? []);
    const adjectives = [...levels, ...(cost ? [cost] : []), ...(categories.length ? [categories.join(" or ")] : [])];

    const noun = f.keywords.join(" ") || (f.kind === "meal" ? "meal" : f.kind === "recipe" ? "recipe" : "");
    let head = noun ? [...adjectives, noun].join(" ") : adjectives.length ? `something ${adjectives.join(" ")}` : "";
    if (f.kind === "meal" && !f.keywords.length) head = `a ${head}`;
    if (f.include.length) head = `${head || "something"} with ${f.include.join(" and ")}`;
    if (f.exclude.length) head = `${head || "something"} without ${f.exclude.join(" or ")}`;

    const tail = [
        f.maxTotalMinutes !== undefined && `under ${chipMinutes(f.maxTotalMinutes)}`,
        f.maxHandsOnMinutes !== undefined && `hands-on under ${chipMinutes(f.maxHandsOnMinutes)}`,
        f.minServes !== undefined && `feeds ${f.minServes}+`,
        f.travelsHours !== undefined && `travels ${f.travelsHours} hr`,
    ].filter((part): part is string => Boolean(part));
    return `${[head, ...tail].filter(Boolean).join(", ") || "anything"}?`;
};

/** Why the AI was expected but not used: it failed or hit a daily cap, or this visitor asked too often. */
export type FallbackReason = "down" | "busy";

const FALLBACK_LINES: Record<FallbackReason, string> = {
    down: "smart search is down right now.",
    busy: "smart search is taking a breather, try again shortly.",
};

export type AnswerLine = { ask: string; reply: string };

/**
 * The answer line. `restatement` is the AI's, already checked and allowed (`checkRestatement`, `mayShowRestatement`),
 * or null. `plainWords` is set for a plain-word search, which is quoted back. `fallback` is set when the AI was
 * expected but not used. The pick's name always comes from the results, never from the model.
 */
export const answerLine = (input: {
    filters: SearchFilters;
    vocab: SearchVocab;
    pick: { name: string } | undefined;
    via: Via | undefined;
    restatement?: string | null;
    plainWords?: string;
    fallback?: FallbackReason;
}): AnswerLine => {
    const name = input.pick?.name.toLowerCase();
    if (input.fallback) {
        return {
            ask: FALLBACK_LINES[input.fallback],
            reply: name ? `plain word match: the ${name}.` : "and nothing has those words in it.",
        };
    }
    const ask =
        input.restatement ??
        (input.plainWords ? `“${normalizeRequest(input.plainWords)}”?` : templateAsk(input.filters, input.vocab));
    if (!name) return { ask, reply: "nothing fits all of that." };
    return { ask, reply: input.via === "kw" ? `that's the ${name}.` : `go with the ${name}.` };
};
