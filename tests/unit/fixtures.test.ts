import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { sectionKeys, sectionSchemas } from "@/content/schema";
import { fixtures } from "@/content/seed";

describe("the fixtures", () => {
    it.each(sectionKeys)("%s parses with its schema, unchanged", (key) => {
        const parsed = sectionSchemas[key].safeParse(fixtures[key]);
        expect(parsed.error?.issues ?? []).toEqual([]);
        // Parsing adds nothing and drops nothing, so the seed reads back exactly what's written here.
        expect(parsed.data).toEqual(fixtures[key]);
    });

    it("have a checked-in photo for every recipe", () => {
        for (const recipe of fixtures.recipes.recipes) {
            expect(recipe.photo.src).toMatch(/^\/fixtures\/[a-z0-9-]+\.webp$/);
            expect(existsSync(path.join(import.meta.dirname, "../../public", recipe.photo.src)), recipe.slug).toBe(
                true,
            );
        }
    });

    it("include the recipes the specs talk about", () => {
        const slugs = fixtures.recipes.recipes.map((r) => r.slug);
        expect(slugs).toEqual(expect.arrayContaining(["pan-seared-steak", "mapo-tofu", "plain-steamed-rice"]));
        expect(fixtures.categories.categories.map((c) => c.short)).toEqual([
            "bougie",
            "instant",
            "no-cook",
            "mid but slaps",
            "crowd",
        ]);
    });
});
