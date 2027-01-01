import { costLabel, formatCost, formatMinutes } from "@/content/format";
import type { Photo } from "@/content/types";
import type { SearchFilters, SearchVocab } from "./filters";
import type { Result } from "./match";
import { resultHref, versionLabel } from "./results";
import { search as copy } from "@/content/en/search";
import { fill } from "@/content/template";

/** One detail under a result's name. `spoken` is how it's read out when it's shown as signs. */
export type FindDetail = { key: string; text: string; spoken?: string; hit: boolean };

/** A result as its card shows it, on the server for an answer and in the browser while typing. */
export type Find = {
    id: string;
    name: string;
    /** Its dish page at the version that matched. */
    href: string;
    photo: Photo;
    /** "fat-ass version", unless the default matched. */
    version: string | undefined;
    details: FindDetail[];
};

/** A result's details: time and cost, plus serves or travel when asked for. `hit` marks what the filters asked for. */
const detailsOf = (result: Result, filters: SearchFilters): FindDetail[] => {
    const d = result.combination.details;
    const out: FindDetail[] = [];
    // TODO(add-prompt-search 2.2): mark the values in `result.combination.estimated` once estimates exist.
    if (result.entry.kind === "meal") {
        out.push({
            key: "kind",
            text: fill(copy.result.meal, { count: result.entry.dishes ?? 0 }),
            hit: filters.kind === "meal",
        });
    }
    if (d.totalMinutes !== undefined) {
        out.push({ key: "time", text: formatMinutes(d.totalMinutes), hit: filters.maxTotalMinutes !== undefined });
    }
    if (d.cost !== undefined) {
        const hit = filters.costMin !== undefined || filters.costMax !== undefined;
        out.push({ key: "cost", text: formatCost(d.cost), spoken: costLabel(d.cost), hit });
    }
    if (filters.minServes !== undefined)
        out.push({ key: "serves", text: fill(copy.result.serves, { count: d.serves }), hit: true });
    if (filters.travelsHours !== undefined && d.holdsHours !== undefined) {
        out.push({ key: "travels", text: fill(copy.filters.travels, { hours: d.holdsHours }), hit: true });
    }
    return out;
};

export const toFind = (result: Result, filters: SearchFilters, vocab: SearchVocab): Find => ({
    id: `${result.entry.kind}:${result.entry.slug}`,
    name: result.entry.name,
    href: resultHref(result, vocab),
    photo: result.entry.photo,
    version: versionLabel(result, vocab),
    details: detailsOf(result, filters),
});
