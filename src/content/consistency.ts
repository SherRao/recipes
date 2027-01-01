import type { FieldError } from "@sherrao/admin-contract";
import { parseSkip, parseToken, type SectionKey } from "./schema";
import { closeSpots, FALLBACK_ASPECT } from "./spots";
import type { Content, Meal, Recipe } from "./types";
import { common } from "./en/common";
import { fill } from "./template";

/*
 * Checks across sections (design.md Decision 5): a recipe can only point at categories, scales and levels that exist,
 * and only tag lines with levels of scales it uses. A meal can only point at categories and recipes that exist, and
 * only skip ingredients its option's recipe has (add-meals design.md Decision 4). Run on the whole content as it would
 * be after a save or restore, so removing something still in use is refused too. The schema has already passed by the
 * time these run.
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
    items.length <= 1
        ? (items[0] ?? "")
        : fill(common.listEnd, { rest: items.slice(0, -1).join(", "), last: items.at(-1)! });

/** What a meal points at that isn't there, or a skip of an ingredient that isn't its option's recipe's. */
type MealTarget =
    | { kind: "category"; slug: string }
    | { kind: "recipe"; slug: string }
    | { kind: "ingredient"; recipe: string; ingredient: string }
    | { kind: "other-recipe" };

/** One reference in a meal that doesn't hold, where it is in the meals section, and the meal it's in. */
export type MealProblem = { path: string; message: string; meal: Meal; target: MealTarget };

/** Every reference in the meals that doesn't hold against the categories and recipes. */
export const mealProblems = ({ categories, recipes, meals }: Content): MealProblem[] => {
    const categorySlugs = new Set(categories.categories.map((c) => c.slug));
    const recipeBySlug = new Map(recipes.recipes.map((r) => [r.slug, r]));
    const problems: MealProblem[] = [];

    meals.meals.forEach((meal, m) => {
        const add = (path: string, message: string, target: MealTarget) =>
            problems.push({ path: `meals.${m}.${path}`, message, meal, target });

        if (meal.category && !categorySlugs.has(meal.category)) {
            add("category", `There's no category "${meal.category}".`, { kind: "category", slug: meal.category });
        }
        for (const slug of meal.alsoIn) {
            if (!categorySlugs.has(slug)) add("alsoIn", `There's no category "${slug}".`, { kind: "category", slug });
        }
        meal.slots.forEach((slot, s) =>
            slot.options.forEach((option, o) => {
                const at = `slots.${s}.options.${o}`;
                const recipe = recipeBySlug.get(option.recipe);
                if (!recipe) {
                    add(`${at}.recipe`, `There's no recipe "${option.recipe}".`, {
                        kind: "recipe",
                        slug: option.recipe,
                    });
                    return; // Its skips can't be checked against a recipe that isn't there.
                }
                option.skip.forEach((skip, k) => {
                    const parsed = parseSkip(skip.ingredient);
                    if (!parsed) return; // The schema refuses malformed skips.
                    const path = `${at}.skip.${k}.ingredient`;
                    if (parsed.recipe !== recipe.slug) {
                        add(path, `Only ingredients of this dish's recipe, ${recipe.name}, count.`, {
                            kind: "other-recipe",
                        });
                    } else if (!recipe.ingredients.some((line) => line.id === parsed.ingredient)) {
                        add(path, `${recipe.name} has no ingredient "${parsed.ingredient}".`, {
                            kind: "ingredient",
                            recipe: recipe.slug,
                            ingredient: parsed.ingredient,
                        });
                    }
                });
            }),
        );
    });
    return problems;
};

/** A refused change: why, and the fields at fault. */
export type ContentProblem = { message: string; fieldErrors: FieldError[] };

/** Whoever still uses something a save removes: a recipe or a meal. */
type User = { kind: "recipe"; item: Recipe } | { kind: "meal"; item: Meal };

/** "that recipe", "those meals", "those recipes and meals". */
const changeFirst = (users: User[]) => {
    const kinds = [...new Set(users.map((u) => u.kind))];
    const many = new Set(users.map((u) => u.item)).size > 1;
    if (kinds.length > 1) return "Change those recipes and meals first.";
    return `Change ${many ? "those" : "that"} ${kinds[0]}${many ? "s" : ""} first.`;
};

/**
 * Checks content across sections, as it would be after saving the `saving` section. Returns why it's refused, or null
 * if it holds. A recipes or meals save points at its own fields at fault. A save that removes something another
 * section still uses can't point at what it removed, so it names the recipes or meals that still use it, flagging the
 * list (or the scale's levels, or the recipe's slug or ingredients). `before` is the content as stored, so a removed
 * category, level or recipe can be called by its name.
 */
export const checkContent = (
    content: Content,
    { saving = "recipes", before }: { saving?: SectionKey; before?: Content } = {},
): ContentProblem | null => {
    const problems = referenceProblems(content);
    const inMeals = mealProblems(content);
    if (!problems.length && !inMeals.length) return null;

    // Problems in the section being saved: flag its fields.
    const flagged: FieldError[] = [];
    const intro: string[] = [];
    const flag = (list: { path: string; message: string }[]) =>
        flagged.push(...list.map(({ path, message }) => ({ path, message })));

    // Problems a save causes elsewhere: name who's affected, grouped by what they still use, in the order found.
    const groups = new Map<string, { label: string; verb: string; path: string; users: User[] }>();
    const group = (key: string, label: string, path: string, user: User, verb = "used") => {
        const entry = groups.get(key) ?? { label, verb, path, users: [] };
        if (!entry.users.some((u) => u.item === user.item)) entry.users.push(user);
        groups.set(key, entry);
    };
    const categoryLabel = (slug: string) =>
        `The category “${before?.categories.categories.find((c) => c.slug === slug)?.name ?? slug}”`;

    if (saving === "categories" || saving === "scales") {
        const oldScale = (id: string) => before?.scales.scales.find((s) => s.id === id);
        for (const { recipe, target } of problems) {
            const user: User = { kind: "recipe", item: recipe };
            if (target.kind === "category") {
                group(`category:${target.slug}`, categoryLabel(target.slug), "categories", user);
            } else if (target.kind === "level") {
                const scaleIndex = content.scales.scales.findIndex((s) => s.id === target.scale);
                const scale = content.scales.scales[scaleIndex];
                const level = oldScale(target.scale)?.levels.find((l) => l.id === target.level)?.name ?? target.level;
                group(
                    `level:${target.scale}:${target.level}`,
                    `${scale.name}: ${level}`,
                    `scales.${scaleIndex}.levels`,
                    user,
                );
            } else {
                // A removed scale (an unused-scale tag only comes from a recipes save).
                const name = oldScale(target.scale)?.name ?? target.scale;
                group(`scale:${target.scale}`, `The ${name} scale`, "scales", user);
            }
        }
        // Meals never name a level, so only a categories save can break one.
        for (const { meal, target } of inMeals) {
            if (saving !== "categories" || target.kind !== "category") continue;
            group(`category:${target.slug}`, categoryLabel(target.slug), "categories", { kind: "meal", item: meal });
        }
    } else {
        if (problems.length) {
            intro.push(
                "Some recipes point at categories, scales or levels that don't exist, or are tagged with levels of a " +
                    "scale they don't use.",
            );
            flag(problems);
        }
        if (saving === "recipes") {
            const recipesBefore = before?.recipes.recipes ?? [];
            const recipesNow = content.recipes.recipes;
            /** A removed recipe's slug field if it was re-slugged in place, otherwise the list. */
            const removedPath = (slug: string) => {
                const i = recipesBefore.findIndex((r) => r.slug === slug);
                const now = recipesNow[i];
                const renamed = i >= 0 && now && !recipesBefore.some((r) => r.slug === now.slug);
                return renamed ? `recipes.${i}.slug` : "recipes";
            };
            for (const { meal, target } of inMeals) {
                const user: User = { kind: "meal", item: meal };
                if (target.kind === "recipe") {
                    const name = recipesBefore.find((r) => r.slug === target.slug)?.name ?? target.slug;
                    group(`recipe:${target.slug}`, name, removedPath(target.slug), user);
                } else if (target.kind === "ingredient") {
                    const i = recipesNow.findIndex((r) => r.slug === target.recipe);
                    const token = `${target.recipe}/${target.ingredient}`;
                    group(`skip:${token}`, token, `recipes.${i}.ingredients`, user, "skipped");
                }
                // A meal's own categories or skips of another recipe can't be broken by a recipes save.
            }
        } else if (inMeals.length) {
            intro.push(
                "Some meals point at categories, recipes or ingredients that don't exist, or skip ingredients of " +
                    "another recipe.",
            );
            flag(inMeals);
        }
    }

    if (!flagged.length && !groups.size) return null; // Only problems this save can't have caused.
    const sentence = (g: { label: string; verb: string; users: User[] }) =>
        `${g.label} is still ${g.verb} by ${listOf(g.users.map((u) => u.item.name))}.`;
    const fieldErrors = [...flagged];
    for (const g of groups.values()) {
        const existing = fieldErrors.find((e) => e.path === g.path);
        if (existing) existing.message += ` ${sentence(g)}`;
        else fieldErrors.push({ path: g.path, message: sentence(g) });
    }
    const users = [...groups.values()].flatMap((g) => g.users);
    const named = groups.size ? [...[...groups.values()].map(sentence), changeFirst(users)] : [];
    return { message: [...intro, ...named, "Nothing was saved."].join(" "), fieldErrors };
};

/** A photo's pixel size, if it could be read. */
export type SizeOf = (src: string) => { width: number; height: number } | undefined;

/**
 * Things to point out about content that's accepted anyway (design.md Decision 6c). A warning never refuses, delays
 * or changes a save.
 *
 * Meal spots too close for both their insets (add-meals design.md Decision 11, A): if both dishes are swapped, the page
 * moves the later one's inset aside. Flagged at the later slot's spot, once per close pair. Distances are measured on
 * the meal's photo in its own proportions, from `sizeOf` (3:2 when its size can't be read).
 */
export const warnContent = (content: Content, sizeOf: SizeOf = () => undefined): FieldError[] =>
    content.meals.meals.flatMap((meal, m) => {
        const size = sizeOf(meal.photo.src);
        const aspect = size && size.width > 0 && size.height > 0 ? size.width / size.height : FALLBACK_ASPECT;
        return closeSpots(meal, aspect).map(({ slot, earlier }) => ({
            path: `meals.${m}.slots.${slot}.spot`,
            message: `Close to the ${meal.slots[earlier].name.toLowerCase()} spot: if both are swapped, the page moves this inset aside.`,
        }));
    });
