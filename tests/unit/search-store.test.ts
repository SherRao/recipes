import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { fixtures } from "@/content/seed";
import { searchCache, searchLimits } from "@/db/schema";
import { buildVocab, emptyFilters } from "@/search/filters";
import { cacheKey, createDbSearchStore, createMemorySearchStore, visitorHash, type SearchStore } from "@/search/store";

const MIGRATIONS = path.join(import.meta.dirname, "../../drizzle");

const freshDb = async () => {
    const db = drizzle({ client: new PGlite() });
    await migrate(db, { migrationsFolder: MIGRATIONS });
    return db;
};

const implementations: [string, () => Promise<SearchStore>][] = [
    ["memory", async () => createMemorySearchStore()],
    ["database (PGlite)", async () => createDbSearchStore(await freshDb())],
];

const vocab = buildVocab(fixtures.categories.categories, fixtures.scales.scales);
const filters = { ...emptyFilters(), categories: ["bougie"], maxTotalMinutes: 30 };
const at = (iso: string) => new Date(iso);
const noon = at("2026-12-02T12:00:10Z");
const limits = { perMinute: 2, perDay: 3 };

describe.each(implementations)("search store: %s", (_, create) => {
    let store: SearchStore;
    beforeEach(async () => {
        store = await create();
    });

    it("gives back the filters alone for 30 days", async () => {
        expect(await store.cached("k", noon)).toBeNull();
        await store.remember("k", filters, noon);
        expect(await store.cached("k", noon)).toEqual(filters);
        expect(await store.cached("k", at("2027-01-01T12:00:00Z"))).toEqual(filters);
        expect(await store.cached("k", at("2027-01-01T12:00:10Z"))).toBeNull();
    });

    it("starts the 30 days again when a request is read again", async () => {
        await store.remember("k", emptyFilters(), noon);
        await store.remember("k", filters, at("2027-01-05T00:00:00Z"));
        expect(await store.cached("k", at("2027-01-20T00:00:00Z"))).toEqual(filters);
    });

    it("allows a visitor so many a minute, without counting the refused ones toward the day", async () => {
        expect(await store.allow("a", limits, noon)).toBe(true);
        expect(await store.allow("a", limits, noon)).toBe(true);
        for (let i = 0; i < 5; i++) expect(await store.allow("a", limits, noon)).toBe(false);
        expect(await store.allow("b", limits, noon)).toBe(true);
        expect(await store.allow("a", limits, at("2026-12-02T12:01:00Z"))).toBe(true);
    });

    it("allows a visitor so many a UTC day", async () => {
        for (const minute of ["12:01", "12:02", "12:03"]) {
            expect(await store.allow("a", limits, at(`2026-12-02T${minute}:00Z`))).toBe(true);
        }
        expect(await store.allow("a", limits, at("2026-12-02T23:59:59Z"))).toBe(false);
        expect(await store.allow("a", limits, at("2026-12-03T00:00:00Z"))).toBe(true);
    });

    it("counts searches made at the same moment one by one", async () => {
        const allowed = await Promise.all(Array.from({ length: 6 }, () => store.allow("a", limits, noon)));
        expect(allowed.filter(Boolean)).toHaveLength(2);
    });
});

describe("the database's rows", () => {
    it("are gone once expired: counts by the end of their day, reads after 30", async () => {
        const db = await freshDb();
        const store = createDbSearchStore(db);
        await store.remember("k", filters, noon);
        await store.allow("a", limits, noon);
        expect(await db.select().from(searchLimits)).toHaveLength(2);

        await store.cleanUp(at("2026-12-02T12:01:00Z"));
        expect((await db.select().from(searchLimits)).map((r) => r.bucket)).toEqual(["d:a:20261202"]);
        await store.cleanUp(at("2026-12-03T00:00:00Z"));
        expect(await db.select().from(searchLimits)).toEqual([]);
        expect(await db.select().from(searchCache)).toHaveLength(1);
        await store.cleanUp(at("2027-01-02T00:00:00Z"));
        expect(await db.select().from(searchCache)).toEqual([]);
    });

    it("never hold the request or the visitor's address", async () => {
        const db = await freshDb();
        const store = createDbSearchStore(db);
        await store.remember(cacheKey("bougie in 30 mins", vocab, "claude-haiku-5-5", 1), filters, noon);
        await store.allow(visitorHash("203.0.113.7", "salt", noon), limits, noon);
        const rows = JSON.stringify([await db.select().from(searchCache), await db.select().from(searchLimits)]);
        expect(rows).not.toContain("30 mins");
        expect(rows).not.toContain("203.0.113.7");
    });
});

describe("cacheKey", () => {
    const key = cacheKey("bougie in 30 mins", vocab, "claude-haiku-5-5", 1);

    it("is the same for the same request, and says nothing about it", () => {
        expect(cacheKey("bougie in 30 mins", structuredClone(vocab), "claude-haiku-5-5", 1)).toBe(key);
        expect(key).toMatch(/^[0-9a-f]{64}$/);
    });

    it("changes with the request, the categories, the scales, the model and the prompt", () => {
        const blurb = {
            ...vocab,
            categories: [{ ...vocab.categories[0], blurb: "new" }, ...vocab.categories.slice(1)],
        };
        const others = [
            cacheKey("bougie in 40 mins", vocab, "claude-haiku-5-5", 1),
            cacheKey("bougie in 30 mins", blurb, "claude-haiku-5-5", 1),
            cacheKey("bougie in 30 mins", { ...vocab, scales: vocab.scales.slice(1) }, "claude-haiku-5-5", 1),
            cacheKey("bougie in 30 mins", vocab, "claude-opus-5-5", 1),
            cacheKey("bougie in 30 mins", vocab, "claude-haiku-5-5", 2),
        ];
        expect(new Set([key, ...others]).size).toBe(6);
    });
});

describe("visitorHash", () => {
    const hash = (forwarded: string | null, salt = "salt", when = noon) => visitorHash(forwarded, salt, when);

    it("goes by the first forwarded address, the salt and the UTC date", () => {
        expect(hash("203.0.113.7, 10.0.0.1")).toBe(hash("203.0.113.7"));
        const others = [
            hash("203.0.113.8"),
            hash("203.0.113.7", "other"),
            hash("203.0.113.7", "salt", at("2026-12-03T00:00:00Z")),
        ];
        expect(new Set([hash("203.0.113.7"), ...others]).size).toBe(4);
    });

    it("is one value for every request without an address", () => {
        expect(hash(null)).toBe(hash(""));
        expect(hash(null)).toMatch(/^[0-9a-f]{64}$/);
    });

    it("still hashes with a secret when no salt is set", () => {
        expect(visitorHash("203.0.113.7", undefined, noon)).toBe(visitorHash("203.0.113.7", undefined, noon));
        expect(visitorHash("203.0.113.7", undefined, noon)).not.toBe(hash("203.0.113.7", ""));
    });
});
