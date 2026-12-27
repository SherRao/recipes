import { loadSectionForEditing } from "@/content";
import { expireEstimates } from "@/estimates/schedule";
import { answerChange, answerRefusal, json, parseSave, refuse, signedSection } from "@/lib/admin-api";
import type { SectionRead } from "@/lib/admin-contract";
import { saveSectionCore } from "@/lib/content-admin";
import { confirmEstimates, readEstimatesSection } from "@/lib/estimates-section";

/** Blank recipe details are estimated after the response, within this limit (src/estimates/schedule.ts). */
export const maxDuration = 300;

/**
 * GET /api/admin/v1/sections/:key: the latest stored section, read from the store rather than the site's cache, with
 * its version. Data that fails the schema is still returned, with its problems, so it can be fixed.
 */
export const GET = signedSection<{ key: string }>({
    content: async ({ key }) => {
        const section = await loadSectionForEditing(key);
        return json(
            (section.missing
                ? { data: null, issues: [], missing: true, version: null }
                : {
                      data: section.data,
                      issues: section.issues,
                      missing: false,
                      version: section.version,
                  }) satisfies SectionRead,
        );
    },
    estimates: async () => {
        const { data, version } = await readEstimatesSection();
        return json({ data, issues: [], missing: false, version } satisfies SectionRead);
    },
});

const NOT_A_SAVE = "Send the section as { data, version }. Nothing was saved.";

/**
 * PUT /api/admin/v1/sections/:key with `{ data, version }`: saves the whole section if it passes the schema and the
 * checks against the other sections, and is based on the current version. 200 with the new version and any warnings,
 * 409 if stale, 422 with field errors if refused, 503 where saving is off. A success is live on the next page load.
 *
 * Saving the generated estimates section copies the entries no longer marked as estimates into the recipes.
 */
export const PUT = signedSection<{ key: string }>({
    content: async ({ key, body }) => {
        const save = parseSave(body);
        if (!save) return refuse(422, NOT_A_SAVE);
        return answerChange(key, await saveSectionCore(key, save.data, save.version));
    },
    estimates: async ({ body }) => {
        const save = parseSave(body);
        if (!save) return refuse(422, NOT_A_SAVE);
        const result = await confirmEstimates(save.data, save.version);
        if (!result.ok) return answerRefusal(result);
        const { confirmed, ...answer } = result;
        if (!confirmed) return json(answer);
        expireEstimates();
        return answerChange("recipes", answer);
    },
});
