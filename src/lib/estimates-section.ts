import { createHash } from "node:crypto";
import { loadSectionForEditing } from "@/content";
import { formatCost, formatHours, formatMinutes } from "@/content/format";
import { canSaveContent, READ_ONLY_MESSAGE } from "@/content/repository";
import type { Details, Recipe } from "@/content/types";
import { DETAIL_FIELDS, type DetailField } from "@/estimates/effective";
import { fingerprint } from "@/estimates/fingerprint";
import { currentEstimates, getEstimatesStore, type EstimateRow } from "@/estimates/store";
import { saveSectionCore, STALE_MESSAGE, type Accepted, type Refusal } from "./content-admin";

/*
 * The estimates section of the content API (add-prompt-search design.md Decision 13): made from the stored estimates
 * on each read, so the admin's flag list can show them. It isn't a content section. Saving it does one thing: entries
 * no longer marked as estimates become the owner's values, through a normal save of the recipes section.
 */

export const ESTIMATES_SECTION = "estimates";

/** One estimate as the admin sees it. `ref` says which, and comes back untouched, since the layout doesn't list it. */
type Entry = { ref: string; name: string; estimated: true };

const SAY: { [K in DetailField]: (value: NonNullable<Details[K]>) => string } = {
    totalMinutes: (v) => `total time ~${formatMinutes(v)}`,
    handsOnMinutes: (v) => `hands-on time ~${formatMinutes(v)}`,
    cost: (v) => `cost ~${formatCost(v)}`,
    travelsWell: (v) => `travels well ~${v ? "yes" : "no"}`,
    holdsHours: (v) => `holds ~${formatHours(v)}`,
};

/** A current estimate and the blank it fills. */
type Listed = { entry: Entry; slug: string; field: DetailField; value: unknown };

const list = (recipes: Recipe[], rows: EstimateRow[]): Listed[] => {
    const estimates = currentEstimates(rows, recipes);
    return recipes.flatMap((recipe) =>
        DETAIL_FIELDS.flatMap((field) => {
            const value = estimates[recipe.slug]?.[field];
            if (value === undefined || recipe.details[field] !== undefined) return [];
            // Plain spaces: the admin shows this in a text field.
            const said = (SAY[field] as (v: unknown) => string)(value).replaceAll("\u00a0", " ");
            const entry = {
                ref: `recipe:${recipe.slug}:${field}`,
                name: `${recipe.name}: ${said}`,
                estimated: true as const,
            };
            return [{ entry, slug: recipe.slug, field, value }];
        }),
    );
};

/** The section as it is now, from the stores rather than the site's cache. */
const read = async () => {
    const [section, rows] = await Promise.all([
        loadSectionForEditing("recipes"),
        getEstimatesStore().then((s) => s.all()),
    ]);
    // Recipes that don't pass their schema have to be fixed before anything can be said about them.
    const recipes = section.missing || section.issues.length ? [] : (section.data as { recipes: Recipe[] }).recipes;
    const listed = list(recipes, rows);
    const data = { details: listed.map((l) => l.entry) };
    const version = createHash("sha256")
        .update(JSON.stringify([data, section.version]))
        .digest("hex");
    return { data, version, listed, rows, recipes, recipesVersion: section.version };
};

/** The section's data and version, for `GET /sections/estimates`. */
export const readEstimatesSection = async () => {
    const { data, version } = await read();
    return { data, version };
};

/** The `ref`s of the entries a save no longer marks as estimates. */
const confirmedRefs = (data: unknown) => {
    const details = (data as { details?: unknown } | null)?.details;
    if (!Array.isArray(details)) return new Set<unknown>();
    return new Set(details.filter((d) => d?.estimated === false).map((d) => d.ref));
};

const refused = (reason: Refusal["reason"], message: string): Refusal => ({
    ok: false,
    reason,
    message,
    fieldErrors: [],
});

/**
 * Copies the confirmed estimates into their recipes as the owner's values, in one checked save of the recipes section
 * against the version this list was made from. Every other change to the section is ignored. A recipe's other estimates
 * are stamped with its new fingerprint, so confirming one doesn't hide and re-guess the rest.
 */
export const confirmEstimates = async (
    data: unknown,
    version: string | null,
): Promise<(Accepted & { confirmed: boolean }) | Refusal> => {
    if (!canSaveContent()) return refused("read-only", READ_ONLY_MESSAGE);
    const now = await read();
    if (version !== now.version) return refused("stale", STALE_MESSAGE);

    const refs = confirmedRefs(data);
    const confirmed = now.listed.filter((l) => refs.has(l.entry.ref));
    if (!confirmed.length) return { ok: true, version, warnings: [], confirmed: false };

    const recipes = now.recipes.map((recipe) => {
        const own = confirmed.filter((c) => c.slug === recipe.slug).map((c) => [c.field, c.value]);
        return own.length ? { ...recipe, details: { ...recipe.details, ...Object.fromEntries(own) } } : recipe;
    });
    const saved = await saveSectionCore("recipes", { recipes }, now.recipesVersion);
    if (!saved.ok) {
        // Its field errors name fields of the recipes editor, which this isn't.
        const why = saved.fieldErrors.map((e) => `${e.path}: ${e.message}`);
        return { ...saved, message: [saved.message, ...why].join(" "), fieldErrors: [] };
    }

    try {
        const store = await getEstimatesStore();
        for (const slug of new Set(confirmed.map((c) => c.slug))) {
            const row = now.rows.find((r) => r.recipe === slug)!;
            await store.put({ ...row, fingerprint: fingerprint(recipes.find((r) => r.slug === slug)!) });
        }
    } catch (error) {
        // The values are saved. The recipe's other estimates are made again by the next run.
        console.error("estimates: couldn't keep the ones that weren't confirmed", error);
    }
    return { ok: true, version: (await read()).version, warnings: [], confirmed: true };
};
