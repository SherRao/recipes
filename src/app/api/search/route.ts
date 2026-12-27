import { getCategories, getScales } from "@/content";
import { buildVocab } from "@/search/filters";
import { getSearchIndex } from "@/search/search-index";
import type { SearchData } from "@/search/typing";

/**
 * What the home page's box searches in the browser while someone types (redesign-home-page design.md Decision 2): the
 * whole index and the words requests can name. Everything it reads is cached under the content tags, so it's
 * prerendered and a save refreshes it. It takes no input: what's typed never leaves the browser.
 */
export const GET = async () => {
    const [index, categories, scales] = await Promise.all([getSearchIndex(), getCategories(), getScales()]);
    return Response.json({ index, vocab: buildVocab(categories, scales) } satisfies SearchData);
};
