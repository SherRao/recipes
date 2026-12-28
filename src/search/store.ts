import { createHash, createHmac, randomBytes } from "node:crypto";
import { and, eq, gt, lte, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { searchCache, searchLimits } from "@/db/schema";
import type { SearchFilters, SearchVocab } from "./filters";

/*
 * What AI search remembers (add-prompt-search design.md Decisions 7 and 8): the filters an earlier request was read
 * as, under a one-way key, and how often each visitor asked, under a salted hash. Never what was typed, the AI's
 * words or an address. Postgres when DATABASE_URL is set, so every server instance shares it; in memory otherwise.
 */

/** How long a read is reused, in milliseconds. */
export const CACHE_FOR = 30 * 24 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

export type Limits = { perMinute: number; perDay: number };

export interface SearchStore {
    /** The filters kept under a key, or null. They were checked when kept, but against the vocabulary of then. */
    cached(key: string, at?: Date): Promise<unknown>;
    remember(key: string, filters: SearchFilters, at?: Date): Promise<void>;
    /**
     * Counts one AI read for the visitor and says whether it's within the limits. One refused for the minute doesn't
     * count toward the day.
     */
    allow(visitor: string, limits: Limits, at?: Date): Promise<boolean>;
    /** Deletes everything that has expired. */
    cleanUp(at?: Date): Promise<void>;
}

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/**
 * The cache key for a normalized request: the same words mean something else once the categories, scales, model or
 * prompt change.
 */
export const cacheKey = (request: string, vocab: SearchVocab, model: string, promptVersion: number) =>
    sha256(JSON.stringify([request, sha256(JSON.stringify(vocab)), model, promptVersion]));

// Without SEARCH_IP_SALT (never on Vercel, where AI search is then off), hashes only match within this process.
let processSalt: string | undefined;
const saltForNow = () => (processSalt ??= randomBytes(32).toString("hex"));

/**
 * Who's asking, for the limits: a salted hash of the first `x-forwarded-for` address and the UTC date, so a visitor
 * can't be followed from one day to the next. Requests without an address share one.
 */
export const visitorHash = (forwardedFor: string | null | undefined, salt = saltForNow(), at = new Date()) => {
    const address = forwardedFor?.split(",")[0].trim() || "unknown";
    return createHmac("sha256", salt)
        .update(`${at.toISOString().slice(0, 10)} ${address}`)
        .digest("hex");
};

/** The visitor's minute and day, each with when it's over. */
const buckets = (visitor: string, at: Date) => {
    const digits = at.toISOString().replace(/\D/g, "");
    const endOf = (length: number) => new Date((Math.floor(at.getTime() / length) + 1) * length);
    return {
        minute: { bucket: `m:${visitor}:${digits.slice(0, 12)}`, expiresAt: endOf(MINUTE) },
        day: { bucket: `d:${visitor}:${digits.slice(0, 8)}`, expiresAt: endOf(DAY) },
    };
};
type Bucket = ReturnType<typeof buckets>["minute"];

const allowWith =
    (count: (bucket: Bucket) => Promise<number>): SearchStore["allow"] =>
    async (visitor, { perMinute, perDay }, at = new Date()) => {
        const { minute, day } = buckets(visitor, at);
        return (await count(minute)) <= perMinute && (await count(day)) <= perDay;
    };

export const createMemorySearchStore = (): SearchStore => {
    const cache = new Map<string, { filters: string; expiresAt: Date }>();
    const counts = new Map<string, { count: number; expiresAt: Date }>();
    return {
        cached: async (key, at = new Date()) => {
            const row = cache.get(key);
            return row && row.expiresAt > at ? JSON.parse(row.filters) : null;
        },
        remember: async (key, filters, at = new Date()) => {
            cache.set(key, { filters: JSON.stringify(filters), expiresAt: new Date(at.getTime() + CACHE_FOR) });
        },
        allow: allowWith(async ({ bucket, expiresAt }) => {
            const count = (counts.get(bucket)?.count ?? 0) + 1;
            counts.set(bucket, { count, expiresAt });
            return count;
        }),
        cleanUp: async (at = new Date()) => {
            for (const rows of [cache, counts]) {
                for (const [key, { expiresAt }] of rows) if (expiresAt <= at) rows.delete(key);
            }
        },
    };
};

// Any Postgres driver works: Neon in production, PGlite in the unit tests.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = PgDatabase<PgQueryResultHKT, any>;

export const createDbSearchStore = (db: Db): SearchStore => ({
    cached: async (key, at = new Date()) => {
        const [row] = await db
            .select({ filters: searchCache.filters })
            .from(searchCache)
            .where(and(eq(searchCache.key, key), gt(searchCache.expiresAt, at)));
        return row?.filters ?? null;
    },
    remember: async (key, filters, at = new Date()) => {
        const row = { filters, createdAt: at, expiresAt: new Date(at.getTime() + CACHE_FOR) };
        await db
            .insert(searchCache)
            .values({ key, ...row })
            .onConflictDoUpdate({ target: searchCache.key, set: row });
    },
    allow: allowWith(async ({ bucket, expiresAt }) => {
        const [row] = await db
            .insert(searchLimits)
            .values({ bucket, count: 1, expiresAt })
            .onConflictDoUpdate({ target: searchLimits.bucket, set: { count: sql`${searchLimits.count} + 1` } })
            .returning({ count: searchLimits.count });
        return row.count;
    }),
    cleanUp: async (at = new Date()) => {
        await db.delete(searchCache).where(lte(searchCache.expiresAt, at));
        await db.delete(searchLimits).where(lte(searchLimits.expiresAt, at));
    },
});

// One store per server process, shared by every bundle, like the content repository.
const store = globalThis as typeof globalThis & { __searchStore?: Promise<SearchStore> };

/** The process's search store: Postgres when DATABASE_URL is set, in memory otherwise. */
export const getSearchStore = (): Promise<SearchStore> => {
    store.__searchStore ??= process.env.DATABASE_URL
        ? import("@/db/repository").then((m) => createDbSearchStore(m.getDb()))
        : Promise.resolve(createMemorySearchStore());
    return store.__searchStore;
};

/** Swaps the process's store. For tests only. */
export const setSearchStore = (next: SearchStore | undefined) => {
    store.__searchStore = next && Promise.resolve(next);
};
