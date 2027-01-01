import { defaultLevels } from "@/content/scales";
import type { Chosen } from "@/content/types";
import type { SearchVocab } from "./filters";
import type { Match } from "./match";
import { common } from "@/content/en/common";
import { search } from "@/content/en/search";
import { fill } from "@/content/template";

/*
 * How a result is shown (add-prompt-search design.md Decision 6): its link carries the matched version's levels the way
 * dish pages write them, and a version that isn't the default is named, like "fat-ass version".
 */

/** The matched levels that aren't their scale's default, in the vocabulary's scale order. */
const nonDefault = (levels: Chosen, vocab: SearchVocab) => {
    const defaults = defaultLevels(vocab.scales);
    return vocab.scales.flatMap((scale) => {
        const level = levels[scale.id];
        return level && level !== defaults[scale.id] ? [{ scale, level }] : [];
    });
};

/** The dish page address for the version that matched: `/recipes/pan-seared-steak?richness=fat-ass`. */
export const resultHref = (match: Pick<Match, "entry" | "combination">, vocab: SearchVocab) => {
    // TODO(add-meals): meals have their own dish page address.
    const base = `/recipes/${match.entry.slug}`;
    const params = new URLSearchParams(nonDefault(match.combination.levels, vocab).map((x) => [x.scale.id, x.level]));
    const query = params.toString();
    return query ? `${base}?${query}` : base;
};

/** "fat-ass version", "healthy and spicy version", or undefined at the default levels. */
export const versionLabel = (match: Pick<Match, "combination">, vocab: SearchVocab) => {
    const names = nonDefault(match.combination.levels, vocab).map(
        (x) => x.scale.levels.find((l) => l.id === x.level)?.name.toLowerCase() ?? x.level,
    );
    return names.length ? fill(search.result.version, { levels: names.join(` ${common.and} `) }) : undefined;
};
