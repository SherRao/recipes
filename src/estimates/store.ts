import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { z } from "zod";
import { contentSource } from "@/content/repository";
import { fixtures } from "@/content/seed";
import seeds from "@/content/seed/estimates.json";
import type { Recipe } from "@/content/types";
import { detailEstimates } from "@/db/schema";
import type { Estimate, Estimates } from "./effective";
import { fingerprint } from "./fingerprint";

/*
 * Where estimates are kept (add-prompt-search design.md Decision 9): beside the content they belong to, never in it,
 * so making one changes no section's version or history. One row per recipe, for the recipe as its fingerprint says.
 */

const minutes = z.number().int().min(1).max(2880).optional();

/** The values an estimate can hold, in the search filters' bounds. */
export const estimateSchema = z.object({
    totalMinutes: minutes,
    handsOnMinutes: minutes,
    cost: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    travelsWell: z.boolean().optional(),
    holdsHours: z.number().min(0.5).max(48).optional(),
});

export type EstimateRow = {
    /** The recipe's slug. */
    recipe: string;
    fingerprint: string;
    model: string;
    /** Empty for a failed one. */
    values: Estimate;
    status: "ok" | "failed";
    /** Failures in a row for this fingerprint. */
    attempts: number;
    updatedAt: Date;
};

export interface EstimatesStore {
    all(): Promise<EstimateRow[]>;
    /** Replaces the recipe's row. */
    put(row: EstimateRow): Promise<void>;
}

export const createMemoryEstimatesStore = (initial: EstimateRow[] = []): EstimatesStore => {
    const rows = new Map(initial.map((r) => [r.recipe, structuredClone(r)]));
    return {
        all: async () => structuredClone([...rows.values()]),
        put: async (row) => void rows.set(row.recipe, structuredClone(row)),
    };
};

// Any Postgres driver works: Neon in production, PGlite in the unit tests.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = PgDatabase<PgQueryResultHKT, any>;

export const createDbEstimatesStore = (db: Db): EstimatesStore => ({
    all: async () =>
        (await db.select().from(detailEstimates)).map((r) => ({
            ...r,
            values: estimateSchema.safeParse(r.values).data ?? {},
            status: r.status === "ok" ? "ok" : "failed",
        })),
    put: async (row) => {
        await db.insert(detailEstimates).values(row).onConflictDoUpdate({ target: detailEstimates.recipe, set: row });
    },
});

/** The fixtures' estimates, stamped with the fixture recipes as they are now, so editing one never outdates its own. */
export const seedEstimates = (recipes: Recipe[] = fixtures.recipes.recipes): EstimateRow[] =>
    Object.entries(seeds as Estimates).flatMap(([slug, values]) => {
        const recipe = recipes.find((r) => r.slug === slug);
        if (!recipe) return [];
        const row = {
            recipe: slug,
            fingerprint: fingerprint(recipe),
            model: "seed",
            values: estimateSchema.parse(values),
        };
        return [{ ...row, status: "ok" as const, attempts: 0, updatedAt: new Date(0) }];
    });

/** The estimates that are for the recipes as they are: made without failing, and with a matching fingerprint. */
export const currentEstimates = (rows: EstimateRow[], recipes: Recipe[]): Estimates => {
    const bySlug = new Map(rows.map((r) => [r.recipe, r]));
    return Object.fromEntries(
        recipes.flatMap((recipe) => {
            const row = bySlug.get(recipe.slug);
            return row?.status === "ok" && row.fingerprint === fingerprint(recipe) ? [[recipe.slug, row.values]] : [];
        }),
    );
};

// One store per server process, shared by every bundle, like the content repository.
const store = globalThis as typeof globalThis & { __estimatesStore?: Promise<EstimatesStore> };

/** The process's store: Postgres when the content is there, in memory with the fixtures. */
export const getEstimatesStore = (): Promise<EstimatesStore> => {
    store.__estimatesStore ??=
        contentSource() === "db"
            ? import("@/db/repository").then((m) => createDbEstimatesStore(m.getDb()))
            : Promise.resolve(createMemoryEstimatesStore(seedEstimates()));
    return store.__estimatesStore;
};

/** Swaps the process's store. For tests only. */
export const setEstimatesStore = (next: EstimatesStore | undefined) => {
    store.__estimatesStore = next && Promise.resolve(next);
};
