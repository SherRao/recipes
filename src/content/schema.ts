import { z } from "zod";

/**
 * The shape of every piece of site content (design.md Decisions 2 and 3). Saves through the content API are validated
 * with these schemas, the site validates what it reads with them, and the TypeScript types in `types.ts` are inferred
 * from them. Whether a recipe's categories, scales and level tags exist is checked across sections, in
 * `consistency.ts`.
 */

const text = z.string().trim().min(1, "Required");
const optionalText = z.string().trim().optional();

const BASE = "https://x.invalid";

/**
 * A path on this site. Resolved the way a browser would, so "//host", "/\host" and "/<tab>/host" (all read as
 * another host) are rejected.
 */
const isSitePath = (v: string) => {
    if (!v.startsWith("/")) return false;
    try {
        return new URL(v, BASE).origin === BASE;
    } catch {
        return false;
    }
};

/**
 * Whether a host is in Vercel Blob. next.config.ts narrows what next/image loads to this site's own store. This stays
 * wider because reads use it too, and a preview with its own store must still accept content copied from production.
 */
const isImageHost = (host: string) => host.endsWith(".public.blob.vercel-storage.com");

/** Whether a URL is a file in Blob storage: one uploaded from the admin panel. */
export const isBlobUrl = (v: string) => URL.canParse(v) && isImageHost(new URL(v).hostname);

/** An image for next/image: a site-relative path or an upload in Blob storage. Any other host would fail to render. */
const imageSrc = text.refine((v) => {
    if (!v) return true; // "Required" already says it.
    if (v.startsWith("/")) return isSitePath(v);
    try {
        const url = new URL(v);
        return url.protocol === "https:" && isImageHost(url.hostname);
    } catch {
        return false;
    }
}, "Use a /path or an uploaded image. Images from other sites can't be shown.");

const webUrl = z.url({ protocol: /^https?$/, error: "Use an http:// or https:// link" });

/** Lowercase words joined by dashes, like "pan-seared-steak". Used for every slug and id. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const slug = z.string().trim().regex(SLUG, "Lowercase words joined by dashes, like pan-seared-steak");

/**
 * Words the site's addresses use for something other than a scale: a scale's id is its key in a dish page's address
 * (`?richness=fat-ass`), so it can't be one of these. Held in one list from the start, including the later changes'
 * words, so none of them has to tighten the schema under stored content: `serves` (this change), `with`
 * (add-meals), and the search words (add-prompt-search).
 */
export const RESERVED_ADDRESS_WORDS = [
    "serves",
    "with",
    "q",
    "via",
    "kind",
    "cat",
    "time",
    "hands",
    "cost",
    "has",
    "without",
    "feeds",
    "travels",
    "kw",
] as const;

/** A level's token, `<scale id>:<level id>` like "richness:fat-ass". Ids have no colon, so it splits cleanly. */
export const TOKEN = /^([a-z0-9]+(?:-[a-z0-9]+)*):([a-z0-9]+(?:-[a-z0-9]+)*)$/;
const token = z.string().trim().regex(TOKEN, "A level, written scale:level, like richness:fat-ass");

export const levelToken = (scale: string, level: string) => `${scale}:${level}`;

/** The scale and level a token names, or null if it isn't one. */
export const parseToken = (value: string) => {
    const match = TOKEN.exec(value);
    return match ? { scale: match[1], level: match[2] } : null;
};

/** Flags every item after the first whose `key` repeats an earlier one, for a list's `superRefine`. */
const unique =
    <T>(key: (item: T) => string, field: string, message: string) =>
    (list: T[], ctx: z.RefinementCtx) => {
        const seen = new Set<string>();
        list.forEach((item, i) => {
            const k = key(item);
            if (seen.has(k)) ctx.addIssue({ code: "custom", message, path: [i, field] });
            seen.add(k);
        });
    };

/** A multiselect's values: no duplicates. A missing value reads as none. */
const choices = <T extends z.ZodType<string>>(value: T, message: string) =>
    z
        .array(value)
        .default([])
        .superRefine((list, ctx) => {
            if (new Set(list).size !== list.length) ctx.addIssue({ code: "custom", message });
        });

const levelTags = choices(token, "A level is tagged twice");

const positive = z.number("Enter a number").positive("Must be more than 0");
const minutes = z.number("Enter a number").int("Whole minutes").positive("Must be more than 0");
const cost = z.union([z.literal(1), z.literal(2), z.literal(3)], { error: "1 ($), 2 ($$) or 3 ($$$)" });

/** Percent across or down an image. */
const percent = z.number("Enter a number from 0 to 100").min(0, "From 0 to 100").max(100, "From 0 to 100");

/**
 * A point on an image (the contract's `point` kind): percent across and percent down, both always present, nothing
 * else. Left out when no point is set.
 */
export const pointSchema = z.strictObject({ x: percent, y: percent }, { error: "Set a point, or clear it" });

export const siteSchema = z.object({
    /** The site's name, as the header and the document titles show it. */
    name: text,
    tagline: text,
    /** The home page's intro, above the gallery. */
    intro: text,
    /** The description for link previews and search results. */
    description: text,
    /** The public origin, for metadata and the admin panel's "View site". */
    url: webUrl,
});

export const categorySchema = z.object({
    /** The category's address (`/categories/<slug>`). Recipes refer to it by this, so renaming keeps them in it. */
    slug,
    /** The owner's whole sentence, shown on its tile and as its page's heading. */
    name: text,
    /** The chip label, like "bougie". */
    short: text.max(24, "Keep the chip label to 24 characters"),
    blurb: text,
});

export const categoriesSchema = z.object({
    categories: z.array(categorySchema).superRefine(unique((c) => c.slug, "slug", "Another category has this slug")),
});

export const levelSchema = z.object({ id: slug, name: text, default: z.boolean() });

export const scaleSchema = z.object({
    id: slug.refine(
        (v) => !(RESERVED_ADDRESS_WORDS as readonly string[]).includes(v),
        "The site's addresses already use this word. Pick another id.",
    ),
    name: text,
    levels: z
        .array(levelSchema)
        .min(2, "A scale needs at least two levels")
        .superRefine(unique((l) => l.id, "id", "Another level of this scale has this id"))
        .superRefine((levels, ctx) => {
            const defaults = levels.filter((l) => l.default).length;
            if (levels.length >= 2 && defaults !== 1) {
                ctx.addIssue({ code: "custom", message: "Mark exactly one level as the default" });
            }
        }),
});

export const scalesSchema = z.object({
    scales: z.array(scaleSchema).superRefine(unique((s) => s.id, "id", "Another scale has this id")),
});

export const photoSchema = z.object(
    {
        src: imageSrc,
        alt: z.string("Describe the photo").trim().min(1, "Describe the photo for people who can't see it"),
        /** The spot that stays in view when the photo is cropped. The centre when left out. */
        focus: pointSchema.optional(),
    },
    { error: "Add a photo" },
);

export const ingredientSchema = z
    .object({
        /** Unique in the recipe and never regenerated, so other content can point at this line. */
        id: slug,
        quantity: positive.optional(),
        /** The upper end of a range, like the 3 in "2 to 3". */
        quantityMax: positive.optional(),
        /** As written: "tbsp", "g", "cloves". Never converted. */
        unit: optionalText,
        item: text,
        /** "patted dry" */
        note: optionalText,
        levels: levelTags,
    })
    .superRefine((line, ctx) => {
        if (line.quantityMax === undefined) return;
        if (line.quantity === undefined) {
            ctx.addIssue({ code: "custom", message: "Add the lower amount too", path: ["quantity"] });
        } else if (line.quantityMax <= line.quantity) {
            ctx.addIssue({ code: "custom", message: "Must be more than the amount", path: ["quantityMax"] });
        }
    });

export const stepSchema = z.object({ text, levels: levelTags });

/** Flags a hands-on time longer than the total time, when both are set. */
const handsOnWithinTotal = (d: { totalMinutes?: number; handsOnMinutes?: number }, ctx: z.RefinementCtx) => {
    if (d.totalMinutes !== undefined && d.handsOnMinutes !== undefined && d.handsOnMinutes > d.totalMinutes) {
        ctx.addIssue({ code: "custom", message: "Can't be more than the total time", path: ["handsOnMinutes"] });
    }
};

export const noteSchema = z.object({ level: token, text });

export const overrideSchema = z
    .object({
        level: token,
        totalMinutes: minutes.optional(),
        handsOnMinutes: minutes.optional(),
        cost: cost.optional(),
    })
    .superRefine(handsOnWithinTotal);

export const detailsSchema = z
    .object({
        /** The base the servings word scales from. */
        serves: z.number("Enter a number").int("A whole number").positive("Must be more than 0"),
        totalMinutes: minutes.optional(),
        handsOnMinutes: minutes.optional(),
        cost: cost.optional(),
        travelsWell: z.boolean().optional(),
        holdsHours: positive.optional(),
    })
    .superRefine(handsOnWithinTotal);

export const recipeSchema = z
    .object({
        /** The address (`/recipes/<slug>`). Never regenerated from the name. */
        slug,
        name: text,
        /** Plain text. Paragraphs are split on blank lines. */
        story: text,
        photo: photoSchema,
        /** The main category's slug, or "" for none (hidden from browsing). */
        category: z.union([z.literal(""), slug]).default(""),
        /** Extra categories. */
        alsoIn: choices(slug, "A category is listed twice"),
        /** Scale ids, in the order the title names their levels. */
        scales: choices(slug, "A scale is listed twice"),
        details: detailsSchema,
        ingredients: z
            .array(ingredientSchema)
            .min(1, "Add at least one ingredient")
            .superRefine(unique((l) => l.id, "id", "Another ingredient in this recipe has this id")),
        steps: z.array(stepSchema).min(1, "Add at least one step"),
        notes: z
            .array(noteSchema)
            .default([])
            .superRefine(unique((n) => n.level, "level", "This level already has a note")),
        overrides: z
            .array(overrideSchema)
            .default([])
            .superRefine(unique((o) => o.level, "level", "This level already has an override")),
    })
    .superRefine((recipe, ctx) => {
        if (recipe.alsoIn.length && !recipe.category) {
            ctx.addIssue({
                code: "custom",
                message: "Pick a main category before adding extra ones",
                path: ["category"],
            });
        }
        if (recipe.category && recipe.alsoIn.includes(recipe.category)) {
            ctx.addIssue({ code: "custom", message: "The main category is already included", path: ["alsoIn"] });
        }
    });

export const recipesSchema = z.object({
    recipes: z.array(recipeSchema).superRefine(unique((r) => r.slug, "slug", "Another recipe has this slug")),
});

export const sectionSchemas = {
    site: siteSchema,
    categories: categoriesSchema,
    scales: scalesSchema,
    recipes: recipesSchema,
} as const;

export type SectionKey = keyof typeof sectionSchemas;
export const sectionKeys = Object.keys(sectionSchemas) as SectionKey[];
export type SectionData<K extends SectionKey> = z.infer<(typeof sectionSchemas)[K]>;
export type Content = { [K in SectionKey]: SectionData<K> };

/** Own keys only: `in` would also accept names every object inherits, like "constructor" or "toString". */
export const isSectionKey = (key: string): key is SectionKey => Object.hasOwn(sectionSchemas, key);
