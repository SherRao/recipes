import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    createFixturesRepository,
    getRepository,
    RefusedSaveError,
    setRepository,
    StaleVersionError,
    type ContentRepository,
} from "@/content/repository";
import type { Content } from "@/content/schema";
import { fixtures } from "@/content/seed";
import { createDbRepository, getDb } from "@/db/repository";
import { restoreRevisionCore, saveSectionCore } from "@/lib/content-admin";

const ROOT = path.join(import.meta.dirname, "../..");
const MIGRATIONS = path.join(ROOT, "drizzle");

const withTagline = (tagline: string) => ({ ...fixtures.site, tagline });

/** A fresh Postgres (PGlite) with the real migrations applied. `log` sees every query. */
const freshDb = async (log?: (query: string) => void) => {
    const db = drizzle({ client: new PGlite(), logger: log && { logQuery: log } });
    await migrate(db, { migrationsFolder: MIGRATIONS });
    return db;
};

/** A fresh Postgres (PGlite) with the real migrations applied and the fixtures seeded. */
const dbRepository = async () => {
    const repo = createDbRepository(await freshDb());
    for (const [key, data] of Object.entries(fixtures)) await repo.save(key as keyof Content, data);
    return repo;
};

const implementations: [string, () => Promise<ContentRepository>][] = [
    ["fixtures", async () => createFixturesRepository()],
    ["database (PGlite)", dbRepository],
];

describe("the migrations", () => {
    it("apply to a fresh database and create the content, search and estimates tables", async () => {
        const client = new PGlite();
        await migrate(drizzle({ client }), { migrationsFolder: MIGRATIONS });
        const { rows } = await client.query<{ table_name: string }>(
            "select table_name from information_schema.tables where table_schema = 'public' order by table_name",
        );
        expect(rows.map((r) => r.table_name)).toEqual([
            "ai_usage",
            "content_revisions",
            "content_sections",
            "detail_estimates",
            "search_cache",
            "search_limits",
        ]);
    });

    it("give the search cache a key, filters and expiry only: no request text or restatement", async () => {
        const client = new PGlite();
        await migrate(drizzle({ client }), { migrationsFolder: MIGRATIONS });
        const { rows } = await client.query<{ column_name: string }>(
            "select column_name from information_schema.columns where table_name = 'search_cache' order by column_name",
        );
        expect(rows.map((r) => r.column_name)).toEqual(["created_at", "expires_at", "filters", "key"]);
    });
});

describe.each(implementations)("content repository: %s", (_, create) => {
    let repo: ContentRepository;
    beforeEach(async () => {
        repo = await create();
    });

    it("reads each section as stored", async () => {
        for (const [key, data] of Object.entries(fixtures)) {
            expect(await repo.get(key as keyof Content)).toEqual(data);
        }
    });

    it("a save replaces the section and records the previous version as a revision", async () => {
        const before = await repo.listRevisions("site");
        await repo.save("site", withTagline("first edit"));
        expect(await repo.get("site")).toEqual(withTagline("first edit"));
        const after = await repo.listRevisions("site");
        expect(after).toHaveLength(before.length + 1);
        expect(after[0]).toMatchObject({ key: "site", data: fixtures.site });
        expect(after[0].createdAt).toBeInstanceOf(Date);
        expect(await repo.listRevisions("recipes")).toEqual([]);
    });

    it("reads one revision by id, or null for an unknown id", async () => {
        await repo.save("site", withTagline("first edit"));
        await repo.save("site", withTagline("second edit"));
        const [latest] = await repo.listRevisions("site");
        expect(await repo.getRevision(latest.id)).toEqual(latest);
        expect(await repo.getRevision(9999)).toBeNull();
    });

    it("lists revisions a page at a time, newest first", async () => {
        for (const t of ["a", "b", "c", "d"]) await repo.save("site", withTagline(t));
        const all = await repo.listRevisions("site");
        const ids = (revisions: { id: number }[]) => revisions.map((r) => r.id);
        expect(ids(await repo.listRevisions("site", { limit: 2 }))).toEqual(ids(all.slice(0, 2)));
        expect(ids(await repo.listRevisions("site", { limit: 2, offset: 2 }))).toEqual(ids(all.slice(2, 4)));
        expect(await repo.listRevisions("site", { limit: 2, offset: all.length })).toEqual([]);
    });

    it("a save based on the current version goes through and returns the next one", async () => {
        const { version } = (await repo.getVersioned("site"))!;
        const next = await repo.save("site", withTagline("first edit"), version);
        expect(next).not.toBe(version);
        expect(await repo.getVersioned("site")).toEqual({ data: withTagline("first edit"), version: next });
        expect(await repo.save("site", withTagline("second edit"), next)).not.toBe(next);
    });

    it("a stale save throws and changes nothing", async () => {
        const { version } = (await repo.getVersioned("site"))!;
        await repo.save("site", withTagline("first edit"), version);
        const revisions = await repo.listRevisions("site");
        await expect(repo.save("site", withTagline("stale edit"), version)).rejects.toBeInstanceOf(StaleVersionError);
        await expect(repo.save("site", withTagline("stale edit"), null)).rejects.toBeInstanceOf(StaleVersionError);
        expect(await repo.get("site")).toEqual(withTagline("first edit"));
        expect(await repo.listRevisions("site")).toEqual(revisions);
    });

    it("a save whose check refuses it writes nothing, and the check reads the other sections as stored", async () => {
        const seen: unknown[] = [];
        const check = vi.fn(async (read: (key: keyof Content) => Promise<unknown>) => {
            seen.push(await read("scales"), await read("site"));
            return { message: "no", fieldErrors: [{ path: "x", message: "no" }] };
        });
        await expect(repo.save("site", withTagline("refused"), undefined, check)).rejects.toBeInstanceOf(
            RefusedSaveError,
        );
        expect(check).toHaveBeenCalledOnce();
        // The section being saved still reads as it was.
        expect(seen).toEqual([fixtures.scales, fixtures.site]);
        expect(await repo.get("site")).toEqual(fixtures.site);
        expect(await repo.listRevisions("site")).toEqual([]);
    });

    it("runs saves one at a time, so a check sees the save before it", async () => {
        let release!: () => void;
        const held = new Promise<void>((resolve) => (release = resolve));
        const order: string[] = [];
        const first = repo.save("site", withTagline("first"), undefined, async () => {
            order.push("first checks");
            await held;
            return null;
        });
        const second = repo.save("site", withTagline("second"), undefined, async (read) => {
            order.push(`second checks, reading "${((await read("site")) as { tagline: string }).tagline}"`);
            return null;
        });
        await new Promise((resolve) => setTimeout(resolve, 20));
        order.push("released");
        release();
        await Promise.all([first, second]);
        expect(order).toEqual(["first checks", "released", 'second checks, reading "first"']);
    });

    it("returned data can't be mutated in place", async () => {
        const site = (await repo.get("site")) as typeof fixtures.site;
        site.name = "changed";
        expect(((await repo.get("site")) as typeof fixtures.site).name).toBe(fixtures.site.name);
    });
});

describe.each(implementations)("checked saves and restores: %s", (_, create) => {
    let repo: ContentRepository;
    beforeEach(async () => {
        vi.stubEnv("CONTENT_SOURCE", "fixtures");
        vi.stubEnv("VERCEL", "");
        repo = await create();
        setRepository(repo);
    });
    afterEach(() => {
        vi.unstubAllEnvs();
        setRepository(undefined);
    });

    it("a valid save is recorded with no warnings", async () => {
        const { version } = (await repo.getVersioned("site"))!;
        const result = await saveSectionCore("site", withTagline("saved"), version);
        expect(result).toEqual({ ok: true, version: expect.any(String), warnings: [] });
        expect((await repo.listRevisions("site"))[0].data).toEqual(fixtures.site);
    });

    it("a save that fails checkContent writes nothing", async () => {
        const recipes = structuredClone(fixtures.recipes);
        recipes.recipes[0].ingredients[0].levels = ["heat:unhinged"];
        const { version } = (await repo.getVersioned("recipes"))!;
        const result = await saveSectionCore("recipes", recipes, version);
        expect(result).toMatchObject({
            ok: false,
            reason: "invalid",
            fieldErrors: [{ path: "recipes.0.ingredients.0.levels" }],
        });
        expect(await repo.get("recipes")).toEqual(fixtures.recipes);
        expect(await repo.listRevisions("recipes")).toEqual([]);
    });

    it("a scales save that removes a level in use is refused, naming the recipes", async () => {
        const scales = structuredClone(fixtures.scales);
        scales.scales[1].levels.pop();
        const { version } = (await repo.getVersioned("scales"))!;
        const result = await saveSectionCore("scales", scales, version);
        expect(result).toMatchObject({ ok: false, reason: "invalid", message: expect.stringMatching(/Mapo tofu/) });
        expect(await repo.get("scales")).toEqual(fixtures.scales);
    });

    it("a meals save is recorded, with the previous meals as a revision", async () => {
        const meals = structuredClone(fixtures.meals);
        meals.meals[0].story = "a new story for steak night.";
        const { version } = (await repo.getVersioned("meals"))!;
        expect(await saveSectionCore("meals", meals, version)).toMatchObject({ ok: true, version: expect.any(String) });
        expect(await repo.get("meals")).toEqual(meals);
        expect((await repo.listRevisions("meals")).map((r) => r.data)).toEqual([fixtures.meals]);
    });

    it("a meals save with Steak night's close starch and sauce spots is accepted with a warning at the sauce's spot", async () => {
        const { version } = (await repo.getVersioned("meals"))!;
        expect(await saveSectionCore("meals", fixtures.meals, version)).toEqual({
            ok: true,
            version: expect.any(String),
            warnings: [{ path: "meals.0.slots.3.spot", message: expect.stringMatching(/^Close to the starch spot/) }],
        });
        expect(await repo.get("meals")).toEqual(fixtures.meals);
        // Other sections' saves don't carry the meals' warnings.
        const site = await saveSectionCore("site", withTagline("x"), (await repo.getVersioned("site"))!.version);
        expect(site).toMatchObject({ ok: true, warnings: [] });
    });

    it("a meals save that fails checkContent writes nothing", async () => {
        const meals = structuredClone(fixtures.meals);
        meals.meals[0].slots[2].options[0].skip = [{ ingredient: "pan-seared-steak/butter" }];
        const { version } = (await repo.getVersioned("meals"))!;
        expect(await saveSectionCore("meals", meals, version)).toMatchObject({
            ok: false,
            reason: "invalid",
            fieldErrors: [{ path: "meals.0.slots.2.options.0.skip.0.ingredient" }],
        });
        expect(await repo.get("meals")).toEqual(fixtures.meals);
        expect(await repo.listRevisions("meals")).toEqual([]);
    });

    it("a recipes restore that drops a recipe Steak night uses is refused and changes nothing", async () => {
        // An older recipes revision, from before seared mixed veg existed.
        const older = structuredClone(fixtures.recipes);
        older.recipes = older.recipes.filter((r) => r.slug !== "seared-mixed-veg");
        await repo.save("recipes", older);
        await repo.save("recipes", fixtures.recipes);
        const [old] = await repo.listRevisions("recipes");
        expect((old.data as typeof older).recipes.map((r) => r.slug)).not.toContain("seared-mixed-veg");

        expect(await restoreRevisionCore("recipes", old.id)).toMatchObject({
            ok: false,
            reason: "invalid",
            message: expect.stringMatching(/Seared mixed veg is still used by Steak night/),
            fieldErrors: [{ path: "recipes" }],
        });
        expect(await repo.get("recipes")).toEqual(fixtures.recipes);
        expect(await repo.get("meals")).toEqual(fixtures.meals);
    });

    it("a categories save that removes the bougie category is refused, naming Steak night", async () => {
        const categories = { categories: fixtures.categories.categories.filter((c) => c.slug !== "bougie") };
        const { version } = (await repo.getVersioned("categories"))!;
        expect(await saveSectionCore("categories", categories, version)).toMatchObject({
            ok: false,
            message: expect.stringMatching(/Steak night/),
        });
        expect(await repo.get("categories")).toEqual(fixtures.categories);
    });

    it("restore records a new save, and the replaced version stays in the history", async () => {
        await saveSectionCore("site", withTagline("edited"), (await repo.getVersioned("site"))!.version);
        const [revision] = await repo.listRevisions("site");
        expect(await restoreRevisionCore("site", revision.id)).toEqual({
            ok: true,
            version: expect.any(String),
            warnings: [],
        });
        expect(await repo.get("site")).toEqual(fixtures.site);
        expect(((await repo.listRevisions("site"))[0].data as { tagline: string }).tagline).toBe("edited");
    });

    it("a restore that fails checkContent is refused and changes nothing", async () => {
        // An older recipes revision puts mapo tofu in a category since removed.
        const recipes = structuredClone(fixtures.recipes);
        recipes.recipes[1].alsoIn = ["crowd", "potluck"];
        await repo.save("categories", {
            categories: [...fixtures.categories.categories, { ...fixtures.categories.categories[0], slug: "potluck" }],
        });
        await repo.save("recipes", recipes);
        await repo.save("recipes", fixtures.recipes);
        await repo.save("categories", fixtures.categories);
        const [old] = await repo.listRevisions("recipes");
        expect((old.data as typeof recipes).recipes[1].alsoIn).toEqual(["crowd", "potluck"]);

        const result = await restoreRevisionCore("recipes", old.id);
        expect(result).toMatchObject({
            ok: false,
            reason: "invalid",
            message: expect.stringMatching(/can't be restored.*Nothing was restored/),
            fieldErrors: [{ path: "recipes.1.alsoIn" }],
        });
        expect(await repo.get("recipes")).toEqual(fixtures.recipes);
    });

    it("refuses a save while another section fails its schema", async () => {
        await repo.save("scales", { scales: "broken" });
        const result = await saveSectionCore(
            "recipes",
            fixtures.recipes,
            (await repo.getVersioned("recipes"))!.version,
        );
        expect(result).toMatchObject({
            ok: false,
            reason: "invalid",
            message: expect.stringMatching(/Fix scales first/),
        });
    });

    it("checks against nothing for sections never saved", async () => {
        setRepository(createFixturesRepository({}));
        expect(await saveSectionCore("categories", fixtures.categories, null)).toMatchObject({ ok: true });
        expect(await saveSectionCore("recipes", fixtures.recipes, null)).toMatchObject({
            ok: false,
            fieldErrors: expect.arrayContaining([{ path: "recipes.0.scales", message: expect.any(String) }]),
        });
    });
});

describe("the database store", () => {
    it("takes the shared advisory lock before reading or writing in a save", async () => {
        const queries: string[] = [];
        const repo = createDbRepository(await freshDb((q) => queries.push(q)));
        queries.length = 0;
        await repo.save("site", fixtures.site);
        // The first statement in the transaction (drizzle doesn't log its BEGIN), before the row is read.
        expect(queries[0]).toMatch(/^select pg_advisory_xact_lock/);
        expect(queries[1]).toMatch(/from "content_sections".*for update/);
    });

    it("logs a dropped idle connection rather than letting it stop the process", () => {
        const log = vi.spyOn(console, "error").mockImplementation(() => {});
        const { $client: pool } = getDb("postgres://user:pass@localhost/db") as unknown as {
            $client: { emit: (event: string, error: Error) => boolean };
        };
        expect(pool.emit("error", new Error("connection dropped"))).toBe(true);
        expect(log).toHaveBeenCalledOnce();
        log.mockRestore();
    });
});

describe("getRepository", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        setRepository(undefined);
    });

    it("reads fixtures by default", async () => {
        setRepository(undefined);
        vi.stubEnv("CONTENT_SOURCE", "");
        expect(await (await getRepository()).get("site")).toEqual(fixtures.site);
    });

    it("doesn't keep a failed start, so the next call tries again", async () => {
        setRepository(undefined);
        vi.stubEnv("CONTENT_SOURCE", "db");
        vi.stubEnv("DATABASE_URL", "");
        await expect(getRepository()).rejects.toThrow(/DATABASE_URL/);
        vi.stubEnv("DATABASE_URL", "postgres://user:pass@localhost:5432/db");
        await expect(getRepository()).resolves.toMatchObject({ get: expect.any(Function) });
    });
});

describe("seed script", () => {
    it("validates the fixtures, writes every section and reads each back unchanged", async () => {
        const { seedContent } = await import("../../scripts/seed-content.mjs");
        const repo = createDbRepository(await freshDb());
        const lines: string[] = [];
        await seedContent(repo, (l: string) => lines.push(l));
        expect(lines).toEqual([
            "seeded site: matches the fixture",
            "seeded categories: matches the fixture",
            "seeded scales: matches the fixture",
            "seeded recipes: matches the fixture",
            "seeded meals: matches the fixture",
        ]);
        for (const [key, data] of Object.entries(fixtures)) expect(await repo.get(key as keyof Content)).toEqual(data);
        // Running it again is safe: it records the previous versions as revisions.
        await seedContent(repo, () => {});
        expect(await repo.listRevisions("recipes")).toHaveLength(1);
    });

    it("refuses fixtures that don't hold together, before writing anything", async () => {
        const { seedContent } = await import("../../scripts/seed-content.mjs");
        const repo = createDbRepository(await freshDb());
        const broken = structuredClone(fixtures);
        broken.recipes.recipes[0].category = "nowhere";
        await expect(seedContent(repo, () => {}, broken)).rejects.toThrow(/don't hold together/);
        expect(await repo.get("site")).toBeNull();
    });

    it("--init meals creates an empty meals section once, touching nothing else", async () => {
        const { initSection } = await import("../../scripts/seed-content.mjs");
        const repo = createDbRepository(await freshDb());
        const { meals, ...rest } = fixtures;
        void meals;
        for (const [key, data] of Object.entries(rest)) await repo.save(key as keyof Content, data);
        const lines: string[] = [];

        expect(await initSection(repo, "meals", (l: string) => lines.push(l))).toBe(true);
        expect(await repo.get("meals")).toEqual({ meals: [] });
        // Again: left as it is, with no revision recorded.
        expect(await initSection(repo, "meals", (l: string) => lines.push(l))).toBe(false);
        expect(await repo.listRevisions("meals")).toEqual([]);
        expect(lines).toEqual(['created meals: {"meals":[]}', "meals already exists: left as it is"]);
        for (const [key, data] of Object.entries(rest)) {
            expect(await repo.get(key as keyof Content)).toEqual(data);
            expect(await repo.listRevisions(key as keyof Content)).toEqual([]);
        }
    });

    it("--init meals leaves an existing meals section untouched", async () => {
        const { initSection } = await import("../../scripts/seed-content.mjs");
        const repo = createDbRepository(await freshDb());
        for (const [key, data] of Object.entries(fixtures)) await repo.save(key as keyof Content, data);
        expect(await initSection(repo, "meals", () => {})).toBe(false);
        expect(await repo.get("meals")).toEqual(fixtures.meals);
        expect(await repo.listRevisions("meals")).toEqual([]);
    });

    it("--init refuses an unknown section, and the site, which has no empty value", async () => {
        const { initSection, initArgument } = await import("../../scripts/seed-content.mjs");
        const repo = createDbRepository(await freshDb());
        await expect(initSection(repo, "drafts", () => {})).rejects.toThrow(/Unknown section "drafts"/);
        await expect(initSection(repo, "site", () => {})).rejects.toThrow(/no empty value/);
        expect(await repo.get("site")).toBeNull();
        expect(initArgument(["--init", "meals"])).toBe("meals");
        expect(initArgument([])).toBeNull();
        expect(() => initArgument(["--init"])).toThrow(/Name the section/);
    });

    it.each(["db:seed", "db:migrate"])(
        "pnpm %s fails cleanly without DATABASE_URL",
        (script) => {
            const run = spawnSync("pnpm", ["--silent", script], {
                cwd: ROOT,
                env: { ...process.env, DATABASE_URL: "" },
                encoding: "utf8",
            });
            expect(run.status).toBe(1);
            expect(run.stderr).toMatch(/DATABASE_URL is not set/);
        },
        30_000,
    );
});
