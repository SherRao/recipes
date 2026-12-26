import { cacheLife, cacheTag } from "next/cache";
import { contentTag, getCategories, getRecipes } from "@/content";
import { gallery } from "@/content/select";
import type { Category, Recipe } from "@/content/types";

/*
 * Today's picks (redesign-home-page design.md Decision 3): the dishes that float round the search box. The same for
 * everyone on a given day, and worked out from the date alone, so nothing is stored.
 */

/** Where the site's days start and end. */
export const SITE_TIMEZONE = "America/Toronto";

export const MAX_PICKS = 8;

/** The date where the site lives, like "2026-12-25". */
export const siteDate = (now: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: SITE_TIMEZONE }).format(now);

const rotate = <T>(list: T[], by: number) => [...list.slice(by % list.length), ...list.slice(0, by % list.length)];

/**
 * Up to eight recipes for a date ("2026-12-25"): one from each category in turn, so the vibes mix. Each day both the
 * categories and the recipes in each move on by one, so the next day never starts with the same dish. Only recipes
 * with a category, each once, under its main one.
 */
export const todaysPicks = (recipes: Recipe[], categories: Category[], date: string): Recipe[] => {
    const groups = gallery(categories, recipes);
    if (!groups.length) return [];
    const day = Math.floor(Date.parse(date) / 86_400_000);
    const turns = rotate(groups, day).map((g) => rotate(g.recipes, day));
    const longest = Math.max(...turns.map((t) => t.length));
    return Array.from({ length: longest }, (_, i) => turns.flatMap((t) => t[i] ?? []))
        .flat()
        .slice(0, MAX_PICKS);
};

/** Today's picks. Kept for under an hour, so a new day's show soon after midnight and `/` stays prerendered. */
export const getTodaysPicks = async (): Promise<Recipe[]> => {
    "use cache";
    cacheTag(contentTag("recipes"), contentTag("categories"));
    cacheLife({ stale: 300, revalidate: 900, expire: 3600 });
    const [recipes, categories] = await Promise.all([getRecipes(), getCategories()]);
    return todaysPicks(recipes, categories, siteDate(new Date()));
};
