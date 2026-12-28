import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { cacheTag } from "next/cache";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFixturesRepository, setRepository } from "@/content/repository";
import { fixtures } from "@/content/seed";
import type { Recipe } from "@/content/types";
import { getEstimates } from "@/estimates";
import { fingerprint } from "@/estimates/fingerprint";
import {
    createDbEstimatesStore,
    createMemoryEstimatesStore,
    currentEstimates,
    seedEstimates,
    setEstimatesStore,
    type EstimateRow,
    type EstimatesStore,
} from "@/estimates/store";
import { getSearchIndex } from "@/search/search-index";

const MIGRATIONS = path.join(import.meta.dirname, "../../drizzle");
const { recipes } = fixtures.recipes;
const mapo = recipes.find((r) => r.slug === "mapo-tofu")!;
const rice = recipes.find((r) => r.slug === "plain-steamed-rice")!;

describe("fingerprint", () => {
    const changed = (edit: (r: Recipe) => void, from = mapo) => {
        const r = structuredClone(from);
        edit(r);
        return fingerprint(r) !== fingerprint(from);
    };

    it.each<[string, (r: Recipe) => void]>([
        ["a step", (r) => (r.steps[0].text += " Slowly.")],
        ["an ingredient", (r) => (r.ingredients[0].quantity = 99)],
        ["the story", (r) => (r.story += " again")],
        ["an owner detail", (r) => (r.details.totalMinutes = 5)],
        ["an override", (r) => (r.overrides[0].cost = 3)],
    ])("changes with %s", (_, edit) => {
        expect(changed(edit)).toBe(true);
    });

    it("stays the same when the photo or categories change", () => {
        expect(changed((r) => (r.photo = { src: "/fixtures/other.webp", alt: "Other" }))).toBe(false);
        expect(changed((r) => ((r.category = "bougie"), (r.alsoIn = [])))).toBe(false);
    });

    it("doesn't depend on the order of keys, which the database doesn't keep", () => {
        const reversed = Object.fromEntries(Object.entries(mapo).reverse()) as Recipe;
        expect(fingerprint(reversed)).toBe(fingerprint(mapo));
        expect(changed((r) => (r.details = { ...r.details, holdsHours: undefined }))).toBe(false);
    });
});

const row = (recipe: Recipe, over: Partial<EstimateRow> = {}): EstimateRow => ({
    recipe: recipe.slug,
    fingerprint: fingerprint(recipe),
    model: "claude-opus-5-5",
    values: { totalMinutes: 25, travelsWell: true, holdsHours: 1.5 },
    status: "ok",
    attempts: 0,
    updatedAt: new Date("2026-12-27T12:00:00Z"),
    ...over,
});

const implementations: [string, () => Promise<EstimatesStore>][] = [
    ["memory", async () => createMemoryEstimatesStore()],
    [
        "database (PGlite)",
        async () => {
            const db = drizzle({ client: new PGlite() });
            await migrate(db, { migrationsFolder: MIGRATIONS });
            return createDbEstimatesStore(db);
        },
    ],
];

describe.each(implementations)("estimates store: %s", (_, create) => {
    it("keeps one row per recipe, replaced whole", async () => {
        const store = await create();
        expect(await store.all()).toEqual([]);
        await store.put(row(rice));
        await store.put(row(mapo));
        expect(await store.all()).toEqual(expect.arrayContaining([row(rice), row(mapo)]));
        const failed = row(rice, { fingerprint: "other", status: "failed", attempts: 2, values: {} });
        await store.put(failed);
        expect(await store.all()).toHaveLength(2);
        expect((await store.all()).find((r) => r.recipe === rice.slug)).toEqual(failed);
    });
});

describe("current estimates", () => {
    it("leave out stale rows, failed ones and removed recipes'", () => {
        const removed = { ...rice, slug: "gone" };
        expect(currentEstimates([row(rice), row(removed)], recipes)).toEqual({ [rice.slug]: row(rice).values });
        expect(currentEstimates([row(rice, { fingerprint: "old" })], recipes)).toEqual({});
        expect(currentEstimates([row(rice, { status: "failed" })], recipes)).toEqual({});
    });

    it("include every seed estimate", () => {
        const seeds = seedEstimates();
        expect(seeds.length).toBeGreaterThanOrEqual(2);
        expect(Object.keys(currentEstimates(seeds, recipes))).toHaveLength(seeds.length);
        expect(currentEstimates(seeds, recipes)[rice.slug].totalMinutes).toBe(25);
        // Each fills blanks only.
        for (const seed of seeds) {
            const { details } = recipes.find((r) => r.slug === seed.recipe)!;
            for (const field of Object.keys(seed.values)) expect(details).not.toHaveProperty(field);
        }
    });
});

describe("getEstimates", () => {
    afterEach(() => {
        setRepository(undefined);
        setEstimatesStore(undefined);
        vi.restoreAllMocks();
    });

    it("reads the seeds with the fixtures, tagged estimates and recipes", async () => {
        setRepository(createFixturesRepository());
        expect((await getEstimates())[rice.slug]).toEqual({ totalMinutes: 25 });
        expect(cacheTag).toHaveBeenCalledWith("estimates", "content:recipes");
    });

    it("reads as none when the store fails", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        setRepository(createFixturesRepository());
        setEstimatesStore({
            all: async () => Promise.reject(new Error('relation "detail_estimates" does not exist')),
            put: async () => {},
        });
        expect(await getEstimates()).toEqual({});
        expect(error).toHaveBeenCalledOnce();
    });

    it("reaches the search index once one is stored", async () => {
        setRepository(createFixturesRepository());
        const store = createMemoryEstimatesStore();
        setEstimatesStore(store);
        const indexed = async () => (await getSearchIndex()).find((e) => e.slug === rice.slug)!.combinations[0];
        expect((await indexed()).estimated).toEqual([]);
        await store.put(row(rice));
        expect(await indexed()).toMatchObject({
            details: { totalMinutes: 25 },
            estimated: ["totalMinutes", "travelsWell", "holdsHours"],
        });
        expect(cacheTag).toHaveBeenCalledWith(
            "content:recipes",
            "content:meals",
            "content:categories",
            "content:scales",
            "estimates",
        );
    });
});
