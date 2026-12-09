import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { mealsSchema, sectionKeys, sectionSchemas } from "@/content/schema";
import { fixtures } from "@/content/seed";
import { meals } from "@/content/seed/meals";

const photoExists = (src: string) => existsSync(path.join(import.meta.dirname, "../../public", src));

describe("the fixtures", () => {
    it.each(sectionKeys)("%s parses with its schema, unchanged", (key) => {
        const parsed = sectionSchemas[key].safeParse(fixtures[key]);
        expect(parsed.error?.issues ?? []).toEqual([]);
        // Parsing adds nothing and drops nothing, so the seed reads back exactly what's written here.
        expect(parsed.data).toEqual(fixtures[key]);
    });

    it("meals parses with its schema, unchanged", () => {
        const parsed = mealsSchema.safeParse(meals);
        expect(parsed.error?.issues ?? []).toEqual([]);
        expect(parsed.data).toEqual(meals);
    });

    it("have a checked-in photo for every recipe and meal", () => {
        for (const { slug, photo } of [...fixtures.recipes.recipes, ...meals.meals]) {
            expect(photo.src).toMatch(/^\/fixtures\/[a-z0-9-]+\.webp$/);
            expect(photoExists(photo.src), slug).toBe(true);
        }
    });

    it("include Steak night with its steak, mash, steamed rice, veg and sauce options", () => {
        const steakNight = meals.meals.find((m) => m.slug === "steak-night")!;
        const options = steakNight.slots.map((s) => s.options.map((o) => o.recipe));
        expect(options).toEqual([
            ["pan-seared-steak"],
            ["restaurant-mash", "plain-steamed-rice"],
            ["seared-mixed-veg"],
            ["dijon-worcestershire-pan-sauce", "soy-butter-pan-sauce", "gochujang-glaze"],
        ]);
        const slugs = new Set(fixtures.recipes.recipes.map((r) => r.slug));
        for (const recipe of options.flat()) expect(slugs, recipe).toContain(recipe);
        expect(steakNight.gamePlan).toHaveLength(5);
        expect(steakNight.gamePlan.filter((g) => g.when.length).map((g) => g.when)).toEqual([
            ["restaurant-mash"],
            ["plain-steamed-rice"],
        ]);
        // Only bought things are added: the drippings are in the note.
        const veg = steakNight.slots[2].options[0];
        expect(veg.add.map((l) => l.item)).toEqual(["dijon mustard", "worcestershire sauce"]);
        expect(veg.note).toMatch(/drippings/);
    });

    it("give the recipes Steak night names in sentences their short names", () => {
        const short = Object.fromEntries(fixtures.recipes.recipes.map((r) => [r.slug, r.short]));
        expect(short).toMatchObject({
            "pan-seared-steak": "steak",
            "restaurant-mash": "mash",
            "plain-steamed-rice": "rice",
            "seared-mixed-veg": "seared veg",
            "dijon-worcestershire-pan-sauce": "dijon sauce",
            "soy-butter-pan-sauce": "soy-butter sauce",
            "gochujang-glaze": "gochujang glaze",
        });
    });

    it("credit every checked-in photo", () => {
        const credits = readFileSync(path.join(import.meta.dirname, "../../public/fixtures/CREDITS.md"), "utf8");
        for (const file of readdirSync(path.join(import.meta.dirname, "../../public/fixtures"))) {
            if (file.endsWith(".webp")) expect(credits, file).toContain(`\`${file}\``);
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
