import { describe, expect, it } from "vitest";
import { fixtures } from "@/content/seed";
import { buildVocab } from "@/search/filters";
import { parseKeywords } from "@/search/keyword-parser";
import { search } from "@/search/match";
import { buildSearchIndex } from "@/search/search-index";
import { typedFinds, typedResults, type SearchData } from "@/search/typing";

const { categories } = fixtures.categories;
const { scales } = fixtures.scales;
const data: SearchData = {
    index: buildSearchIndex({ categories, scales, recipes: fixtures.recipes.recipes }),
    vocab: buildVocab(categories, scales),
};
const names = (text: string) => typedResults(text, data).map((r) => r.entry.name);

describe("matches while typing", () => {
    it("give complete words at least what submitting them gives, first and in the same order", () => {
        const requests = [
            ...fixtures.site.asks,
            "steak",
            "mash",
            "cheap",
            "fat-ass steak under 45 min",
            "bougie or crowd",
            "no mushrooms",
            "with butter without cream",
            "something for 4",
            "steamed rice",
            "$",
            "quick instant",
        ];
        for (const request of requests) {
            const submitted = search(data.index, parseKeywords(request, data.vocab)).map((r) => r.entry.name);
            expect(names(request).slice(0, submitted.length), request).toEqual(submitted);
            expect(new Set(names(request)).size, request).toBe(names(request).length);
        }
    });

    it("find the start of a word in a name, a category or an ingredient", () => {
        expect(names("stea")).toContain("Pan-seared steak");
        expect(names("boug")).toContain("Restaurant mash");
        expect(names("mush")).toEqual(["Seared mixed veg", "Mapo tofu"]);
        expect(names("something with mush")).toEqual(["Seared mixed veg", "Mapo tofu"]);
        // The middle of a word isn't its start.
        expect(names("ushroom")).toEqual([]);
    });

    it("put a name that starts with it before an ingredient that does", () => {
        expect(names("sal")[0]).toBe("Cucumber and tomato salad");
        expect(names("sal").length).toBeGreaterThan(1);
    });

    it("keep the words before it as filters", () => {
        expect(names("under 20 min mush")).toEqual(["Seared mixed veg"]);
    });

    it("don't look for what's being left out", () => {
        const without = search(data.index, parseKeywords("no mush", data.vocab)).map((r) => r.entry.name);
        expect(names("no mush")).toEqual(without);
    });

    it("link to the version that has the ingredient", () => {
        const mapo = typedFinds("mush", data).find((f) => f.name === "Mapo tofu");
        expect(mapo).toMatchObject({ href: "/recipes/mapo-tofu?richness=healthy", version: "healthy version" });
    });
});
