import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { createDbUsageStore, createMemoryUsageStore, utcDay, type UsageStore } from "@/lib/ai-usage";

const MIGRATIONS = path.join(import.meta.dirname, "../../drizzle");

const dbStore = async () => {
    const db = drizzle({ client: new PGlite() });
    await migrate(db, { migrationsFolder: MIGRATIONS });
    return createDbUsageStore(db);
};

const implementations: [string, () => Promise<UsageStore>][] = [
    ["memory", async () => createMemoryUsageStore()],
    ["database (PGlite)", dbStore],
];

const usage = {
    input_tokens: 1_000,
    cache_creation_input_tokens: 2_000,
    cache_read_input_tokens: 0,
    output_tokens: 300,
};
const noon = new Date("2026-12-02T12:00:00Z");

describe("utcDay", () => {
    it("is the UTC date, whatever the local time zone", () => {
        expect(utcDay(new Date("2026-12-02T23:59:59.999Z"))).toBe("2026-12-02");
        expect(utcDay(new Date("2026-12-03T00:00:00Z"))).toBe("2026-12-03");
    });
});

describe.each(implementations)("usage store: %s", (_, create) => {
    let store: UsageStore;
    beforeEach(async () => {
        store = await create();
    });

    it("reads zeros for a day with no use", async () => {
        expect(await store.totals("search", noon)).toEqual({
            requests: 0,
            inputTokens: 0,
            cacheWriteTokens: 0,
            cacheReadTokens: 0,
            outputTokens: 0,
            costMicroUsd: 0,
        });
    });

    it("counts each reserved request and returns the day's totals with it", async () => {
        expect((await store.reserve("search", noon)).requests).toBe(1);
        expect((await store.reserve("search", noon)).requests).toBe(2);
        expect((await store.totals("search", noon)).requests).toBe(2);
    });

    it("adds each call's tokens and cost without counting another request", async () => {
        await store.reserve("search", noon);
        await store.record("search", "claude-opus-5-5", usage, noon);
        await store.record("search", "claude-opus-5-5", usage, noon);
        expect(await store.totals("search", noon)).toEqual({
            requests: 1,
            inputTokens: 2_000,
            cacheWriteTokens: 4_000,
            cacheReadTokens: 0,
            outputTokens: 600,
            // 1000 × 4 + 2000 × 5 + 300 × 20 = 20000 µ$ a call.
            costMicroUsd: 40_000,
        });
    });

    it("keeps search and estimates apart", async () => {
        await store.reserve("search", noon);
        await store.record("estimates", "claude-haiku-5-5", usage, noon);
        expect((await store.totals("search", noon)).costMicroUsd).toBe(0);
        expect((await store.totals("estimates", noon)).requests).toBe(0);
        expect((await store.totals("estimates", noon)).outputTokens).toBe(300);
    });

    it("starts a new day at midnight UTC", async () => {
        const late = new Date("2026-12-02T23:59:59Z");
        const early = new Date("2026-12-03T00:00:01Z");
        await store.reserve("search", late);
        await store.record("search", "claude-opus-5-5", usage, late);
        expect(await store.totals("search", early)).toMatchObject({ requests: 0, costMicroUsd: 0 });
        expect((await store.reserve("search", early)).requests).toBe(1);
        expect(await store.totals("search", late)).toMatchObject({ requests: 1, costMicroUsd: 20_000 });
    });
});
