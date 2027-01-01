import type { FieldError, Rejection } from "@sherrao/admin-contract";
import { checkContent, warnContent } from "@/content/consistency";
import { photoSizes } from "@/content/photo-size";
import {
    canSaveContent,
    getRepository,
    isStaleVersionError,
    READ_ONLY_MESSAGE,
    refusalOf,
    type SaveCheck,
} from "@/content/repository";
import { isSectionKey, sectionKeys, sectionSchemas, type Content, type SectionKey } from "@/content/schema";

export type { FieldError, Rejection };

/*
 * Saving and restoring content for the content API. Nothing here checks who's asking or expires the cache: the API
 * checks the request's signature first, and expires the section's cache tag after a success.
 */

export const STALE_MESSAGE =
    "This section was saved somewhere else (another tab or window) after you opened it. Nothing was saved. Copy " +
    "anything you need, then reload the page to edit the latest version.";

/**
 * Why a save or restore was refused, so a caller can answer with the right status: the store wouldn't keep it, the
 * section or revision doesn't exist, the content fails its checks, or the save is based on an old version.
 */
export type RefusalReason = "read-only" | "not-found" | "invalid" | "stale";
export type Refusal = Rejection & { reason: RefusalReason };

/** An accepted save or restore: the section's new version, and anything the owner should look at. */
export type Accepted = { ok: true; version: string; warnings: FieldError[] };

const refused = (reason: RefusalReason, message: string, fieldErrors: FieldError[] = []): Refusal => ({
    ok: false,
    reason,
    message,
    fieldErrors,
});

const SECTION_NAMES: Record<SectionKey, string> = {
    site: "site",
    categories: "categories",
    scales: "scales",
    recipes: "recipes",
    meals: "meals",
};

/** What a section that was never saved counts as when checking the others: nothing to refer to. */
const EMPTY: Omit<Content, "site"> = {
    categories: { categories: [] },
    scales: { scales: [] },
    recipes: { recipes: [] },
    meals: { meals: [] },
};

/**
 * The check a save of `key` runs inside the store's transaction: the whole content as it would be after the save
 * passes checkContent. `saved` receives that content, for the warnings. Another section that fails its schema can't
 * be checked against, so the save is refused until it's fixed.
 */
const checkAgainstTheRest =
    (key: SectionKey, data: unknown, saved: (content: Content) => void): SaveCheck =>
    async (read) => {
        const content: Partial<Content> = {};
        for (const other of sectionKeys) {
            if (other === key) continue;
            const raw = await read(other);
            if (raw === null) {
                if (other !== "site") Object.assign(content, { [other]: EMPTY[other] });
                continue;
            }
            const parsed = sectionSchemas[other].safeParse(raw);
            if (!parsed.success) {
                const message = `The ${SECTION_NAMES[other]} section doesn't pass its checks, so this can't be checked against it. Fix ${SECTION_NAMES[other]} first. Nothing was saved.`;
                return { message, fieldErrors: [] };
            }
            Object.assign(content, { [other]: parsed.data });
        }
        const after = { ...content, [key]: data } as Content;
        const stored = sectionSchemas[key].safeParse(await read(key));
        const before = stored.success ? ({ ...content, [key]: stored.data } as Content) : undefined;
        const problem = checkContent(after, { saving: key, before });
        if (!problem) saved(after);
        return problem;
    };

/**
 * The warnings for the section that was saved (only its own fields, which the editor shows), measuring meal spots on
 * their photos' real proportions.
 */
const warningsFor = async (key: SectionKey, content: Content | undefined): Promise<FieldError[]> => {
    if (!content) return [];
    const sizes = key === "meals" ? await photoSizes(content.meals.meals.map((m) => m.photo.src)) : new Map();
    return warnContent(content, (src) => sizes.get(src)).filter((w) => w.path.startsWith(`${key}.`));
};

/**
 * Saves a whole section: validates it against the schema, then, in one transaction behind the store's save lock,
 * checks it against the other sections and writes it (recording the previous version). Anything refused changes
 * nothing.
 *
 * `version` is the version the editor loaded (null if the section was never saved). If the section has been saved
 * since, the save is refused rather than overwrite the newer content.
 */
export const saveSectionCore = async (
    key: string,
    data: unknown,
    version: string | null,
): Promise<Accepted | Refusal> => {
    if (!canSaveContent()) return refused("read-only", READ_ONLY_MESSAGE);
    if (!isSectionKey(key)) return refused("not-found", `Unknown section "${key}"`);

    const parsed = sectionSchemas[key].safeParse(data);
    if (!parsed.success) {
        return refused(
            "invalid",
            "Some fields need fixing. Nothing was saved.",
            parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        );
    }
    let content: Content | undefined;
    try {
        const repo = await getRepository();
        const next = await repo.save(
            key,
            parsed.data,
            version,
            checkAgainstTheRest(key, parsed.data, (c) => (content = c)),
        );
        return { ok: true, version: next, warnings: await warningsFor(key, content) };
    } catch (error) {
        if (isStaleVersionError(error)) return refused("stale", STALE_MESSAGE);
        const refusal = refusalOf(error);
        if (refusal) return refused("invalid", refusal.message, refusal.fieldErrors);
        throw error;
    }
};

/**
 * Makes an earlier revision current again (recorded as a new save), if it still passes the schema and the checks
 * against the other sections. It takes no version: restoring is a deliberate overwrite, and what it replaces stays in
 * the history.
 */
export const restoreRevisionCore = async (key: string, revisionId: number): Promise<Accepted | Refusal> => {
    if (!canSaveContent()) return refused("read-only", READ_ONLY_MESSAGE);
    if (!isSectionKey(key)) return refused("not-found", `Unknown section "${key}"`);
    const repo = await getRepository();
    const revision = await repo.getRevision(revisionId);
    if (!revision || revision.key !== key) return refused("not-found", "That revision doesn't exist.");
    const parsed = sectionSchemas[key].safeParse(revision.data);
    if (!parsed.success) {
        return refused("invalid", "That revision doesn't fit the current content schema, so it can't be restored.");
    }
    let content: Content | undefined;
    try {
        // Saved as parsed, like any save, so the restored content is trimmed and has no keys the schema has since dropped.
        const version = await repo.save(
            key,
            parsed.data,
            undefined,
            checkAgainstTheRest(key, parsed.data, (c) => (content = c)),
        );
        return { ok: true, version, warnings: await warningsFor(key, content) };
    } catch (error) {
        const refusal = refusalOf(error);
        if (!refusal) throw error;
        return refused(
            "invalid",
            `That revision can't be restored. ${refusal.message.replace("Nothing was saved.", "Nothing was restored.")}`,
            refusal.fieldErrors,
        );
    }
};
