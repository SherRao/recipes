import { parseToken } from "@/content/schema";
import { chipMinutes, type Via } from "./address";
import type { SearchFilters, SearchVocab } from "./filters";
import { normalizeRequest } from "./normalize";
import { answer as copy } from "@/content/en/answer";
import { common } from "@/content/en/common";
import { search } from "@/content/en/search";
import { fill } from "@/content/template";

/*
 * The answer line (add-prompt-search design.md Decision 14): a restatement of the ask, then the site's reply naming
 * the pick. The AI's restatement is shown only to the person who typed the request, on the answer its call made;
 * everything else (shared and crafted addresses, edited chips, cache hits, keyword searches) gets the template.
 */

/** The longest restatement shown. */
export const MAX_RESTATEMENT = 80;

const URLISH = /https?:|www\.|\b[a-z0-9-]+\.(?:com|net|org|io|ca|co|app|dev|ai|ly|me|xyz|gg)\b/i;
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
            ? copy.ask.cost[`${f.costMin ?? 1}-${f.costMax ?? 3}`]
            : undefined;
    const categories = f.categories.flatMap((slug) => vocab.categories.find((c) => c.slug === slug)?.short ?? []);
    const adjectives = [
        ...levels,
        ...(cost ? [cost] : []),
        ...(categories.length ? [categories.join(` ${common.or} `)] : []),
    ];

    const noun =
        f.keywords.join(" ") || (f.kind === "meal" ? copy.ask.meal : f.kind === "recipe" ? copy.ask.recipe : "");
    let head = noun
        ? [...adjectives, noun].join(" ")
        : adjectives.length
          ? fill(copy.ask.somethingDescribed, { description: adjectives.join(" ") })
          : "";
    if (f.kind === "meal" && !f.keywords.length) head = fill(copy.ask.aMeal, { head });
    if (f.include.length)
        head = fill(copy.ask.with, { head: head || copy.ask.something, terms: f.include.join(` ${common.and} `) });
    if (f.exclude.length)
        head = fill(copy.ask.without, { head: head || copy.ask.something, terms: f.exclude.join(` ${common.or} `) });

    const tail = [
        f.maxTotalMinutes !== undefined && fill(search.filters.under, { time: chipMinutes(f.maxTotalMinutes) }),
        f.maxHandsOnMinutes !== undefined &&
            fill(search.filters.handsOnUnder, { time: chipMinutes(f.maxHandsOnMinutes) }),
        f.minServes !== undefined && fill(search.filters.feeds, { count: f.minServes }),
        f.travelsHours !== undefined && fill(search.filters.travels, { hours: f.travelsHours }),
    ].filter((part): part is string => Boolean(part));
    return fill(copy.ask.question, { ask: [head, ...tail].filter(Boolean).join(", ") || copy.ask.anything });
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
    fallback?: boolean;
}): AnswerLine => {
    const name = input.pick?.name.toLowerCase();
    if (input.fallback) {
        return {
            ask: copy.reply.fallbackAsk,
            reply: name ? fill(copy.reply.fallbackMatch, { name }) : copy.reply.fallbackNone,
        };
    }
    const ask =
        input.restatement ??
        (input.plainWords
            ? fill(copy.ask.plainWords, { words: normalizeRequest(input.plainWords) })
            : templateAsk(input.filters, input.vocab));
    if (!name) return { ask, reply: copy.reply.none };
    return { ask, reply: fill(input.via === "kw" ? copy.reply.keyword : copy.reply.pick, { name }) };
};
