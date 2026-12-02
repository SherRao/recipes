import type { FieldError } from "@/lib/admin-contract";
import { parseToken, type SectionKey } from "./schema";
import type { Content, Recipe } from "./types";

/*
 * Checks across sections (design.md Decision 5): a recipe can only point at categories, scales and levels that exist,
 * and only tag lines with levels of scales it uses. Run on the whole content as it would be after a save or restore,
 * so removing something still in use is refused too. The schema has already passed by the time these run.
 */

/** What a recipe points at that isn't there. */
type Target =
    | { kind: "category"; slug: string }
    | { kind: "scale"; scale: string }
    | { kind: "level"; scale: string; level: string }
    | { kind: "unused-scale"; scale: string };

/** One reference that doesn't hold, where it is in the recipes section, and the recipe it's in. */
export type ReferenceProblem = { path: string; message: string; recipe: Recipe; target: Target };

/** Every reference in the recipes that doesn't hold against the categories and scales. */
export const referenceProblems = ({ categories, scales, recipes }: Content): ReferenceProblem[] => {
    const categorySlugs = new Set(categories.categories.map((c) => c.slug));
    const scaleById = new Map(scales.scales.map((s) => [s.id, s]));
    const problems: ReferenceProblem[] = [];

    recipes.recipes.forEach((recipe, i) => {
        const at = (path: string) => `recipes.${i}.${path}`;
        const add = (path: string, message: string, target: Target) =>
            problems.push({ path: at(path), message, recipe, target });

        if (recipe.category && !categorySlugs.has(recipe.category)) {
            add("category", `There's no category "${recipe.category}".`, { kind: "category", slug: recipe.category });
        }
        for (const slug of recipe.alsoIn) {
            if (!categorySlugs.has(slug)) add("alsoIn", `There's no category "${slug}".`, { kind: "category", slug });
        }
        for (const scale of recipe.scales) {
            if (!scaleById.has(scale)) add("scales", `There's no scale "${scale}".`, { kind: "scale", scale });
        }

        /** The first problem with one token, or null if it names a level of a scale this recipe uses. */
        const tokenProblem = (token: string): [string, Target] | null => {
            const parsed = parseToken(token);
            if (!parsed) return null; // The schema refuses malformed tokens.
            const { scale, level } = parsed;
            const known = scaleById.get(scale);
            if (!recipe.scales.includes(scale)) {
                const name = known?.name ?? scale;
                return [
                    `${name} isn't one of this recipe's scales. Add it to the recipe's scales, or untag it.`,
                    {
                        kind: "unused-scale",
                        scale,
                    },
                ];
            }
            if (!known) return [`There's no scale "${scale}".`, { kind: "scale", scale }];
            if (!known.levels.some((l) => l.id === level)) {
                return [`${known.name} has no level "${level}".`, { kind: "level", scale, level }];
            }
            return null;
        };
        const checkTokens = (path: string, tokens: string[]) => {
            for (const token of tokens) {
                const problem = tokenProblem(token);
                if (problem) {
                    add(path, problem[0], problem[1]);
                    return; // One error per field is enough to find it.
                }
            }
        };

        recipe.ingredients.forEach((line, j) => checkTokens(`ingredients.${j}.levels`, line.levels));
        recipe.steps.forEach((line, j) => checkTokens(`steps.${j}.levels`, line.levels));
        recipe.notes.forEach((note, j) => checkTokens(`notes.${j}.level`, [note.level]));
        recipe.overrides.forEach((override, j) => checkTokens(`overrides.${j}.level`, [override.level]));
    });
    return problems;
};

/** "a", "a and b", "a, b and c". */
export const listOf = (items: string[]) =>
    items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

/** A refused change: why, and the fields at fault. */
export type ContentProblem = { message: string; fieldErrors: FieldError[] };

/**
 * Checks content across sections, as it would be after saving the `saving` section. Returns why it's refused, or null
 * if it holds. A recipes save points at the fields at fault. A categories or scales save can't point at what it
 * removed, so it names the recipes that still use it, flagging the list (or the scale's levels). `before` is the
 * content as stored, so a removed category or level can be called by its name.
 */
export const checkContent = (
    content: Content,
    { saving = "recipes", before }: { saving?: SectionKey; before?: Content } = {},
): ContentProblem | null => {
    const problems = referenceProblems(content);
    if (!problems.length) return null;

    if (saving !== "categories" && saving !== "scales") {
        return {
            message:
                "Some recipes point at categories, scales or levels that don't exist, or are tagged with levels of a " +
                "scale they don't use. Nothing was saved.",
            fieldErrors: problems.map(({ path, message }) => ({ path, message })),
        };
    }

    // Group the recipes by what they still use, in the order found.
    const groups = new Map<string, { label: string; path: string; recipes: Recipe[] }>();
    const group = (key: string, label: string, path: string, recipe: Recipe) => {
        const entry = groups.get(key) ?? { label, path, recipes: [] };
        if (!entry.recipes.includes(recipe)) entry.recipes.push(recipe);
        groups.set(key, entry);
    };
    const oldScale = (id: string) => before?.scales.scales.find((s) => s.id === id);
    for (const { recipe, target } of problems) {
        if (target.kind === "category") {
            const name = before?.categories.categories.find((c) => c.slug === target.slug)?.name ?? target.slug;
            group(`category:${target.slug}`, `The category “${name}”`, "categories", recipe);
        } else if (target.kind === "level") {
            const scaleIndex = content.scales.scales.findIndex((s) => s.id === target.scale);
            const scale = content.scales.scales[scaleIndex];
            const level = oldScale(target.scale)?.levels.find((l) => l.id === target.level)?.name ?? target.level;
            group(
                `level:${target.scale}:${target.level}`,
                `${scale.name}: ${level}`,
                `scales.${scaleIndex}.levels`,
                recipe,
            );
        } else {
            // A removed scale (an unused-scale tag only comes from a recipes save).
            const name = oldScale(target.scale)?.name ?? target.scale;
            group(`scale:${target.scale}`, `The ${name} scale`, "scales", recipe);
        }
    }
    const sentences = [...groups.values()].map(
        (g) => `${g.label} is still used by ${listOf(g.recipes.map((r) => r.name))}.`,
    );
    const fieldErrors: FieldError[] = [];
    for (const g of groups.values()) {
        const message = `${g.label} is still used by ${listOf(g.recipes.map((r) => r.name))}.`;
        const existing = fieldErrors.find((e) => e.path === g.path);
        if (existing) existing.message += ` ${message}`;
        else fieldErrors.push({ path: g.path, message });
    }
    return {
        message: `${sentences.join(" ")} Change ${new Set(problems.map((p) => p.recipe)).size > 1 ? "those recipes" : "that recipe"} first. Nothing was saved.`,
        fieldErrors,
    };
};

/**
 * Things to point out about content that's accepted anyway (design.md Decision 6c). A warning never refuses, delays
 * or changes a save. There are none yet: add-meals adds the first, for meal spots set too close together.
 */
export const warnContent = (content: Content): FieldError[] => {
    void content;
    return [];
};
