import { cacheLife, cacheTag } from "next/cache";
import { photoSize } from "./photo-size";
import { getRepository } from "./repository";
import { sectionSchemas, type SectionData, type SectionKey } from "./schema";
import { meta } from "./en/meta";

export * from "./types";

/** The cache tag for a section. A save expires it, so the next request reads the new content. */
export const contentTag = (key: SectionKey) => `content:${key}`;

export class ContentError extends Error {}

export type ContentIssue = { path: string; message: string };

/** A section to edit, with the version it was read at (null if never saved), so a save can tell if it's stale. */
export type EditableSection<K extends SectionKey> =
    | { data: SectionData<K>; issues: []; missing: false; version: string }
    | { data: unknown; issues: ContentIssue[]; missing: false; version: string }
    | { data: undefined; issues: []; missing: true; version: null };

/**
 * Reads a section straight from the store, keeping it even if it fails its schema, with the problems found. For the
 * content API, so a section that went invalid, or was never saved (`missing`), can still be opened and fixed.
 */
export const loadSectionForEditing = async <K extends SectionKey>(key: K): Promise<EditableSection<K>> => {
    const stored = await (await getRepository()).getVersioned(key);
    if (stored === null) return { data: undefined, issues: [], missing: true, version: null };
    const { data: raw, version } = stored;
    const parsed = sectionSchemas[key].safeParse(raw);
    if (parsed.success) return { data: parsed.data as SectionData<K>, issues: [], missing: false, version };
    return {
        data: raw,
        issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        missing: false,
        version,
    };
};

/**
 * Sections a release can go out before they're first saved, and what they read as until then: meals are created in
 * production by `pnpm db:seed --init meals` after the release (add-meals design.md Migration Plan).
 */
const WHEN_MISSING: { [K in SectionKey]?: SectionData<K> } = { meals: { meals: [] } };

/**
 * Reads and validates a section straight from the store. Throws rather than return missing or invalid content, except
 * that a section in WHEN_MISSING that was never saved reads as its empty value.
 */
export const loadSection = async <K extends SectionKey>(key: K): Promise<SectionData<K>> => {
    const section = await loadSectionForEditing(key);
    const fallback = WHEN_MISSING[key];
    if (section.missing && fallback) return structuredClone(fallback);
    if (section.missing) throw new ContentError(`Content section "${key}" has not been saved yet`);
    if (section.issues.length) {
        console.error(`Content section "${key}" failed its schema`, section.issues);
        throw new ContentError(`Content section "${key}" failed its schema`);
    }
    return section.data as SectionData<K>;
};

/**
 * A section through the Next.js cache: kept until a save expires its tag. If reading fails (the store is down or the
 * data is invalid) this throws, so the last good cached entry keeps serving instead of partial content.
 */
const read = async <K extends SectionKey>(key: K): Promise<SectionData<K>> => {
    "use cache";
    cacheTag(contentTag(key));
    cacheLife("max");
    return loadSection(key);
};

export const getSite = () => read("site");
export const getCategories = () => read("categories").then((s) => s.categories);
export const getScales = () => read("scales").then((s) => s.scales);
export const getRecipes = () => read("recipes").then((s) => s.recipes);
/** Every meal, in the owner's order. A meals section that was never saved reads as none. */
export const getMeals = () => read("meals").then((s) => s.meals);

/**
 * A photo's size as displayed, through the Next.js cache, for a page that shows it uncropped. A photo is never
 * replaced at its address, so a size is kept for good; one that couldn't be read (null) is tried again within minutes.
 */
export const getPhotoSize = async (src: string) => {
    "use cache";
    const size = await photoSize(src);
    if (size) cacheLife("max");
    else cacheLife({ stale: 300, revalidate: 300, expire: 86_400 });
    return size;
};

/** The site's name for pages that have to open even if the site section can't be read, like the 404. */
export const FALLBACK_NAME = meta.fallbackName;

export const getSiteName = () =>
    getSite().then(
        (s) => s.name,
        () => FALLBACK_NAME,
    );
