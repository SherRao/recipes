import { and, eq, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { aiUsage } from "@/db/schema";
import { costOf, type TokenUsage } from "./ai";

/*
 * AI use per UTC day and purpose (add-prompt-search design.md Decision 7): a request is reserved before a call, so
 * the daily caps hold even while calls are in flight, and the call's tokens and cost are added after it answers.
 * Postgres when DATABASE_URL is set, so every server instance shares the counts; in memory otherwise.
 */

export type Purpose = "search" | "estimates";

export type UsageTotals = {
    requests: number;
    inputTokens: number;
    cacheWriteTokens: number;
    cacheReadTokens: number;
    outputTokens: number;
    costMicroUsd: number;
};

export interface UsageStore {
    /** Counts one request for the purpose on `at`'s UTC day, and returns that day's totals including it. */
    reserve(purpose: Purpose, at?: Date): Promise<UsageTotals>;
    /** Adds a call's tokens and cost to the purpose on `at`'s UTC day. */
    record(purpose: Purpose, model: string, usage: TokenUsage, at?: Date): Promise<void>;
    /** The totals for the purpose on `at`'s UTC day (zeros if nothing was used). */
    totals(purpose: Purpose, at?: Date): Promise<UsageTotals>;
}

/** The UTC date, `yyyy-mm-dd`. */
export const utcDay = (at: Date) => at.toISOString().slice(0, 10);

const ZERO: UsageTotals = {
    requests: 0,
    inputTokens: 0,
    cacheWriteTokens: 0,
    cacheReadTokens: 0,
    outputTokens: 0,
    costMicroUsd: 0,
};

/** A call's usage as amounts to add to the totals. */
const amounts = (model: string, usage: TokenUsage) => ({
    inputTokens: usage.input_tokens,
    cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
    cacheReadTokens: usage.cache_read_input_tokens ?? 0,
    outputTokens: usage.output_tokens,
    costMicroUsd: costOf(model, usage),
});

export const createMemoryUsageStore = (): UsageStore => {
    const rows = new Map<string, UsageTotals>();
    const row = (purpose: Purpose, at: Date) => {
        const key = `${utcDay(at)}:${purpose}`;
        if (!rows.has(key)) rows.set(key, { ...ZERO });
        return rows.get(key)!;
    };
    return {
        reserve: async (purpose, at = new Date()) => {
            const r = row(purpose, at);
            r.requests += 1;
            return { ...r };
        },
        record: async (purpose, model, usage, at = new Date()) => {
            const r = row(purpose, at);
            for (const [field, value] of Object.entries(amounts(model, usage))) {
                r[field as keyof UsageTotals] += value;
            }
        },
        totals: async (purpose, at = new Date()) => ({ ...(rows.get(`${utcDay(at)}:${purpose}`) ?? ZERO) }),
    };
};

// Any Postgres driver works: Neon in production, PGlite in the unit tests.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = PgDatabase<PgQueryResultHKT, any>;

const totalsColumns = {
    requests: aiUsage.requests,
    inputTokens: aiUsage.inputTokens,
    cacheWriteTokens: aiUsage.cacheWriteTokens,
    cacheReadTokens: aiUsage.cacheReadTokens,
    outputTokens: aiUsage.outputTokens,
    costMicroUsd: aiUsage.costMicroUsd,
};

export const createDbUsageStore = (db: Db): UsageStore => ({
    reserve: async (purpose, at = new Date()) => {
        const [row] = await db
            .insert(aiUsage)
            .values({ day: utcDay(at), purpose, requests: 1 })
            .onConflictDoUpdate({
                target: [aiUsage.day, aiUsage.purpose],
                set: { requests: sql`${aiUsage.requests} + 1` },
            })
            .returning(totalsColumns);
        return row;
    },
    record: async (purpose, model, usage, at = new Date()) => {
        const add = amounts(model, usage);
        await db
            .insert(aiUsage)
            .values({ day: utcDay(at), purpose, ...add })
            .onConflictDoUpdate({
                target: [aiUsage.day, aiUsage.purpose],
                set: {
                    inputTokens: sql`${aiUsage.inputTokens} + ${add.inputTokens}`,
                    cacheWriteTokens: sql`${aiUsage.cacheWriteTokens} + ${add.cacheWriteTokens}`,
                    cacheReadTokens: sql`${aiUsage.cacheReadTokens} + ${add.cacheReadTokens}`,
                    outputTokens: sql`${aiUsage.outputTokens} + ${add.outputTokens}`,
                    costMicroUsd: sql`${aiUsage.costMicroUsd} + ${add.costMicroUsd}`,
                },
            });
    },
    totals: async (purpose, at = new Date()) => {
        const [row] = await db
            .select(totalsColumns)
            .from(aiUsage)
            .where(and(eq(aiUsage.day, utcDay(at)), eq(aiUsage.purpose, purpose)));
        return row ?? { ...ZERO };
    },
});

// One store per server process, shared by every bundle, like the content repository.
const store = globalThis as typeof globalThis & { __usageStore?: Promise<UsageStore> };

/** The process's usage store: Postgres when DATABASE_URL is set, in memory otherwise. */
export const getUsageStore = (): Promise<UsageStore> => {
    store.__usageStore ??= process.env.DATABASE_URL
        ? import("@/db/repository").then((m) => createDbUsageStore(m.getDb()))
        : Promise.resolve(createMemoryUsageStore());
    return store.__usageStore;
};

/** Swaps the process's store. For tests only. */
export const setUsageStore = (next: UsageStore | undefined) => {
    store.__usageStore = next && Promise.resolve(next);
};
