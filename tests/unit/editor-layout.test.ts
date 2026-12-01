import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as manifest } from "@/app/api/admin/v1/manifest/route";
import { editorLayout, type Field } from "@/content/editor-layout";
import { createFixturesRepository, setRepository } from "@/content/repository";
import { sectionSchemas } from "@/content/schema";
import { fixtures } from "@/content/seed";
import type { Manifest } from "@/lib/admin-contract";
import { saveSectionCore } from "@/lib/content-admin";
import { call, TEST_SECRET } from "./admin-api-client";

const layout = () => editorLayout({ categories: fixtures.categories.categories, scales: fixtures.scales.scales });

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
});
