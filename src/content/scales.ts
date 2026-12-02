import { levelToken, parseToken } from "./schema";
import type { Chosen, Details, Recipe, Scale } from "./types";

/*
 * Scale levels on a recipe (design.md Decision 3): which lines a chosen version shows, its details after the levels'
 * overrides, and its notes. Pure, so the dish page and the tests share them. Reads are lenient: a tag, note or
 * override for a scale the recipe doesn't use (or that no longer exists) is ignored rather than failing the page.
 */

/** Each scale's default level. */
export const defaultLevels = (scales: Scale[]): Chosen =>
    Object.fromEntries(scales.map((s) => [s.id, (s.levels.find((l) => l.default) ?? s.levels[0]).id]));

/** The scales a recipe uses, in its order, leaving out any that don't exist. */
export const scalesOf = (recipe: Pick<Recipe, "scales">, scales: Scale[]): Scale[] =>
    recipe.scales.flatMap((id) => scales.filter((s) => s.id === id));

/**
 * Whether a line with these tags is shown at the chosen levels. Tags are grouped by scale: for every scale the line is
 * tagged for, the chosen level must be one of its tags. A line with no tags for a scale belongs to all its levels, and
 * tags for a scale that isn't chosen (not one of the recipe's) are ignored.
 */
export const lineShown = (tags: string[], chosen: Chosen) => {
    const byScale = new Map<string, Set<string>>();
    for (const tag of tags) {
        const parsed = parseToken(tag);
        if (!parsed || !(parsed.scale in chosen)) continue;
        const levels = byScale.get(parsed.scale) ?? new Set();
        levels.add(parsed.level);
        byScale.set(parsed.scale, levels);
    }
    return [...byScale].every(([scale, levels]) => levels.has(chosen[scale]));
};

/** A recipe's lines at the chosen levels. */
export const shownLines = <T extends { levels: string[] }>(lines: T[], chosen: Chosen) =>
    lines.filter((line) => lineShown(line.levels, chosen));

/**
 * A recipe's details at the chosen levels: its own, then each chosen level's override in the order of the recipe's
 * scales, so a later scale's value wins for each field it sets.
 */
export const resolveDetails = (recipe: Pick<Recipe, "details" | "scales" | "overrides">, chosen: Chosen): Details => {
    const details = { ...recipe.details };
    for (const scale of recipe.scales) {
        if (!(scale in chosen)) continue;
        const override = recipe.overrides.find((o) => o.level === levelToken(scale, chosen[scale]));
        if (!override) continue;
        if (override.totalMinutes !== undefined) details.totalMinutes = override.totalMinutes;
        if (override.handsOnMinutes !== undefined) details.handsOnMinutes = override.handsOnMinutes;
        if (override.cost !== undefined) details.cost = override.cost;
    }
    return details;
};

/** The recipe's note for one level, if it has one. */
export const noteFor = (recipe: Pick<Recipe, "notes">, scale: string, level: string) =>
    recipe.notes.find((n) => n.level === levelToken(scale, level))?.text;

/** The recipe's notes for the chosen levels, in the order of its scales. */
export const levelNotes = (recipe: Pick<Recipe, "notes" | "scales">, chosen: Chosen) =>
    recipe.scales.flatMap((scale) => {
        const text = scale in chosen ? noteFor(recipe, scale, chosen[scale]) : undefined;
        return text ? [{ scale, level: chosen[scale], text }] : [];
    });

/** Every combination of levels of these scales, for checking each version of a recipe. */
export const everyCombination = (scales: Scale[]): Chosen[] =>
    scales.reduce<Chosen[]>(
        (combos, scale) => combos.flatMap((c) => scale.levels.map((l) => ({ ...c, [scale.id]: l.id }))),
        [{}],
    );
