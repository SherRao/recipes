import type { SearchSettings } from "@/lib/ai";
import type { Via } from "./address";
import type { FallbackReason } from "./answer";
import { emptyFilters, type SearchFilters, type SearchVocab } from "./filters";
import { isPlainWords, parseKeywords } from "./keyword-parser";
import { normalizeRequest } from "./normalize";

/*
 * Interpreting a request (add-prompt-search design.md Decision 7), guards in order. Only the steps that need no AI
 * are here so far: normalizing, plain words, and AI off. Every other request is read by keyword too.
 */

export type Interpretation = {
    filters: SearchFilters;
    via: Via;
    /** Set for a plain-word search, which the answer quotes back. */
    plainWords?: string;
    /** Set when the AI was expected but not used: the answer says these are plain matches. */
    fallback?: FallbackReason;
    /** The AI's checked restatement, for this response only. Never set yet. */
    restatement?: string | null;
};

export type InterpretContext = {
    vocab: SearchVocab;
    /** Every word search knows (`knownWords`), for spotting plain words. */
    known: Set<string>;
    settings: SearchSettings;
    apiKey: string | undefined;
    /** On a Vercel deployment without DATABASE_URL, limits can't be shared, so AI search is off. */
    sharedStores: boolean;
};

/** Whether AI search is off here: turned off, no key, or no shared store for the limits. */
export const aiSearchOff = (ctx: Pick<InterpretContext, "settings" | "apiKey" | "sharedStores">) =>
    ctx.settings.mode === "off" || (ctx.settings.mode === "on" && !ctx.apiKey) || !ctx.sharedStores;

export const interpretRequest = async (q: string, ctx: InterpretContext): Promise<Interpretation> => {
    const request = normalizeRequest(q);
    if (!request) return { filters: emptyFilters(), via: "kw" };
    if (isPlainWords(request, ctx.known)) {
        return { filters: parseKeywords(request, ctx.vocab), via: "kw", plainWords: request };
    }
    if (aiSearchOff(ctx)) return { filters: parseKeywords(request, ctx.vocab), via: "kw" };
    // TODO(add-prompt-search 8.1, 9.1, 9.2): the cache, the visitor limit, the daily caps, then the AI parse (or the
    // fake parser for SEARCH_AI=fake), with keyword fallback and its note. Until those land, every request that gets
    // here is read by keyword, with no note, as when AI search is off.
    return { filters: parseKeywords(request, ctx.vocab), via: "kw" };
};
