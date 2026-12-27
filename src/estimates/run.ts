import { loadSection } from "@/content";
import type { Recipe } from "@/content/types";
import { createAiClient, getAiSettings, type AiSettings } from "@/lib/ai";
import { getUsageStore } from "@/lib/ai-usage";
import { blankFields, claudeEstimator, fakeEstimator, type Estimator } from "./estimator";
import { fingerprint } from "./fingerprint";
import { getEstimatesStore, type EstimateRow } from "./store";

/** Failures before a version of a recipe is left alone, and how long to wait between them. */
const MAX_ATTEMPTS = 3;
const RETRY_AFTER_MS = 60 * 60 * 1000;
/** No call starts later than this into a run after a save: the route is cut off at 300 seconds. */
const START_WITHIN_MS = 200 * 1000;

export type RunOptions = {
    /** Called after each estimate is stored: the site expires its cache, the script has none. */
    onStored?: () => void;
    /**
     * Redo every estimate, for after a model or prompt change: oldest first, and past the per-run and time limits, which
     * are for runs after a save. The daily budget still holds.
     */
    all?: boolean;
    settings?: AiSettings;
    now?: () => number;
};

/** What a run did, for the script to print. `left` recipes still need one. */
export type RunSummary = { estimated: number; failed: number; left: number };

/** Who makes the estimates, or null when nobody does: turned off, or no key. */
const estimatorFor = (settings: AiSettings): Estimator | null => {
    const { mode, model } = settings.estimates;
    if (mode === "fake") return fakeEstimator;
    const client = mode === "on" && settings.apiKey ? createAiClient(settings.apiKey) : null;
    if (!client) return null;
    return claudeEstimator(client, settings.estimates, async (usage) =>
        (await getUsageStore()).record("estimates", model, usage),
    );
};

/** Whether a recipe's blanks still need estimating: none made for it as it is, or a failure worth another try. */
const needsWork = (recipe: Recipe, row: EstimateRow | undefined, now: number) => {
    if (!row || row.fingerprint !== fingerprint(recipe)) return true;
    return row.status === "failed" && row.attempts < MAX_ATTEMPTS && now - row.updatedAt.getTime() >= RETRY_AFTER_MS;
};

/**
 * Estimates the blank details of the recipes that need it (add-prompt-search design.md Decision 9), one call each, up
 * to the per-run limit and the daily budget. There's no lock: before a result is stored the recipe is read again, and
 * the result is dropped if it has changed since. A failure is stored too, so it's tried again only so often.
 */
export const runEstimates = async ({
    onStored,
    all = false,
    settings = getAiSettings(),
    now = Date.now,
}: RunOptions = {}): Promise<RunSummary> => {
    const summary: RunSummary = { estimated: 0, failed: 0, left: 0 };
    const estimate = estimatorFor(settings);
    if (!estimate) return summary;

    const started = now();
    const [store, usage] = await Promise.all([getEstimatesStore(), getUsageStore()]);
    const [{ recipes }, { scales }, rows] = await Promise.all([
        loadSection("recipes"),
        loadSection("scales"),
        store.all(),
    ]);
    const rowOf = new Map(rows.map((r) => [r.recipe, r]));
    const madeAt = (r: Recipe) => rowOf.get(r.slug)?.updatedAt.getTime() ?? 0;
    const blank = recipes.filter((r) => blankFields(r).length > 0);
    const todo = all
        ? blank.toSorted((a, b) => madeAt(a) - madeAt(b))
        : blank.filter((r) => needsWork(r, rowOf.get(r.slug), started));

    for (const [i, recipe] of todo.entries()) {
        const { costMicroUsd } = await usage.totals("estimates");
        const stop =
            costMicroUsd >= settings.estimates.dailyBudgetUsd * 1_000_000 ||
            (!all && (i >= settings.estimates.maxPerRun || now() - started > START_WITHIN_MS));
        if (stop) {
            summary.left = todo.length - i;
            break;
        }
        await usage.reserve("estimates");
        const result = await estimate(recipe, { recipes, scales });

        const made = fingerprint(recipe);
        const current = (await loadSection("recipes")).recipes.find((r) => r.slug === recipe.slug);
        if (!current || fingerprint(current) !== made) continue;

        const before = rowOf.get(recipe.slug);
        const same = before?.fingerprint === made ? before : undefined;
        const row = { recipe: recipe.slug, fingerprint: made, model: settings.estimates.model };
        const updatedAt = new Date(now());
        if (result.ok) {
            await store.put({ ...row, values: result.value, status: "ok", attempts: 0, updatedAt });
            summary.estimated += 1;
            onStored?.();
            continue;
        }
        console.warn(`estimates: none for ${recipe.slug} from ${settings.estimates.model}: ${result.reason}`);
        summary.failed += 1;
        // Redoing one that was fine: keep it.
        if (same?.status === "ok") continue;
        await store.put({ ...row, values: {}, status: "failed", attempts: (same?.attempts ?? 0) + 1, updatedAt });
    }
    return summary;
};
