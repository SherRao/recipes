import { formatHours } from "@/content/format";
import type { Photo } from "@/content/types";
import { detailText, estimateText, type DetailText } from "@/estimates/detail-text";
import type { SearchFilters, SearchVocab } from "./filters";
import type { Result } from "./match";
import { resultHref, versionLabel } from "./results";

/** One detail under a result's name. `hit` marks what the search asked for, `estimated` an estimate. */
export type FindDetail = DetailText & { key: string; hit: boolean; estimated?: boolean };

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

/** A result's details: time and cost, plus serves or travel when asked for. */
const detailsOf = (result: Result, filters: SearchFilters): FindDetail[] => {
    const shown = result.combination;
    const { details: d, estimated } = shown;
    const out: FindDetail[] = [];
    const add = (key: string, words: DetailText | null, hit: boolean, guess = false) =>
        words && out.push({ key, ...words, hit, ...(guess && { estimated: true }) });
    if (result.entry.kind === "meal") {
        const dishes = result.entry.dishes ?? 0;
        add("kind", { text: `meal, ${dishes} ${dishes === 1 ? "dish" : "dishes"}` }, filters.kind === "meal");
    }
    const time = filters.maxTotalMinutes !== undefined;
    add("time", detailText("totalMinutes", shown), time, estimated.includes("totalMinutes"));
    const cost = filters.costMin !== undefined || filters.costMax !== undefined;
    add("cost", detailText("cost", shown), cost, estimated.includes("cost"));
    if (filters.minServes !== undefined) add("serves", { text: `serves ${d.serves}` }, true);
    if (filters.travelsHours !== undefined && d.holdsHours !== undefined) {
        const text = `travels ${d.holdsHours} hr`;
        const guess = estimated.includes("holdsHours") || estimated.includes("travelsWell");
        const words = guess ? estimateText(text, `travels about ${formatHours(d.holdsHours)}`) : { text };
        add("travels", words, true, guess);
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
