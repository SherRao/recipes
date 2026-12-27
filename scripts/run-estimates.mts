// Estimates the recipe details the owner left blank, as a save does: up to ESTIMATES_MAX_PER_RUN recipes, within
// ESTIMATES_DAILY_BUDGET_USD. Run it again for the rest. The site shows them from its next deployment.
// Usage: CONTENT_SOURCE=db DATABASE_URL=... ESTIMATES_AI=on ANTHROPIC_API_KEY=... pnpm estimates:run
//
// With --all, redoes every estimate, for after changing the model or the prompt.
// Usage: ... pnpm estimates:run --all
import { pathToFileURL } from "node:url";
import { contentSource } from "@/content/repository";
import { runEstimates, type RunOptions } from "@/estimates/run";
import { getAiSettings } from "@/lib/ai";

export const estimatesRun = async (
    args: string[],
    log: (line: string) => void = console.log,
    options: Pick<RunOptions, "settings"> = {},
) => {
    const unknown = args.find((a) => a !== "--all");
    if (unknown) throw new Error(`Unknown argument "${unknown}". The only one is --all.`);
    const settings = options.settings ?? getAiSettings();
    if (settings.estimates.mode === "off") throw new Error("Estimates are off. Set ESTIMATES_AI=on.");
    if (settings.estimates.mode === "on" && !settings.apiKey) throw new Error("ANTHROPIC_API_KEY is not set.");
    const { estimated, failed, left } = await runEstimates({ all: args.includes("--all"), settings });
    log(`estimated ${estimated}, failed ${failed}, left ${left}`);
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
    try {
        // The fixtures' estimates are kept in memory, so a run against them would be lost.
        if (contentSource() !== "db") throw new Error("Set CONTENT_SOURCE=db and DATABASE_URL.");
        await estimatesRun(process.argv.slice(2));
        process.exit(0);
    } catch (error) {
        console.error(`estimates failed: ${(error as Error).message}`);
        process.exit(1);
    }
}
