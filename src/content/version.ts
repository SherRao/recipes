import { listOf } from "./consistency";
import { defaultLevels } from "./scales";
import type { Chosen, Scale } from "./types";
import { dish } from "./en/dish";
import { fill, plural } from "./template";

/*
 * The version of a dish on screen (its chosen levels and servings) and its address: `?richness=fat-ass&serves=4`
 * (design.md Decisions 7 and 9). Scale ids are the keys; only what differs from the defaults is written, and anything
 * unknown or invalid in an address falls back to the default.
 */

export type Version = { chosen: Chosen; serves: number };

/** The servings the servings menu offers: 1 up to four times what the recipe is written for. */
export const servingsRange = (serves: number) => Array.from({ length: serves * 4 }, (_, i) => i + 1);

/** The version an address asks for, at these scales and base servings. */
export const readVersion = (search: string, scales: Scale[], serves: number): Version => {
    const params = new URLSearchParams(search);
    const chosen = defaultLevels(scales);
    for (const scale of scales) {
        const asked = params.get(scale.id);
        if (asked && scale.levels.some((l) => l.id === asked)) chosen[scale.id] = asked;
    }
    const askedServes = params.get("serves");
    const n = askedServes && /^\d{1,4}$/.test(askedServes) ? Number(askedServes) : NaN;
    return { chosen, serves: servingsRange(serves).includes(n) ? n : serves };
};

/**
 * The address's query for a version: the levels and servings that differ from the defaults, with any other
 * parameters in `search` kept. "" at the defaults.
 */
export const writeVersion = (search: string, scales: Scale[], serves: number, version: Version) => {
    const params = new URLSearchParams(search);
    const defaults = defaultLevels(scales);
    for (const scale of scales) {
        const level = version.chosen[scale.id];
        if (level && level !== defaults[scale.id]) params.set(scale.id, level);
        else params.delete(scale.id);
    }
    if (version.serves !== serves) params.set("serves", String(version.serves));
    else params.delete("serves");
    const query = params.toString();
    return query ? `?${query}` : "";
};

/** What a screen reader hears after a change: "Showing Fat-ass and Unhinged, 4 servings." */
export const versionAnnouncement = (scales: Scale[], version: Version) => {
    const names = scales.map((s) => s.levels.find((l) => l.id === version.chosen[s.id])?.name ?? "");
    const servings = fill(plural(version.serves, dish.servingCount), { count: version.serves });
    return fill(dish.announcement, { version: `${names.length ? `${listOf(names)}, ` : ""}${servings}` });
};
