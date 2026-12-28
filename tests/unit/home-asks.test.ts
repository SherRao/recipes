import { describe, expect, it } from "vitest";
import { fixtures } from "@/content/seed";
import { getAiSettings } from "@/lib/ai";
import { buildVocab } from "@/search/filters";
import { interpretRequest } from "@/search/interpret";
import { knownWords } from "@/search/keyword-parser";
import { search } from "@/search/match";
import { buildSearchIndex } from "@/search/search-index";

const { categories } = fixtures.categories;
const { scales } = fixtures.scales;
const vocab = buildVocab(categories, scales);
const index = buildSearchIndex({ categories, scales, recipes: fixtures.recipes.recipes });

describe("the seeded example asks", () => {
    it.each([
        ["bougie in 30 mins", "Pan-seared steak"],
        ["something with mushrooms", "Mapo tofu"],
        ["cheap instant", "Shin ramyun, but fancy"],
        ["something with rice", "Mapo tofu"],
    ])("“%s” finds %s with AI search off", async (ask, name) => {
        const { filters, via } = await interpretRequest(ask, {
            vocab,
            known: knownWords(index, vocab),
            settings: { ...getAiSettings().search, mode: "off" },
            apiKey: undefined,
            limited: true,
            visitor: "someone",
        });
        expect(via).toBe("kw");
        expect(search(index, filters).map((r) => r.entry.name)).toContain(name);
    });

    it("are the ones checked above", () => {
        expect(fixtures.site.asks).toEqual([
            "bougie in 30 mins",
            "something with mushrooms",
            "cheap instant",
            "something with rice",
        ]);
    });
});
