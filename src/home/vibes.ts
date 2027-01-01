import { listedCategories, listedIn, mainCategory } from "@/content/select";
import type { Category, Meal, Photo, Recipe } from "@/content/types";
import { common } from "@/content/en/common";
import { gallery } from "@/content/en/gallery";

/** One tile of the vibe sheet: a category, or all recipes. Its count and photo take in meals too. */
export type Vibe = { href: string; name: string; blurb: string; count: number; cover: Photo };

/**
 * Gives each tile a photo from its own list that no other tile uses, as far as the photos go round: earlier tiles get
 * their first choice unless a later one would be left without (augmenting paths). A tile that can't have its own shows
 * its first.
 */
const covers = (lists: Photo[][]): Photo[] => {
    const holder = new Map<string, number>();
    const chosen: Photo[] = lists.map((photos) => photos[0]);
    const place = (tile: number, tried: Set<string>): boolean =>
        lists[tile].some((photo) => {
            if (tried.has(photo.src)) return false;
            tried.add(photo.src);
            const other = holder.get(photo.src);
            if (other !== undefined && !place(other, tried)) return false;
            holder.set(photo.src, tile);
            chosen[tile] = photo;
            return true;
        });
    lists.forEach((_, tile) => place(tile, new Set()));
    return chosen;
};

/**
 * The sheet's tiles: all recipes, then each category with a recipe or a meal in it, in the owner's order. None when
 * nothing is listed.
 */
export const vibes = (categories: Category[], recipes: Recipe[], meals: Meal[]): Vibe[] => {
    // Meals first, as their pages list them.
    const items = [...meals, ...recipes];
    const listed = items.filter((r) => mainCategory(r, categories));
    if (!listed.length) return [];
    const tiles = [
        ...listedCategories(categories, items).map((c) => ({
            href: `/categories/${c.slug}`,
            name: c.short,
            blurb: c.blurb,
            items: listedIn(c.slug, items, categories),
        })),
        // Last to pick its photo, since any will do.
        { href: "/recipes", name: common.allRecipes, blurb: gallery.vibes.allRecipesBlurb, items: listed },
    ];
    const photos = covers(tiles.map((t) => t.items.map((r) => r.photo)));
    const done = tiles.map(({ items: own, ...t }, i) => ({ ...t, count: own.length, cover: photos[i] }));
    return [done[done.length - 1], ...done.slice(0, -1)];
};
