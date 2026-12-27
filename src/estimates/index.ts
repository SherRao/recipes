import { cacheLife, cacheTag } from "next/cache";
import { contentTag, getRecipes } from "@/content";
import type { Estimates } from "./effective";
import { currentEstimates, getEstimatesStore } from "./store";

/** The cache tag for estimates. A run that stores one expires it, so the next request shows it. */
export const ESTIMATES_TAG = "estimates";

const read = async (): Promise<Estimates> => {
    "use cache";
    cacheTag(ESTIMATES_TAG, contentTag("recipes"));
    cacheLife("max");
    const [rows, recipes] = await Promise.all([getEstimatesStore().then((s) => s.all()), getRecipes()]);
    return currentEstimates(rows, recipes);
};

/**
 * Every current estimate, by recipe slug, through the Next.js cache. If they can't be read (the store is down, or the
 * database doesn't have the table yet) there are none and the details stay blank: that's decided outside the cached
 * function, so it's never kept.
 */
export const getEstimates = async (): Promise<Estimates> => {
    try {
        return await read();
    } catch (error) {
        console.error("estimates: couldn't be read, so blank details stay blank", error);
        return {};
    }
};
