import { after } from "next/server";
import { createAiClient, type SearchSettings } from "@/lib/ai";
import { getUsageStore } from "@/lib/ai-usage";
import type { Via } from "./address";
import { claudeParser, fakeParser, PROMPT_VERSION } from "./ai-parser";
import type { FallbackReason } from "./answer";
import { emptyFilters, isEmpty, sanitizeFilters, type SearchFilters, type SearchVocab } from "./filters";
import { isPlainWords, parseKeywords } from "./keyword-parser";
import { normalizeRequest } from "./normalize";
import { cacheKey, getSearchStore } from "./store";

/*
 * Interpreting a request (add-prompt-search design.md Decision 7), guards in order: plain words, AI off, the cache,
 * the visitor's limit and the daily caps each answer without a call. Whatever goes wrong, the request is still read
 * by keyword, and nothing here throws.
 */

export type Interpretation = {
    filters: SearchFilters;
    via: Via;
    /** Set for a plain-word search, which the answer quotes back. */
    plainWords?: string;
    /** Set when the AI was expected but not used: the answer says these are plain matches. */
    fallback?: FallbackReason;
    /** The AI's checked restatement, for this response only: it's never stored. */
    restatement?: string | null;
};

export type InterpretContext = {
    vocab: SearchVocab;
    /** Every word search knows (`knownWords`), for spotting plain words. */
    known: Set<string>;
    settings: SearchSettings;
    apiKey: string | undefined;
    /** Whether the visitor limits hold here (`limitsHold`). */
    limited: boolean;
    /** Who's asking (`visitorHash`), for their limit. */
    visitor: string;
};

/**
 * Whether the visitor limits would hold. A Vercel deployment runs many instances, so it needs the shared database to
 * count in and a salt they all hash with.
 */
export const limitsHold = (settings: Pick<SearchSettings, "ipSalt">, env = process.env) =>
    !env.VERCEL || Boolean(env.DATABASE_URL && settings.ipSalt);

/** Whether AI search is off here: turned off, no key, or no way to hold the limits. */
export const aiSearchOff = (ctx: Pick<InterpretContext, "settings" | "apiKey" | "limited">) =>
    ctx.settings.mode === "off" || (ctx.settings.mode === "on" && !ctx.apiKey) || !ctx.limited;

/** Logs a store's failure without what it was asked: a failed query's message can hold its parameters. */
const logFailure = (what: string, error: unknown) =>
    console.error(`search: ${what} failed (${error instanceof Error ? error.name : "unknown error"})`);

/** Runs once the response has been sent. A failure is only logged. */
const later = (what: string, task: () => Promise<void>) =>
    after(() => task().catch((error: unknown) => logFailure(what, error)));

/** Why this read can't be made, or null when it's within the visitor's limit and the day's caps, and now counted. */
const refusal = async ({ settings, visitor }: InterpretContext): Promise<FallbackReason | null> => {
    try {
        const limits = { perMinute: settings.ratePerMinute, perDay: settings.ratePerDay };
        if (!(await (await getSearchStore()).allow(visitor, limits))) return "busy";
        const usage = await getUsageStore();
        if ((await usage.totals("search")).costMicroUsd >= settings.dailyBudgetUsd * 1_000_000) return "down";
        // Counted before it's compared, so searches at the same moment can't all pass.
        return (await usage.reserve("search")).requests > settings.dailyRequests ? "down" : null;
    } catch (error) {
        // Without the counts nothing would bound the spend.
        logFailure("counting AI reads", error);
        return "down";
    }
};

export const interpretRequest = async (q: string, ctx: InterpretContext): Promise<Interpretation> => {
    const { vocab, settings } = ctx;
    const request = normalizeRequest(q);
    if (!request) return { filters: emptyFilters(), via: "kw" };
    const byKeyword = (fallback?: FallbackReason): Interpretation => ({
        filters: parseKeywords(request, vocab),
        via: "kw",
        ...(fallback && { fallback }),
    });
    if (isPlainWords(request, ctx.known)) return { ...byKeyword(), plainWords: request };
    if (aiSearchOff(ctx)) return byKeyword();

    const fake = settings.mode === "fake";
    const key = cacheKey(request, vocab, settings.model, PROMPT_VERSION);
    let parser = fakeParser;
    if (!fake) {
        later("deleting expired searches", async () => (await getSearchStore()).cleanUp());
        try {
            const cached = await (await getSearchStore()).cached(key);
            if (cached) return { filters: sanitizeFilters(cached, vocab), via: "cache" };
        } catch (error) {
            logFailure("reading the cache", error);
        }
        const refused = await refusal(ctx);
        if (refused) return byKeyword(refused);
        const client = createAiClient(ctx.apiKey);
        if (!client) return byKeyword("down");
        parser = claudeParser(client, settings, (usage) =>
            later("recording AI use", async () => (await getUsageStore()).record("search", settings.model, usage)),
        );
    }

    const read = await parser(request, vocab);
    if (!read.ok) {
        console.error(`search: ${settings.model} couldn't read a request: ${read.reason}`);
        return byKeyword("down");
    }
    const { filters, understood, restatement } = read.value;
    // The AI answered, the request just wasn't about food, so there's nothing to excuse.
    if (!understood && isEmpty(filters)) return byKeyword();
    if (!fake) later("caching a read", async () => (await getSearchStore()).remember(key, filters));
    return { filters, via: "ai", restatement };
};
