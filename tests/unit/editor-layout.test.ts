import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as manifest } from "@/app/api/admin/v1/manifest/route";
import { editorLayout, type Field } from "@/content/editor-layout";
import { createFixturesRepository, setRepository } from "@/content/repository";
import { sectionSchemas } from "@/content/schema";
import { fixtures } from "@/content/seed";
import type { Manifest } from "@/lib/admin-contract";
import { saveSectionCore } from "@/lib/content-admin";
import { call, TEST_SECRET } from "./admin-api-client";

const layout = () =>
    editorLayout({
        categories: fixtures.categories.categories,
        scales: fixtures.scales.scales,
        recipes: fixtures.recipes.recipes,
    });

/** The field at a dot path of keys through groups and lists, like "recipes.photo.focus". */
const fieldAt = (fields: Field[], path: string): Field => {
    const [key, ...rest] = path.split(".");
    const field = fields.find((f) => f.key === key);
    if (!field) throw new Error(`no field ${key}`);
    if (!rest.length) return field;
    if (field.kind !== "group" && field.kind !== "list") throw new Error(`${key} has no fields`);
    return fieldAt(field.fields, rest.join("."));
};

/**
 * The contract's rule for a point's image: look the dot path up in the object holding the point, then in each
 * enclosing object outward (lists skipped), using the first object that has the path's first key.
 */
const resolveImage = (image: string, enclosing: Record<string, unknown>[]) => {
    const [first, ...rest] = image.split(".");
    const holder = [...enclosing].reverse().find((o) => Object.hasOwn(o, first));
    return rest.reduce<unknown>((v, k) => (v as Record<string, unknown> | undefined)?.[k], holder?.[first]);
};

describe("the editing layout", () => {
    it("offers the categories, scales and level tokens as stored", () => {
        const recipes = layout().recipes.fields;
        const options = (path: string) => {
            const f = fieldAt(recipes, path);
            return "options" in f ? f.options.map((o) => o.value) : [];
        };
        const slugs = fixtures.categories.categories.map((c) => c.slug);
        expect(options("recipes.category")).toEqual(["", ...slugs]);
        expect(fieldAt(recipes, "recipes.category")).toMatchObject({
            kind: "select",
            options: [
                { value: "", label: "None: hidden from browsing" },
                ...fixtures.categories.categories.map((c) => ({ value: c.slug, label: c.name })),
            ],
        });
        expect(fieldAt(recipes, "recipes.alsoIn")).toMatchObject({ kind: "multiselect" });
        expect(options("recipes.alsoIn")).toEqual(slugs);
        expect(fieldAt(recipes, "recipes.scales")).toMatchObject({
            kind: "multiselect",
            options: [
                { value: "richness", label: "Richness" },
                { value: "heat", label: "Heat" },
            ],
        });
        const tokens = [
            "richness:healthy",
            "richness:normal",
            "richness:fat-ass",
            "heat:mild",
            "heat:spicy",
            "heat:unhinged",
        ];
        for (const path of ["recipes.ingredients.levels", "recipes.steps.levels"]) {
            expect(fieldAt(recipes, path)).toMatchObject({ kind: "multiselect" });
            expect(options(path)).toEqual(tokens);
        }
        for (const path of ["recipes.notes.level", "recipes.overrides.level"]) {
            expect(fieldAt(recipes, path)).toMatchObject({ kind: "select" });
            expect(options(path)).toEqual(tokens);
        }
        const labels = (fieldAt(recipes, "recipes.ingredients.levels") as Extract<Field, { kind: "multiselect" }>)
            .options;
        expect(labels.map((o) => o.label)).toEqual(expect.arrayContaining(["Richness: Fat-ass", "Heat: Unhinged"]));
    });

    it("edits the focal point as a point on the photo's own src", () => {
        const recipes = layout().recipes.fields;
        expect(fieldAt(recipes, "recipes.photo")).toMatchObject({ kind: "group", label: "Photo" });
        expect(fieldAt(recipes, "recipes.photo.src")).toMatchObject({ kind: "upload", upload: "photo" });
        const focus = fieldAt(recipes, "recipes.photo.focus");
        expect(focus).toEqual({
            kind: "point",
            key: "focus",
            label: "Focal point",
            image: "src",
            hint: "click the part of the photo that has to stay in view; blank: centre",
        });
        const mapo = fixtures.recipes.recipes.find((r) => r.slug === "mapo-tofu")!;
        const image = (focus as Extract<Field, { kind: "point" }>).image;
        expect(resolveImage(image, [mapo as unknown as Record<string, unknown>, mapo.photo])).toBe(mapo.photo.src);
    });

    it("hints the chip label, edits ingredient ids as slugs from the item, and levels with a default checkbox", () => {
        const l = layout();
        expect(fieldAt(l.categories.fields, "categories.short")).toMatchObject({
            hint: "the chip label, like bougie",
        });
        expect(fieldAt(l.recipes.fields, "recipes.ingredients.id")).toMatchObject({ kind: "slug", from: "item" });
        expect(fieldAt(l.scales.fields, "scales.levels.default")).toMatchObject({ kind: "checkbox" });
    });

    it("edits the home page's words: a multiline story and a list of asks, and says where the tagline shows", () => {
        const { fields } = layout().site;
        // Every key the site stores can be edited.
        expect(fields.map((f) => f.key).sort()).toEqual(Object.keys(fixtures.site).sort());
        expect(fieldAt(fields, "headline")).toMatchObject({ kind: "text" });
        expect(fieldAt(fields, "lede")).toMatchObject({ kind: "text" });
        expect(fieldAt(fields, "story")).toMatchObject({ kind: "text", multiline: true });
        expect(fieldAt(fields, "asks")).toEqual({ kind: "strings", key: "asks", label: "Example asks", item: "ask" });
        expect(fieldAt(fields, "intro")).toMatchObject({ label: "All recipes intro" });
    });

    it("starts new items as something the schema can fix field by field", () => {
        const recipes = fieldAt(layout().recipes.fields, "recipes") as Extract<Field, { kind: "list" }>;
        const parsed = sectionSchemas.recipes.safeParse({ recipes: [recipes.empty] });
        // A blank recipe fails only on what the owner has to fill in.
        expect(parsed.error?.issues.map((i) => i.path.join(".")).sort()).toEqual(
            [
                "recipes.0.slug",
                "recipes.0.name",
                "recipes.0.story",
                "recipes.0.photo.src",
                "recipes.0.photo.alt",
                "recipes.0.ingredients.0.id",
                "recipes.0.ingredients.0.item",
                "recipes.0.steps.0.text",
            ].sort(),
        );
    });
});

describe("the layout in the manifest", () => {
    beforeEach(() => {
        vi.stubEnv("ADMIN_API_SECRETS", TEST_SECRET);
        vi.stubEnv("CONTENT_SOURCE", "fixtures");
        vi.stubEnv("VERCEL", "");
        setRepository(createFixturesRepository());
    });
    afterEach(() => {
        vi.unstubAllEnvs();
        setRepository(undefined);
    });

    it("offers a newly saved category as a main and an extra category", async () => {
        const categories = structuredClone(fixtures.categories);
        categories.categories.push({ slug: "drinks", name: "Drinks, mostly.", short: "drinks", blurb: "soon." });
        expect(await saveSectionCore("categories", categories, "0")).toMatchObject({ ok: true });

        const body = (await (await call(manifest, "/manifest")).json()) as Manifest;
        const recipes = body.sections.find((s) => s.key === "recipes")!.fields as Field[];
        const values = (path: string) =>
            (fieldAt(recipes, path) as Extract<Field, { kind: "select" | "multiselect" }>).options.map((o) => o.value);
        expect(values("recipes.category")).toContain("drinks");
        expect(values("recipes.alsoIn")).toContain("drinks");
    });

    it("has the content sections, meals after recipes, then the estimates, at contract version 1", async () => {
        const body = (await (await call(manifest, "/manifest")).json()) as Manifest;
        expect(body.contract).toBe(1);
        expect(body.sections.map((s) => s.key)).toEqual([
            "site",
            "categories",
            "scales",
            "recipes",
            "meals",
            "estimates",
        ]);
        expect(body.sections.at(-2)).toMatchObject({ title: "Meals" });
    });

    it("offers a newly saved recipe as an option, a pairing and a game-plan tag, and its ingredients as skips", async () => {
        const recipes = structuredClone(fixtures.recipes);
        const fries = structuredClone(recipes.recipes.find((r) => r.slug === "crispy-smashed-potatoes")!);
        Object.assign(fries, { slug: "truffle-fries", name: "Truffle fries", category: "", alsoIn: [] });
        recipes.recipes.push(fries);
        expect(await saveSectionCore("recipes", recipes, "0")).toMatchObject({ ok: true });

        const body = (await (await call(manifest, "/manifest")).json()) as Manifest;
        const meals = body.sections.find((s) => s.key === "meals")!.fields as Field[];
        const values = (path: string) =>
            (fieldAt(meals, path) as Extract<Field, { kind: "select" | "multiselect" }>).options.map((o) => o.value);
        for (const path of [
            "meals.slots.options.recipe",
            "meals.slots.options.pairsWith",
            "meals.slots.options.clashesWith",
            "meals.gamePlan.when",
        ]) {
            expect(values(path), path).toContain("truffle-fries");
        }
        expect(values("meals.slots.options.skip.ingredient")).toContain("truffle-fries/baby-potatoes");
    });
});

describe("the meals layout", () => {
    const meals = () => layout().meals.fields;
    const options = (path: string) =>
        (fieldAt(meals(), path) as Extract<Field, { kind: "select" | "multiselect" }>).options;

    it("offers every fixture recipe, by name, as an option, a pairing, a clash and a game-plan tag", () => {
        const slugs = fixtures.recipes.recipes.map((r) => r.slug).sort();
        const picked = (path: string) =>
            options(path)
                .map((o) => o.value)
                .filter(Boolean)
                .sort();
        for (const path of [
            "meals.slots.options.recipe",
            "meals.slots.options.pairsWith",
            "meals.slots.options.clashesWith",
            "meals.gamePlan.when",
        ]) {
            expect(picked(path), path).toEqual(slugs);
        }
        expect(fieldAt(meals(), "meals.slots.options.pairsWith")).toMatchObject({ kind: "multiselect" });
        expect(options("meals.slots.options.recipe")[0]).toEqual({ value: "", label: "Pick a recipe" });
        expect(options("meals.slots.options.recipe")).toContainEqual({
            value: "plain-steamed-rice",
            label: "Plain steamed rice",
        });
    });

    it('offers skips as "Recipe: item", with seared-mixed-veg/olive-oil and a blank first option', () => {
        expect(fieldAt(meals(), "meals.slots.options.skip")).toMatchObject({ kind: "list" });
        const skips = options("meals.slots.options.skip.ingredient");
        expect(skips[0]).toEqual({ value: "", label: "Pick an ingredient" });
        expect(skips).toContainEqual({ value: "seared-mixed-veg/olive-oil", label: "Seared mixed veg: olive oil" });
        const total = fixtures.recipes.recipes.reduce((n, r) => n + r.ingredients.length, 0);
        expect(skips).toHaveLength(total + 1);
        // Sorted by recipe name, then in the recipe's own order.
        const veg = skips.filter((o) => String(o.value).startsWith("seared-mixed-veg/")).map((o) => o.value);
        expect(veg).toEqual(
            fixtures.recipes.recipes
                .find((r) => r.slug === "seared-mixed-veg")!
                .ingredients.map((l) => `seared-mixed-veg/${l.id}`),
        );
    });

    it("edits the photo's focal point on its own src, and each slot's spot on the meal's photo", () => {
        expect(fieldAt(meals(), "meals.photo")).toMatchObject({ kind: "group", label: "Photo" });
        expect(fieldAt(meals(), "meals.photo.focus")).toMatchObject({ kind: "point", image: "src" });
        const spot = fieldAt(meals(), "meals.slots.spot");
        expect(spot).toMatchObject({ kind: "point", label: "Spot on the photo", image: "photo.src" });
        const steakNight = fixtures.meals.meals[0];
        const image = (spot as Extract<Field, { kind: "point" }>).image;
        expect(
            resolveImage(image, [
                steakNight as unknown as Record<string, unknown>,
                steakNight.slots[1] as unknown as Record<string, unknown>,
            ]),
        ).toBe("/fixtures/steak-night.webp");
    });

    it("has a small inset checkbox after each slot's spot, unticked in a new slot", () => {
        const slots = fieldAt(meals(), "meals.slots") as Extract<Field, { kind: "list" }>;
        const keys = slots.fields.map((f) => f.key);
        expect(keys.slice(keys.indexOf("spot"))).toEqual(["spot", "smallInset", "options"]);
        expect(fieldAt(meals(), "meals.slots.smallInset")).toMatchObject({ kind: "checkbox", label: "Small inset" });
        expect(slots.empty).toMatchObject({ smallInset: false });
    });

    it("says both times are set together, and are added up when blank", () => {
        for (const key of ["totalMinutes", "handsOnMinutes"]) {
            expect(fieldAt(meals(), `meals.details.${key}`)).toMatchObject({
                hint: "Minutes. Set both times or neither. blank: added up from the dishes",
            });
        }
    });

    it("hints the added lines, the game plan tags and the recipes' short name", () => {
        expect(fieldAt(meals(), "meals.slots.options.add.item")).toMatchObject({
            hint: "things you buy for this meal, like dijon; pan drippings go in the note",
        });
        expect(fieldAt(meals(), "meals.slots.options.add").kind).toBe("list");
        expect(() => fieldAt(meals(), "meals.slots.options.add.levels")).toThrow();
        expect(fieldAt(meals(), "meals.gamePlan.when")).toMatchObject({
            kind: "multiselect",
            hint: "show this step only when one of these is picked; none ticked: always shown",
        });
        expect(fieldAt(meals(), "meals.details.cost")).toMatchObject({
            kind: "select",
            options: expect.arrayContaining([{ value: "", label: "Work it out from the dishes" }]),
        });
        const recipes = layout().recipes.fields;
        const list = fieldAt(recipes, "recipes") as Extract<Field, { kind: "list" }>;
        expect(list.fields.map((f) => f.key).slice(0, 2)).toEqual(["name", "short"]);
        expect(fieldAt(recipes, "recipes.short")).toMatchObject({
            kind: "text",
            optional: true,
            hint: "how a meal says it in a sentence, like rice; blank: the name",
        });
    });

    it("has a field for every key Steak night stores", () => {
        const keys = (fields: Field[], prefix = ""): string[] =>
            fields.flatMap((f) => [
                prefix + f.key,
                ...(f.kind === "group" || f.kind === "list" ? keys(f.fields, `${prefix}${f.key}.`) : []),
            ]);
        const stored = (value: unknown, prefix = ""): string[] =>
            Array.isArray(value)
                ? value.flatMap((v) => (typeof v === "object" && v ? stored(v, prefix) : []))
                : Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => [
                      prefix + k,
                      ...(typeof v === "object" && v && !(k === "spot" || k === "focus")
                          ? stored(v, `${prefix}${k}.`)
                          : []),
                  ]);
        const covered = new Set(keys(meals()));
        for (const key of new Set(stored(fixtures.meals))) expect(covered, key).toContain(key);
    });

    it("starts a new meal as something the schema can fix field by field", () => {
        const list = fieldAt(meals(), "meals") as Extract<Field, { kind: "list" }>;
        const parsed = sectionSchemas.meals.safeParse({ meals: [list.empty] });
        expect(parsed.error?.issues.map((i) => i.path.join(".")).sort()).toEqual(
            [
                "meals.0.slug",
                "meals.0.name",
                "meals.0.story",
                "meals.0.photo.src",
                "meals.0.photo.alt",
                "meals.0.slots.0.id",
                "meals.0.slots.0.name",
                "meals.0.slots.0.options.0.recipe",
            ].sort(),
        );
    });
});
