import type {
    SectionLayout as ContractSectionLayout,
    Empty,
    Flag,
    LayoutField,
    UploadRules,
} from "@/lib/admin-contract";
import { UPLOADS, type UploadKind } from "@/lib/upload-rules";
import { loadSectionForEditing } from "@/content";
import { levelToken, type SectionKey } from "./schema";
import type { Category, Recipe, Scale } from "./types";

/**
 * What each section's editor shows in the admin panel. Keys and nesting follow src/content/schema.ts; the schema
 * decides what's valid, this only decides how it's edited. It's the contract's layout type (src/lib/admin-contract.ts):
 * plain data, served in the manifest. Choices that come from other content (categories, scales and their levels) are
 * built from the store when the manifest is requested, so they're always current.
 */
export type Field = LayoutField<UploadKind>;
export type SectionLayout = ContractSectionLayout<UploadKind>;
export type { Empty, UploadRules };

const uploadRules = (kind: UploadKind): UploadRules => {
    const { types, accept, maxBytes, prefix, extensions, wrongType } = UPLOADS[kind];
    return { types: [...types], accept, maxBytes, prefix, extensions: { ...extensions }, wrongType };
};

/** The upload kinds an upload field can name, taken from the upload routes' own rules so the two can't disagree. */
export const UPLOAD_KINDS: Record<UploadKind, UploadRules> = { photo: uploadRules("photo") };

/** The lists the admin builds from loaded sections: every entry whose `estimated` is true, from the estimates section. */
export const FLAGS: Flag[] = [
    {
        key: "estimated",
        title: "Estimated details",
        description: "Everything the AI estimated that you haven't confirmed.",
    },
];

/**
 * The generated estimates section's editor (src/lib/estimates-section.ts). It isn't content, so it isn't one of
 * `sectionKeys`. Only unticking an entry does anything.
 */
export const ESTIMATES_LAYOUT: SectionLayout = {
    title: "Estimated details",
    description:
        'Details the AI guessed because you left them blank. Untick "Still an estimate" and save to keep a value as ' +
        "yours. To change a value, edit the recipe; that replaces the estimate.",
    fields: [
        {
            kind: "list",
            key: "details",
            label: "Details",
            item: "estimate",
            summary: "name",
            fields: [
                { kind: "text", key: "name", label: "Estimate", hint: "for reference, changes here are ignored" },
                { kind: "checkbox", key: "estimated", label: "Still an estimate" },
            ],
            empty: { name: "", estimated: true },
        },
    ],
};

/** What the choices in the recipes and meals editors come from. */
export type LayoutChoices = { categories: Category[]; scales: Scale[]; recipes: Recipe[] };

const site: Field[] = [
    { kind: "text", key: "name", label: "Site name" },
    { kind: "text", key: "headline", label: "Home page headline", hint: "The question over the search box." },
    { kind: "text", key: "lede", label: "Home page line", hint: "One line, under the headline." },
    {
        kind: "text",
        key: "story",
        label: "Why this exists",
        multiline: true,
        hint: "The home page's second screen. Leave a blank line between paragraphs.",
    },
    { kind: "strings", key: "asks", label: "Example asks", item: "ask" },
    { kind: "text", key: "tagline", label: "Tagline", hint: "One line, in your voice. On the all recipes page." },
    { kind: "text", key: "intro", label: "All recipes intro", multiline: true },
    {
        kind: "text",
        key: "description",
        label: "Description",
        multiline: true,
        hint: "For link previews and search results.",
    },
    {
        kind: "text",
        key: "url",
        label: "Site URL",
        type: "url",
        hint: "The public address, like https://recipes.sherrao.tech.",
    },
];

const categories: Field[] = [
    {
        kind: "list",
        key: "categories",
        label: "Categories",
        item: "category",
        summary: "short",
        fields: [
            {
                kind: "text",
                key: "name",
                label: "Name",
                multiline: true,
                hint: "The whole sentence. It's the category's tile and its page's heading.",
            },
            { kind: "text", key: "short", label: "Short label", hint: "the chip label, like bougie" },
            {
                kind: "slug",
                key: "slug",
                label: "Slug",
                from: "short",
                hint: "The address, /categories/<slug>. Recipes refer to it by this, so renaming keeps them in it.",
            },
            { kind: "text", key: "blurb", label: "Blurb", multiline: true },
        ],
        empty: { slug: "", name: "", short: "", blurb: "" },
    },
];

const scales: Field[] = [
    {
        kind: "list",
        key: "scales",
        label: "Scales",
        item: "scale",
        summary: "name",
        fields: [
            { kind: "text", key: "name", label: "Name", hint: "Like Richness or Heat." },
            {
                kind: "slug",
                key: "id",
                label: "Id",
                from: "name",
                hint: "Its key in a dish page's address (?richness=fat-ass). Can't be a word the site already uses, like serves.",
            },
            {
                kind: "list",
                key: "levels",
                label: "Levels",
                item: "level",
                summary: "name",
                fields: [
                    { kind: "text", key: "name", label: "Name", hint: "Renaming keeps every recipe's tags." },
                    {
                        kind: "slug",
                        key: "id",
                        label: "Id",
                        from: "name",
                        hint: "Recipes tag lines with this. Changing it while a recipe uses it is refused.",
                    },
                    {
                        kind: "checkbox",
                        key: "default",
                        label: "Default",
                        hint: "What a dish page opens at. Exactly one level per scale.",
                    },
                ],
                empty: { id: "", name: "", default: false },
            },
        ],
        empty: {
            id: "",
            name: "",
            levels: [
                { id: "", name: "", default: true },
                { id: "", name: "", default: false },
            ],
        },
    },
];

const minutes = (key: string, label: string): Field => ({
    kind: "number",
    key,
    label,
    optional: true,
    hint: "Minutes. Blank if you'd rather not say.",
});

const cost: Field = {
    kind: "number",
    key: "cost",
    label: "Cost tier",
    optional: true,
    hint: "1 = $, 2 = $$, 3 = $$$. Blank if you'd rather not say.",
};

const story: Field = {
    kind: "text",
    key: "story",
    label: "Story",
    multiline: true,
    hint: "Plain text. Leave a blank line between paragraphs.",
};

/** A recipe's or meal's photo: the upload, its alt text and its focal point, clicked on the photo. */
const photoGroup = (hint: string): Field => ({
    kind: "group",
    key: "photo",
    label: "Photo",
    fields: [
        { kind: "upload", key: "src", label: "Photo", upload: "photo", hint },
        { kind: "text", key: "alt", label: "Alt text", hint: "Describe the photo for people who can't see it." },
        {
            kind: "point",
            key: "focus",
            label: "Focal point",
            image: "src",
            hint: "click the part of the photo that has to stay in view; blank: centre",
        },
    ],
});

/** An ingredient line's fields, without its levels. `item` hints what the item is. */
const lineFields = (itemHint: string): Field[] => [
    { kind: "text", key: "item", label: "Item", hint: itemHint },
    {
        kind: "slug",
        key: "id",
        label: "Id",
        from: "item",
        hint: "Made from the item if left blank, and kept when you reword it. Meals point at this.",
    },
    { kind: "number", key: "quantity", label: "Amount", step: 0.01, optional: true },
    {
        kind: "number",
        key: "quantityMax",
        label: "Up to",
        step: 0.01,
        optional: true,
        hint: "For a range, like the 3 in “2 to 3”.",
    },
    { kind: "text", key: "unit", label: "Unit", optional: true, hint: "As you write it: tbsp, g, cloves." },
    { kind: "text", key: "note", label: "Note", optional: true, hint: "Like “patted dry”." },
];

/** The main category select and the extra categories multiselect, shared by recipes and meals. */
const categoryFields = (categories: Category[]): Field[] => {
    const options = categories.map((c) => ({ value: c.slug, label: c.name }));
    return [
        {
            kind: "select",
            key: "category",
            label: "Main category",
            options: [{ value: "", label: "None: hidden from browsing" }, ...options],
        },
        {
            kind: "multiselect",
            key: "alsoIn",
            label: "Also in",
            options,
            hint: "Extra categories it's listed in. Needs a main category, and not the main one again.",
        },
    ];
};

/** The recipes editor, with its choices built from the current categories and scales. */
const recipes = ({ categories, scales }: LayoutChoices): Field[] => {
    const levelOptions = scales.flatMap((s) =>
        s.levels.map((l) => ({ value: levelToken(s.id, l.id), label: `${s.name}: ${l.name}` })),
    );
    const levels: Field = {
        kind: "multiselect",
        key: "levels",
        label: "Levels",
        options: levelOptions,
        hint: "Untagged, the line shows at every level. Only tag levels of the recipe's own scales.",
    };
    const level: Field = { kind: "select", key: "level", label: "Level", options: levelOptions };
    const firstLevel = levelOptions[0]?.value ?? "";
    return [
        {
            kind: "list",
            key: "recipes",
            label: "Recipes",
            item: "recipe",
            summary: "name",
            fields: [
                { kind: "text", key: "name", label: "Name" },
                {
                    kind: "text",
                    key: "short",
                    label: "Short name",
                    optional: true,
                    hint: "how a meal says it in a sentence, like rice; blank: the name",
                },
                {
                    kind: "slug",
                    key: "slug",
                    label: "Slug",
                    from: "name",
                    hint: "The address, /recipes/<slug>. Renaming the recipe doesn't change it.",
                },
                story,
                photoGroup("Every recipe needs one."),
                ...categoryFields(categories),
                {
                    kind: "multiselect",
                    key: "scales",
                    label: "Scales",
                    options: scales.map((s) => ({ value: s.id, label: s.name })),
                    hint: "The scales this recipe has versions on. The title names their levels in this order.",
                },
                {
                    kind: "group",
                    key: "details",
                    label: "Details",
                    fields: [
                        {
                            kind: "number",
                            key: "serves",
                            label: "Serves",
                            hint: "How many the amounts below are for. The servings word scales from this.",
                        },
                        minutes("totalMinutes", "Total time"),
                        minutes("handsOnMinutes", "Hands-on time"),
                        cost,
                        { kind: "checkbox", key: "travelsWell", label: "Travels well", optional: true },
                        {
                            kind: "number",
                            key: "holdsHours",
                            label: "Holds for",
                            step: 0.5,
                            optional: true,
                            hint: "Hours it's still good after it's made.",
                        },
                    ],
                },
                {
                    kind: "list",
                    key: "ingredients",
                    label: "Ingredients",
                    item: "ingredient",
                    summary: "item",
                    fields: [...lineFields("Like “olive oil”."), levels],
                    empty: { id: "", item: "", levels: [] },
                },
                {
                    kind: "list",
                    key: "steps",
                    label: "Steps",
                    item: "step",
                    summary: "text",
                    fields: [{ kind: "text", key: "text", label: "Step", multiline: true }, levels],
                    empty: { text: "", levels: [] },
                },
                {
                    kind: "list",
                    key: "notes",
                    label: "Level notes",
                    item: "note",
                    summary: "level",
                    fields: [
                        level,
                        {
                            kind: "text",
                            key: "text",
                            label: "Note",
                            multiline: true,
                            hint: "Shown with the ingredients and in the level's menu. One per level.",
                        },
                    ],
                    empty: { level: firstLevel, text: "" },
                },
                {
                    kind: "list",
                    key: "overrides",
                    label: "Level overrides",
                    item: "override",
                    summary: "level",
                    fields: [
                        level,
                        minutes("totalMinutes", "Total time"),
                        minutes("handsOnMinutes", "Hands-on time"),
                        cost,
                    ],
                    empty: { level: firstLevel },
                },
            ],
            empty: {
                slug: "",
                name: "",
                story: "",
                photo: { src: "", alt: "" },
                category: "",
                alsoIn: [],
                scales: [],
                details: { serves: 2 },
                ingredients: [{ id: "", item: "", levels: [] }],
                steps: [{ text: "", levels: [] }],
                notes: [],
                overrides: [],
            },
        },
    ];
};

/** Recipes in name order, for finding one by typing its name. */
const byName = (list: Recipe[]) => [...list].sort((a, b) => a.name.localeCompare(b.name));

const WORKED_OUT = "blank: worked out from the dishes";

/**
 * The meals editor (add-meals design.md Decision 9), with its choices built from the current categories and recipes.
 * Skips are one select per skip, of every ingredient of every recipe (a multiselect would be thousands of checkboxes);
 * the save checks that a skip is one of its option's own recipe's ingredients.
 */
const meals = ({ categories, recipes: all }: LayoutChoices): Field[] => {
    const sorted = byName(all);
    const recipeOptions = sorted.map((r) => ({ value: r.slug, label: r.name }));
    const recipePicks = (key: string, label: string, hint: string): Field => ({
        kind: "multiselect",
        key,
        label,
        options: recipeOptions,
        hint,
    });
    const ingredientOptions = sorted.flatMap((r) =>
        r.ingredients.map((l) => ({ value: `${r.slug}/${l.id}`, label: `${r.name}: ${l.item}` })),
    );
    const option = { recipe: "", default: false, skip: [], add: [], pairsWith: [], clashesWith: [] };
    return [
        {
            kind: "list",
            key: "meals",
            label: "Meals",
            item: "meal",
            summary: "name",
            fields: [
                { kind: "text", key: "name", label: "Name" },
                {
                    kind: "slug",
                    key: "slug",
                    label: "Slug",
                    from: "name",
                    hint: "The address, /meals/<slug>. Renaming the meal doesn't change it.",
                },
                story,
                photoGroup("the plate as you make it"),
                ...categoryFields(categories),
                {
                    kind: "group",
                    key: "details",
                    label: "Details",
                    fields: [
                        { kind: "number", key: "serves", label: "Serves", optional: true, hint: WORKED_OUT },
                        ...(
                            [
                                ["totalMinutes", "Total time"],
                                ["handsOnMinutes", "Hands-on time"],
                            ] as const
                        ).map(([key, label]): Field => ({
                            kind: "number",
                            key,
                            label,
                            optional: true,
                            hint: "Minutes. Set both times or neither. blank: added up from the dishes",
                        })),
                        {
                            kind: "select",
                            key: "cost",
                            label: "Cost tier",
                            options: [
                                { value: "", label: "Work it out from the dishes" },
                                { value: 1, label: "$" },
                                { value: 2, label: "$$" },
                                { value: 3, label: "$$$" },
                            ],
                        },
                    ],
                },
                {
                    kind: "list",
                    key: "gamePlan",
                    label: "Game plan",
                    item: "step",
                    summary: "text",
                    fields: [
                        { kind: "text", key: "text", label: "Step", multiline: true },
                        recipePicks(
                            "when",
                            "Only with",
                            "show this step only when one of these is picked; none ticked: always shown",
                        ),
                    ],
                    empty: { text: "", when: [] },
                },
                {
                    kind: "list",
                    key: "slots",
                    label: "Slots",
                    item: "slot",
                    summary: "name",
                    fields: [
                        { kind: "text", key: "name", label: "Name", hint: "Like Starch or Sauce." },
                        { kind: "slug", key: "id", label: "Id", from: "name" },
                        {
                            kind: "point",
                            key: "spot",
                            label: "Spot on the photo",
                            image: "photo.src",
                            hint: "click where this dish sits on the meal's photo; blank: no spot",
                        },
                        {
                            kind: "checkbox",
                            key: "smallInset",
                            label: "Small inset",
                            hint: "for a sauce or anything small on the plate: its swapped photo shows smaller",
                        },
                        {
                            kind: "list",
                            key: "options",
                            label: "Options",
                            item: "option",
                            summary: "recipe",
                            fields: [
                                {
                                    kind: "select",
                                    key: "recipe",
                                    label: "Recipe",
                                    options: [{ value: "", label: "Pick a recipe" }, ...recipeOptions],
                                },
                                {
                                    kind: "checkbox",
                                    key: "default",
                                    label: "Default",
                                    hint: "What the meal opens with. Exactly one option per slot.",
                                },
                                {
                                    kind: "text",
                                    key: "note",
                                    label: "In this meal",
                                    multiline: true,
                                    optional: true,
                                    hint: "How it's cooked as part of this meal, like sharing a pan. Shown with the dish.",
                                },
                                {
                                    kind: "list",
                                    key: "skip",
                                    label: "Leave out",
                                    item: "ingredient",
                                    summary: "ingredient",
                                    fields: [
                                        {
                                            kind: "select",
                                            key: "ingredient",
                                            label: "Ingredient (only ingredients of this dish's recipe count)",
                                            options: [{ value: "", label: "Pick an ingredient" }, ...ingredientOptions],
                                        },
                                    ],
                                    empty: { ingredient: "" },
                                },
                                {
                                    kind: "list",
                                    key: "add",
                                    label: "Add",
                                    item: "ingredient",
                                    summary: "item",
                                    fields: lineFields(
                                        "things you buy for this meal, like dijon; pan drippings go in the note",
                                    ),
                                    empty: { id: "", item: "" },
                                },
                                recipePicks(
                                    "pairsWith",
                                    "Goes with",
                                    "Options in other slots it pairs best with. Holds both ways: tick it on one side.",
                                ),
                                recipePicks(
                                    "clashesWith",
                                    "Doesn't really work with",
                                    "Options in other slots it doesn't really work with. Holds both ways.",
                                ),
                            ],
                            empty: option,
                        },
                    ],
                    empty: { id: "", name: "", smallInset: false, options: [{ ...option, default: true }] },
                },
            ],
            empty: {
                slug: "",
                name: "",
                story: "",
                photo: { src: "", alt: "" },
                category: "",
                alsoIn: [],
                details: {},
                gamePlan: [],
                slots: [{ id: "", name: "", smallInset: false, options: [{ ...option, default: true }] }],
            },
        },
    ];
};

/** Each section's title and description: what the admin's navigation and page titles show. */
export const SECTIONS: Record<SectionKey, { title: string; description: string }> = {
    site: {
        title: "Site",
        description: "The site's name, the home page's words, the all recipes intro and link preview text.",
    },
    categories: { title: "Categories", description: "The vibe categories, their chip labels and blurbs, in order." },
    scales: {
        title: "Scales",
        description: "Shared sets of levels, like Richness and Heat, and which level each opens at.",
    },
    recipes: {
        title: "Recipes",
        description: "Every recipe: its story, photo, categories, scales, details, ingredients and steps.",
    },
    meals: {
        title: "Meals",
        description:
            "Meals made of recipes: the photo of the plate, its slots and their options, adjustments, pairings and the game plan.",
    },
};

/** Every section's editing layout, with the recipes and meals editors' choices from `choices`. */
export const editorLayout = (choices: LayoutChoices): Record<SectionKey, SectionLayout> => {
    const fields: Record<SectionKey, Field[]> = {
        site,
        categories,
        scales,
        recipes: recipes(choices),
        meals: meals(choices),
    };
    return Object.fromEntries(
        Object.entries(SECTIONS).map(([key, info]) => [key, { ...info, fields: fields[key as SectionKey] }]),
    ) as Record<SectionKey, SectionLayout>;
};

/**
 * The choices as stored right now, read from the store rather than the cache. A section that's missing or fails its
 * schema offers no choices, so the panel still opens and the section can be fixed.
 */
export const loadLayoutChoices = async (): Promise<LayoutChoices> => {
    const [c, s, r] = await Promise.all([
        loadSectionForEditing("categories"),
        loadSectionForEditing("scales"),
        loadSectionForEditing("recipes"),
    ]);
    return {
        categories: !c.missing && !c.issues.length ? (c.data as { categories: Category[] }).categories : [],
        scales: !s.missing && !s.issues.length ? (s.data as { scales: Scale[] }).scales : [],
        recipes: !r.missing && !r.issues.length ? (r.data as { recipes: Recipe[] }).recipes : [],
    };
};
