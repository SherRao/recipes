import { bigint, date, index, integer, jsonb, pgTable, primaryKey, serial, text, timestamp } from "drizzle-orm/pg-core";

/** The current content: one validated JSON document per section (site, categories, scales, recipes, meals). */
export const contentSections = pgTable("content_sections", {
    key: text("key").primaryKey(),
    data: jsonb("data").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Append-only history: every save records the section's previous document here. */
export const contentRevisions = pgTable(
    "content_revisions",
    {
        id: serial("id").primaryKey(),
        key: text("key").notNull(),
        data: jsonb("data").notNull(),
        createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [index("content_revisions_key_created_at_idx").on(t.key, t.createdAt)],
);

/*
 * Search and estimates (add-prompt-search design.md Decisions 7 and 9). None of these hold request text, an AI-written
 * restatement or a raw visitor address.
 */

/** Interpreted requests: a one-way key (request, vocabulary, model, prompt version) and the filters only. */
export const searchCache = pgTable(
    "search_cache",
    {
        key: text("key").primaryKey(),
        filters: jsonb("filters").notNull(),
        createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
        expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    },
    (t) => [index("search_cache_expires_at_idx").on(t.expiresAt)],
);

/** Per-visitor AI search counts, `m:<visitor hash>:<yyyymmddhhmm>` and `d:<visitor hash>:<yyyymmdd>`. */
export const searchLimits = pgTable(
    "search_limits",
    {
        bucket: text("bucket").primaryKey(),
        count: integer("count").notNull(),
        expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    },
    (t) => [index("search_limits_expires_at_idx").on(t.expiresAt)],
);

/** AI calls per UTC day and purpose (`search`, `estimates`), with their tokens and estimated cost. */
export const aiUsage = pgTable(
    "ai_usage",
    {
        day: date("day", { mode: "string" }).notNull(),
        purpose: text("purpose").notNull(),
        requests: integer("requests").notNull().default(0),
        inputTokens: bigint("input_tokens", { mode: "number" }).notNull().default(0),
        cacheWriteTokens: bigint("cache_write_tokens", { mode: "number" }).notNull().default(0),
        cacheReadTokens: bigint("cache_read_tokens", { mode: "number" }).notNull().default(0),
        outputTokens: bigint("output_tokens", { mode: "number" }).notNull().default(0),
        costMicroUsd: bigint("cost_micro_usd", { mode: "number" }).notNull().default(0),
    },
    (t) => [primaryKey({ columns: [t.day, t.purpose] })],
);

/** Estimated details per recipe, tied to the fingerprint of the recipe they were made from. */
export const detailEstimates = pgTable("detail_estimates", {
    recipe: text("recipe").primaryKey(),
    fingerprint: text("fingerprint").notNull(),
    model: text("model").notNull(),
    values: jsonb("values").notNull(),
    /** `ok` or `failed`. */
    status: text("status").notNull(),
    attempts: integer("attempts").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
