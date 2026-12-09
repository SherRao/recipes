// Copies the content fixtures into the database: validates every section and the checks across them, saves each
// (recording any previous version as a revision), then reads it back and checks it matches.
// Usage: DATABASE_URL=... pnpm db:seed
//
// With --init, creates one section as empty only if it doesn't exist yet, and touches nothing else.
// Usage: DATABASE_URL=... pnpm db:seed --init meals
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import { checkContent } from "@/content/consistency";
import type { ContentRepository } from "@/content/repository";
import { isSectionKey, sectionKeys, sectionSchemas, type Content, type SectionKey } from "@/content/schema";
import { fixtures } from "@/content/seed";

export const seedContent = async (
    repo: ContentRepository,
    log: (line: string) => void = console.log,
    content: Content = fixtures,
) => {
    // Validate everything before writing anything.
    const sections = sectionKeys.map((key) => {
        const parsed = sectionSchemas[key].safeParse(content[key]);
        if (!parsed.success) {
            throw new Error(`Fixture "${key}" failed its schema:\n${JSON.stringify(parsed.error.issues, null, 2)}`);
        }
        return [key, parsed.data] as const;
    });
    const problem = checkContent(Object.fromEntries(sections) as Content);
    if (problem) {
        throw new Error(`The fixtures don't hold together: ${JSON.stringify(problem.fieldErrors, null, 2)}`);
    }

    for (const [key, data] of sections) {
        await repo.save(key, data);
        if (!isDeepStrictEqual(await repo.get(key), data)) throw new Error(`"${key}" read back differently`);
        log(`seeded ${key}: matches the fixture`);
    }
};

/** What `--init` creates a section as: an empty list. The site section has no empty value, so it can't be. */
const EMPTY: { [K in SectionKey]?: Content[K] } = {
    categories: { categories: [] },
    scales: { scales: [] },
    recipes: { recipes: [] },
    meals: { meals: [] },
};

/**
 * Creates one section from its empty value if it was never saved, and never touches it, or any other section, if it
 * was. For a section added after the database was seeded, like meals: seeding fixtures into production would
 * overwrite the owner's content. Returns whether it created the section.
 */
export const initSection = async (repo: ContentRepository, key: string, log: (line: string) => void = console.log) => {
    if (!isSectionKey(key)) throw new Error(`Unknown section "${key}". Sections: ${sectionKeys.join(", ")}.`);
    const empty = EMPTY[key];
    if (!empty) throw new Error(`The ${key} section has no empty value to start from. Seed it instead.`);
    if ((await repo.get(key)) !== null) {
        log(`${key} already exists: left as it is`);
        return false;
    }
    // Saved against "never saved", so a section created in the meantime is never overwritten.
    await repo.save(key, empty, null);
    log(`created ${key}: ${JSON.stringify(empty)}`);
    return true;
};

/** `--init <section>`'s section, null for a full seed. */
export const initArgument = (args: string[]) => {
    const at = args.indexOf("--init");
    if (at === -1) return null;
    const key = args[at + 1];
    if (!key || key.startsWith("-")) throw new Error("Name the section to create: --init <section>");
    return key;
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
    try {
        const init = initArgument(process.argv.slice(2));
        const { createDbRepository, getDb } = await import("@/db/repository");
        const repo = createDbRepository(getDb());
        if (init) await initSection(repo, init);
        else await seedContent(repo);
        process.exit(0);
    } catch (error) {
        console.error(`seed failed: ${(error as Error).message}`);
        process.exit(1);
    }
}
