# Design

## Context

See proposal.md for the motivation. These are the facts that shape the approach:

- **The repo is a scaffold.** `src/app/` has a placeholder `layout.tsx`, `page.tsx` and `globals.css`; `tests/e2e/smoke.spec.ts` is the only test. `next.config.ts` already has `cacheComponents: true` and a CSP whose `img-src` is `'self' data:`. There is no content, database or API yet.
- **The portfolio already solved the content problem.** `SherRao/Website` (`origin/main`) keeps content in Neon as one JSON document per section (`content_sections`, append-only `content_revisions`), validates with zod on save and on read, reads through `'use cache'` getters tagged `content:<key>`, stores uploads in Vercel Blob, and reads `src/content/seed/` when `CONTENT_SOURCE=fixtures`. Its signed content API (`/api/admin/v1/*`, `openspec/changes/extract-content-admin`) is what the owner's admin panel (`SherRao/admin`) talks to.
- **Contract v1 is section-based.** `src/lib/admin-contract.ts` (portfolio branch `feat/admin-api-5-uploads`, copied byte-for-byte into the admin with a header naming the commit) defines the manifest, the wire types, signing, and the `LayoutField` kinds: `text`, `slug`, `number`, `checkbox`, `select` (one value from static options), `group`, `list`, `strings`, `placeholder`, `upload` and `variant`. There is no field for picking several values or a point on an image, and a successful save returns only `{ ok: true, version }`, so the site has no way to warn about something it accepts.
- **The site generates its manifest per request**, so `select` options can be computed from current content (like the list of categories).
- **The admin's editor ignores kinds it doesn't know.** `FieldView` in `SherRao/admin` switches on `field.kind` and renders nothing for an unknown kind; the form state still holds the field's stored value, so a save sends it back unchanged.
- **The admin registers projects in code.** `src/lib/projects.ts` lists `{ id, name, apiBase, secretEnv }`, and a project whose secret env var isn't set isn't registered.
- **The UI was settled in four prototype rounds.** Two prototypes survive in `prototypes/` as the UI reference: `dish-plate/` (the dish page; the owner picked its **Hotspots** variant for meals, and its base page with the single-recipe demos is what this change builds) and `home-answer-min/` (the Gallery home with search on top; the owner picked **Quiet·Lean**, which `add-prompt-search` builds). The earlier rounds were deleted from the tree. Round 3's `dish-headline` README, the source of the "Headline → bar" page and its noise cuts, is in git history: `git show 18140f0:prototypes/dish-headline/README.md`.
- **Next 16 rules that matter here** (`node_modules/next/dist/docs`): route handlers can't call `updateTag`, so the portfolio's API uses `revalidateTag(tag, { expire: 0 })`; with Cache Components, `generateStaticParams` must return at least one param or the build fails; reading `searchParams` on the server makes a page dynamic.

## Goals / Non-Goals

**Goals:**

- Reuse the portfolio's store, API and admin wholesale. The only contract changes are additive (two field kinds and save warnings) and ship in one rollout across the three repos.
- Dish pages stay prerendered and cached until a save; the title's menus, the bar and the servings run in the browser.
- One page type for everything the owner cooks (Decision 10), so `add-meals` adds a plate to the dish page instead of building a second page.
- The model is ready for the next two changes without reshaping: meals can point at a recipe and at one of its ingredients, and search can filter on structured details.
- Bad content can't reach a page: every save and restore is checked against the schema and against the other sections.

**Non-Goals:**

- Meals, the "Part of" links, search, AI estimates of blank details. They come in `add-meals` and `add-prompt-search`.
- Unit conversion, pluralizing units, nutrition, comments, ratings, print styles.
- Drafts or scheduled publishing. Saves publish immediately, like the portfolio.
- A contract v2. This change stays on v1 (Decision 1).

## Decisions

### 1. Recipes map onto contract v1 as four sections, with all recipes in one list

| Section      | Holds                                                    | Editor in the admin                        |
| ------------ | -------------------------------------------------------- | ------------------------------------------ |
| `site`       | name, tagline, home intro, description for metadata      | a few text fields                          |
| `categories` | list of `{ slug, name, short, blurb }`, in display order | one list                                   |
| `scales`     | list of `{ id, name, levels: [{ id, name, default }] }`  | a list with a nested list of levels        |
| `recipes`    | list of recipes (shape in Decision 2)                    | one list, each item summarized by its name |

`add-meals` will add a fifth section, `meals`.

- **Why:** it works with today's admin and API as they are, apart from the contract additions (Decision 6). Cross-section checks (Decision 5) happen in one place, on the site. The admin's list editor already handles add, remove, reorder and summaries, and the owner's catalogue is tens of recipes, not thousands.
- **Cost:** every recipe edit records a revision of the whole recipes list, and the recipes editor is one long list. At roughly 3–6 KB of JSON per recipe, 100 recipes make a revision of about half a megabyte, which Postgres and the API handle fine. Two tabs editing different recipes conflict, and the existing version check refuses the stale save.
- **Alternative: one section per recipe (`recipe:<slug>`), listed dynamically in the manifest.** Gives per-recipe history and small documents. Rejected for now: the contract has no way to create or delete a section, so adding a recipe would need new endpoints and admin UI (a contract change bigger than the one this design avoids), and the admin's project page would list every recipe next to the real sections.
- **Alternative: a contract v2 "collections" concept** (a section that is a set of separately versioned documents with create and delete). The right long-term shape, but it changes three repos and the portfolio gains nothing from it. Revisit when the recipes document passes about 1 MB, the editor gets slow, or meals make the list unwieldy; it would be its own change, with the stored data split per recipe by a migration.

### 2. The recipe document

```ts
type Recipe = {
    slug: string; // "pan-seared-steak": the URL, never regenerated from the name
    name: string;
    story: string; // plain text, paragraphs split on blank lines
    photo: { src: string; alt: string; focus?: { x: number; y: number } }; // required; focus is a `point`, 0–100 (Decisions 6 and 11)
    category: string; // main category slug, "" for none
    alsoIn: string[]; // extra category slugs (multiselect)
    scales: string[]; // scale ids, in the order the title names them (multiselect)
    details: {
        serves: number; // positive integer, the base the servings word scales from
        totalMinutes?: number;
        handsOnMinutes?: number;
        cost?: 1 | 2 | 3; // $, $$, $$$
        travelsWell?: boolean;
        holdsHours?: number;
    };
    ingredients: {
        id: string; // "olive-oil": unique in the recipe, stable
        quantity?: number;
        quantityMax?: number; // for "2 to 3"
        unit?: string; // as written: "tbsp", "g", "cloves"
        item: string;
        note?: string; // "patted dry"
        levels: string[]; // level tags (Decision 3)
    }[];
    steps: { text: string; levels: string[] }[];
    notes: { level: string; text: string }[]; // one per level at most
    overrides: { level: string; totalMinutes?: number; handsOnMinutes?: number; cost?: 1 | 2 | 3 }[];
};
```

- **Main category as a `select` plus `alsoIn` as a `multiselect`.** The brief's "the first category is the main one" needs an ordered pick, and a multiselect stores values in option order (Decision 6). Splitting the main category out keeps the multiselect simple and makes "no category" an explicit choice (`""`, labelled "None: hidden from browsing").
- **Scale order in `scales` is the order the title names the levels** ("fat-ass and unhinged"), and since a multiselect stores values in the options' order, that is the order of the scales section. That's acceptable: Richness before Heat everywhere is fine, and it makes override precedence (Decision 3) predictable.
- **The photo is required** (Decision 11).
- **Plain-text story.** Paragraphs only, no markdown, so the owner can't break the layout and the description for link previews is just the first sentences.
- **Typeset when shown, stored as typed.** The owner types on a keyboard, so names, blurbs, stories, lines and notes arrive with straight quotes and "...". One pure function, `typeset` (`src/content/typeset.ts`), turns them into curly quotes and "…" and keeps a number with its unit ("8 oz") wherever the site shows owner text, including page titles and link previews. Stored content is never rewritten, so the editor shows what was typed. A quote right after a number with no letter after it stays straight, so 5' and 12" measurements read as feet and inches. The site's own time and amount formatting ("30 min", "400 g") joins number and unit with a non-breaking space too.
- **Search readiness.** Details are numbers and a three-value tier, categories are slugs, ingredients have item text, so `add-prompt-search` can filter with plain code. Blank details stay absent rather than zero, so estimates can fill them later without ever overwriting an owner value.

### 3. Scale levels are tagged with `scale:level` tokens

- A level's token is `<scale id>:<level id>`, like `richness:fat-ass` (ids are lowercase words and dashes, so `:` can't appear in them). Lines, notes and overrides store tokens.
- **Scale ids double as address keys** (`?richness=fat-ass`, Decision 7), so a scale id can't be a word the site's addresses use for something else. One `RESERVED_ADDRESS_WORDS` list in `src/content/schema.ts` holds them all from the start, including the later changes' words, so no later change has to tighten the schema under stored content: `serves` (this change), `with` (`add-meals`), and `q`, `via`, `kind`, `cat`, `time`, `hands`, `cost`, `has`, `without`, `feeds`, `travels`, `kw` (`add-prompt-search`).
- Names are only on the scales section. Renaming a level changes its `name` and keeps its `id`, so every recipe shows the new name with no edit. Changing an `id` is a removal plus an addition, and is refused while the old one is in use (Decision 5).
- The default level is a `default` checkbox on each level. The schema requires exactly one per scale and at least two levels. Alternative: a `default` select on the scale. Rejected because its options would have to be the scale's own levels, which the manifest can't compute for an item that's still being edited.
- **Matching:** group a line's tags by scale. The line is shown when, for every scale it has tags for, the chosen level is among them. A line with no tags for a scale belongs to all its levels. One pure function, `lineShown(tags, chosen)`, is used by the page and the tests.
- **Overrides:** start from the recipe's details, then apply the override for each chosen level in the order of the recipe's `scales`; a later scale's value wins for each field it sets. Notes are looked up per chosen level.
- **Validation:** the zod schema checks token format, duplicates, one note per level and hands-on not above total, field by field. Whether a token names a scale the recipe uses and a level that exists is the cross-section check.
- **Alternative: structured tags** (`{ scale, level }[]`). Clearer JSON, but it needs a list-of-selects editor for every line, which is the clumsy alternative to `multiselect` (Decision 6).

### 4. Ingredient identity

- Each ingredient line has an `id` (a `slug` field filled in from `item` when left blank). It's unique within the recipe and never regenerated, so rewording, re-quantifying or moving the line keeps it.
- A meal will refer to an ingredient as `{ recipe: <recipe slug>, ingredient: <id> }`. `add-meals` extends the cross-section check so that renaming a recipe's slug, or removing or re-id-ing an ingredient a meal uses, is refused on save.
- Steps get no ids. Meals never rewrite steps (only a note), so nothing needs to point at one.
- **Alternative: matching ingredients by position or by text.** Rejected: both break on the first reorder or rewording.

### 5. Cross-section checks run on the site, on every save and restore

- One pure function, `checkContent({ site, categories, scales, recipes })`, returns field errors. Every recipe's `category`, `alsoIn`, `scales` and level tokens must exist, and tokens must belong to a scale the recipe uses. It runs on the complete content as it would be after the write: the section being saved replaced by the new data, the others read from the store.
- **Errors point at the fault.** Saving recipes flags the bad field paths, like `recipes.3.ingredients.2.levels`. Saving categories or scales can't point at a removed item, so it gets a message naming the recipes that still use it ("Richness: Fat-ass is still used by pan-seared steak and smash burgers") and a field error on the list (`levels` of that scale, or the categories list).
- **Serialized saves.** The check and the write run in one transaction that first takes a single Postgres advisory lock (`pg_advisory_xact_lock`) shared by all content saves, so a scales save and a recipes save can't each pass against the other's old state. The fixtures store is in-memory and single-threaded.
- Restores go through the same path, so a revision that refers to something since removed is refused. The seed and the fixture tests run the check too.
- **Reads are lenient.** If stored content is somehow inconsistent, the page treats an unknown category as none and drops unknown tags, rather than failing. The schema (not the cross-section check) is what read failures are about.
- **Alternative: checks in the admin.** Rejected, as in the portfolio: the site is the only authority on its content.

### 6. The contract additions: `multiselect`, `point` and save warnings

Three additive pieces, written once in the portfolio's `src/lib/admin-contract.ts` and shipped in one rollout (Migration Plan): the portfolio's file first, then a byte-for-byte copy into the admin with the admin's editor support, then the same copy here. `add-meals` relies on all three and adds nothing to the contract.

#### 6a. `multiselect`

Added to the `LayoutField` union, right after `select`:

```ts
    /**
     * Several values from a fixed list, shown as checkboxes. Stored as an array of the chosen values in the options'
     * order, with no duplicates: [] when none is chosen. A missing value reads as []. Stored values that aren't
     * options are kept and shown, so the site's refusal of them can be fixed by unticking.
     */
    | {
          kind: "multiselect";
          key: string;
          label: string;
          options: { value: string; label: string }[];
          hint?: string;
      }
```

- **Values are strings only**, unlike `select`'s `number | string`. Every use here is an id or a token.
- **`CONTRACT_VERSION` stays 1.** The addition is additive and nothing existing changes meaning. An admin that predates it renders nothing for the field and sends its stored value back unchanged, so it can't corrupt data; it just can't edit those fields. The rollout order makes that window empty: the admin ships support before this site is registered (Migration Plan).
- **Admin editor behavior:** a `fieldset` with the label as its `legend`, one labelled checkbox per option, the hint and any field error described on the fieldset. Ticking inserts the value at its option position. A stored value that isn't an option is shown as an extra ticked checkbox labelled with the raw value and "(not an option)", kept after the known values.
- **The site uses it for** `alsoIn` (options: categories), `scales` (options: scales) and every line's `levels` (options: every level token of every scale, labelled "Richness: Fat-ass"). Options list every scale's levels, not only the recipe's, because the manifest is per section, not per item; the site refuses tags for scales the recipe doesn't use.
- **Alternatives:**
    - `select` with `multiple: true`. Smaller diff, but an admin that doesn't know the flag would render a single select and save a string over an array, silently losing tags. A new kind fails safe instead.
    - No contract change: a `list` of items each holding a `select` (`levels: [{ level }]`). Works today, but tagging a line becomes add, pick, add, pick inside a list inside a list, and the stored shape gets wrapped objects. Kept as the fallback if the contract change stalls.
    - `strings` (free text). No choices in the editor; typos are found only on save.
    - Option groups (`group?: string` on options) to show levels under their scale. Labels with the scale's name do the job for now; a group can be added later, additively.

#### 6b. `point`

Added to the `LayoutField` union, right after `upload`:

```ts
    /**
     * A point on an image, set by clicking the image. Stored as { x, y }: percent across and percent down the image,
     * each 0–100, rounded to one decimal. Left out when no point is set; a missing value reads as no point.
     * `image` names the field holding the image's URL, as a dot path: it's looked up in the object holding this
     * field, then in each enclosing object outward, and the first object that has the path's first key is used.
     * A stored value that isn't a valid point is kept and saved back unchanged until the point is set or cleared.
     */
    | { kind: "point"; key: string; label: string; image: string; hint?: string }
```

- **Stored value:** `{ x: number, y: number }`, both always present, each 0 to 100. **Empty value:** the key is left out, like a blank `optional` number. A point is always clearable; whether one is required is the site's schema's call.
- **Referencing the image.** `image: "src"` inside the "Photo" group finds the photo's own `src` next to it. `add-meals` uses `image: "photo.src"` on a slot's spot: the slot has no `photo` key, so the lookup moves out to the meal, whose photo it is. Lists are skipped on the way out; only objects are searched. An `image` that finds nothing, or an empty URL, means there's no image yet.
- **Admin editor behavior:** the image shown whole at its own aspect ratio (never cropped, so a click maps to the same percentages the site uses), up to the editor's width, with a ring at the current point. A click or tap sets the point at that spot. Under it, two labelled number inputs, "Across (%)" and "Down (%)", show the values and edit them directly, which is the keyboard and screen reader path and the way to fine-tune; a "Clear" button removes the point. With no image yet, the image area says "Add the image first" and the number inputs still work. The label is the fieldset's `legend`; the hint and any field error or warning are described on it.
- **An admin that predates the kind** renders nothing for it and sends the stored value back unchanged, exactly as with `multiselect`. The rollout makes that window empty.
- **Validation is the site's.** The site's schema checks the shape (an object with exactly `x` and `y`, both numbers) and the range, and flags `<path>.x` or `<path>.y`; the admin only clamps clicks to the image.
- **The site uses it for** every photo's focal point (`photo.focus`, Decision 11), and `add-meals` for each meal slot's spot on the meal's photo.
- **Alternatives:**
    - Two bare `number` fields per point (what this design had before the owner's call). Works with v1 as it is, but the owner reads positions off the photo by eye, twice per photo and twice per spot, and again whenever a photo is re-shot.
    - A point option on `upload` itself (`focus?: true`). Covers focal points but not spots, which sit on another object's image.

#### 6c. Save warnings

`SectionSaveResult`'s success case gains an optional list: `{ ok: true; version: string; warnings?: FieldError[] }`, the same `{ path, message }` shape as field errors.

- **Meaning:** the save (or restore) was accepted and is live; each warning points at a field the site thinks the owner should look at. A warning never refuses, delays or changes a save.
- **Admin editor behavior:** after a save, "Saved, with 1 warning" in place of "Saved", and each warning shown at its field like a field error but styled as a note, until the next edit of that field or the next save. A warning whose path the editor can't find is shown in the summary line.
- **An admin that predates it** ignores the key, so the owner just doesn't see the note.
- **The site's save path** returns warnings from one pure function, `warnContent(content)`, run on the content as saved. This change has none to give (it returns `[]`); `add-meals` adds the first, for meal spots that are too close together.
- **Alternatives:** warnings in the section read's `issues` (those mean "fails the schema", and the editor treats them as errors); or a refusal with an override checkbox (the owner wants a warning, not a gate).

### 7. Reads, caching and invalidation

- `src/content/index.ts` has one getter per section, each `'use cache'`, `cacheTag('content:<key>')`, `cacheLife('max')`, parsed with the schema, throwing on failure so the last good entry keeps serving (as in the portfolio). Pages compose them: home and category pages read `site`, `categories` and `recipes`; recipes' dish pages read `recipes`, `categories` and `scales`.
- The API's save and restore handlers call `revalidateTag(contentTag(key), { expire: 0 })` after success, so the next request is a blocking refresh and edits are live on the next page load. Per-recipe tags would add nothing, because the whole recipes document is read either way.
- The manifest and section reads come from the store, never the cache, so the admin always sees the latest categories and levels in its choices.
- `/categories/[slug]` and `/recipes/[slug]` use `generateStaticParams` with the current slugs, so known pages are prerendered. Slugs added after a build render on first request and are then cached. If the store has no recipes or categories, the function returns a reserved `_` slug that renders not-found, because Cache Components fails the build on an empty list.
- **The dish view is a client component** (Decision 10). The server passes it the whole recipe (every line with its tags) and the scales it uses. Its first render uses the default levels and the recipe's servings, so the prerendered HTML is the default version, with the title as a plain sentence, and works without JavaScript. After hydration it reads `location.search` (`?richness=fat-ass&heat=unhinged&serves=4`), ignores unknown values, and keeps the address in sync with `history.replaceState`. It doesn't use server `searchParams` or `useSearchParams`, which would make the page dynamic or need a Suspense fallback.
- Levels and servings are changed only from the words of the title and the bar (menu buttons, Decision 10), and a polite live region announces the version shown ("Showing Fat-ass, 4 servings").
- **Quantities:** `scaleQuantity(q, from, to)` multiplies by `to / from`. `formatQuantity` shows a whole number, or a mixed fraction in halves, thirds, quarters or eighths when within 0.02 of one, otherwise at most two decimals. Units print as written.

### 8. Store, uploads and read-only mode mirror the portfolio

- Copy the portfolio's tables (`content_sections`, `content_revisions`), drizzle setup, repository interface (database and fixtures implementations behind `CONTENT_SOURCE`), seed script, signing wrapper, API handlers and upload rules, then change the section list and schemas. Copying beats a shared package for the same reason the contract is copied: two consumers, different release cadences.
- **Uploads:** one kind, `photo`, with the portfolio's photo rules (JPEG, PNG, WebP, AVIF or GIF, up to 10 MB, `photos/<uuid>.<ext>`). Blob client uploads with a token from `POST /uploads/token`; in local fixtures mode `POST /uploads` stores the file in memory and serves it at `/uploads/*`. `next.config.ts` adds the Blob host to `images.remotePatterns` and to the CSP's `img-src`.
- **Read-only:** a Vercel deployment reading fixtures reports `saving: { enabled: false, reason }` and answers writes with 503. Locally on fixtures, saves and uploads live in memory until restart, which the e2e tests use.
- **Flags:** none yet. `add-prompt-search` will add one for estimated details.
- **Fixtures** in `src/content/seed/`: the site copy; the owner's five categories with their exact names and draft blurbs in the owner's voice; Richness (Healthy · Normal* · Fat-ass) and Heat (Mild* · Spicy · Unhinged); and at least pan-seared steak (Richness, with the sirloin / striploin / bone-in ribeye lines and the butter baste), mapo tofu (Richness and Heat), plain steamed rice (no category, no scales), one no-cook salad and one instant-ramen recipe. Every fixture recipe has a photo (now required), checked in under `public/fixtures/` so the e2e tests render images without Blob: the stand-ins in `prototypes/dish-plate/assets/photos/` (steak, mapo tofu, rice) with their credits from its `CREDITS.md`, plus free-licensed ones for the salad and the ramen, credited the same way. Mapo tofu's has a focal point; rice's doesn't. The categories carry short labels ("bougie", "crowd", "no-cook", "mid but slaps", "instant").

### 9. URLs

`/` (home), `/categories/<slug>`, `/recipes/<slug>`. `add-meals` will use `/meals/<slug>`. Plural, readable paths over short ones like `/r/<slug>`, since links get shared in group chats.

- Recipes and meals are both dish pages (Decision 10) but keep their own paths, because their slugs live in separate sections.
- **One query scheme across the site.** A dish page's query holds scale ids (`richness=fat-ass`), `serves`, and in `add-meals` `with`. `add-prompt-search` puts search state in the home page's query (`/?q=…&time=30&richness=fat-ass`), writing levels the same way and using only words from `RESERVED_ADDRESS_WORDS` (Decision 3) for everything else. Category chips are paths, not query values (Decision 12).

### 10. One dish page, with the title as its controls

Recipes and meals share one page type, the dish page. The UI reference is the base page of `prototypes/dish-plate/` (shared by all its variants; its single-recipe demos are Mapo tofu and Restaurant mash), which is round 3's "Headline → bar" page with its noise cuts.

- **One component tree, two routes.** `src/components/dish/` holds the title sentence, the word menus, the bar, the photo crop and the line lists. `/recipes/<slug>` renders it with one dish; `add-meals` renders it at `/meals/<slug>` with a plate of dishes. Only the page is shared; recipes and meals stay in their own sections. A plain recipe is a dish page with one dish.
    - **Alternative: one route, `/dishes/<slug>`, for both.** Rejected: recipe and meal slugs would need one namespace across two sections (a new cross-section rule), for no reader-visible gain.
- **The title sentence.** `titleParts(name, scales, levels, serves)` (pure, in `src/content/title.ts`) returns the sentence as text parts and control parts: the name, then each scale's chosen level name in lowercase, joined "a and b" or "a, b and c", then "for N." With no scales it's "Plain steamed rice, for 2." Default levels are always named (round 3 kept "normal": a word that isn't there can't be tapped). It's the page's `h1`. Each control part is a `button` inside it named by its word, so the heading reads as one sentence to a screen reader.
- **Word menus.** One WAI-ARIA menu button pattern for every word (and in `add-meals`, every dish name and photo spot): a popover anchored to the word on wide screens, a bottom sheet with 52 px rows on phones, sliding up over 280 ms while the scrim behind it fades in over 200 ms (`@starting-style`; with reduced motion the sheet fades too). The sheet's handle is real: dragging the sheet down moves it with the finger (resisting an upward pull) and dismisses it past a third of its height (at most 120 px) or on a flick faster than 0.11 px/ms, like a tap on the scrim; otherwise it springs back on the drawer curve. A sheet that fits drags from anywhere, but when its list scrolls only its top (handle and label) drags it, so the rows keep scrolling and tapping. Menus animate out, quicker than they came in: the sheet slides down over 200 ms (from wherever a drag left it) as the scrim fades, and the popover fades and shrinks to 0.97 toward its word over 120 ms; with reduced motion both only fade. Closing itself is immediate (focus, the address, `aria-expanded`): the menu stays in the page `inert` while it animates, then `hidden`, and opening it again mid-exit picks up from where it got to. Arrow keys, Home, End and type-ahead move, Enter picks, Escape closes and returns focus to the word. A level menu lists the levels in order with this recipe's note under each; the servings menu lists 1 to four times the recipe's servings. A word is ink with a dotted underline and only gets a fill on hover, press or while its menu is open.
- **The bar.** An `IntersectionObserver` on the title shows a slim bar while the title is out of view: at the top on wide screens, at the bottom on phones (thumb reach, for cooking one-handed). It renders the same `titleParts`, opens the same menus, and has a small thumbnail of the photo. While hidden it's `inert`. It slides in over 220 ms; with reduced motion it fades.
- **Layout.** A muted line above the title holds the main category link, time and cost (serves is in the sentence). On wide screens the photo sits to the right of the title and the story and stays in view while reading; on phones it sits under the title. Between 768 and 900 px the page is one column too: the title scales with the screen (`clamp()`) and the photo is 3:2, so the full-width photo doesn't dwarf the title; phones keep a 4:3 photo. Then the story as one column of about 62 characters, a details line with only what the muted line doesn't say (hands-on time, travels well, holds; left out when empty), the level notes as plain text, the ingredients and the numbered steps. Each fact is said once: the Ingredients and Method headings get a sub line only when the servings differ from the recipe's ("Scaled from 2.", "Cook times stay the same."), since the title already says "for 2".
- **Round 3's noise cuts, kept as rules for the build:** no pills or chevrons in the title; no boxes around notes, nudges or warnings, which are plain sentences; no stat blocks (time and cost are in the muted line, serves in the sentence); no tiles or panels around sections, only space and hairlines; level notes under the ingredients and in the level menu, not under the title; muted step numerals; header chrome quieter than the content.
- **Why:** the owner's verdict on round 2 was "super noisy and busy", and the page is used on a phone, mid-cook, with one hand. Round 3 tried hiding things behind folds and sheets (Bare, Pocket) and calm by subtraction plus the bar (Headline → bar) won, because the things a fold hides are what's needed at the stove.

### 11. Photos are required, with an optional focal point

- Every recipe has one real photo, `photo: { src, alt, focus? }`. The owner was explicit ("I 100% want a real picture with each dish"), the Gallery and the dish page both lead with it, and drawn plate art was dropped in round 3 as unsustainable for one person (art per recipe per level).
- **The focal point** is an optional point, `{ x, y }`, percent across and percent down, each 0 to 100, the centre when left out. Every crop (cards, the bar's thumbnail, the dish page's photo on narrow screens, and `add-meals`' round insets) applies it as `object-position: X% Y%` on a `next/image` with `fill`.
- **Editing with a click.** A `group` "Photo" holding the `upload` (photo kind), the `alt` text, and a `point` field `focus` with `image: "src"` (Decision 6b), labelled "Focal point" and hinted "click the part of the photo that has to stay in view; blank: centre". The zod schema checks the shape and range on save, flagged at `recipes.<i>.photo.focus.x` or `.y`.
- **Why a click and not numbers:** the owner's call. Reading two percentages off a photo by eye is the tedious part of every photo, and `add-meals`' spots need the same thing on the meal's photo, so one field kind serves both, in the same rollout as `multiselect`.
- **Alternative: two bare `number` fields** ("Focus across (%)", "Focus down (%)"). No contract change for them, but the guesswork above, and a "half a point" state the editor could create.
- **Alternative: keep photos optional.** Rejected: a photo grid with holes reads as broken, and the owner wants one per dish anyway.

### 12. Home is the Gallery

**Moved:** `redesign-home-page` gives `/` its own page, so everything below about `/` now describes `/recipes`, and the chip for everything goes there.

- **UI reference:** `prototypes/home-answer-min/` in its idle state, before anything is asked. `/` shows the site intro, a chip row ("everything" plus one chip per category with at least one recipe, labelled by its `short`), and the grid: per category in the owner's order, a quiet header with the category's name (an `h2`) and its blurb under it, then the cards (`h3`s) of the recipes whose main category it is, so each recipe shows once. A category's page lists its main and extra recipes; a category that is only some recipes' extra category gets a chip and a page but no header on `/`.
    - **Why not the prototype's tiles:** a grey tile in the grid stretched to a 4:5 card's height, mostly empty, and alternating sides put the odd categories' tiles after their own cards, where they read as heading the next group. A full-width header row says which cards are whose without a box, in line with Decision 10's "only space and hairlines". Showing extra recipes on `/` too listed every two-category recipe twice in the same grid.
- **Chips are links, not in-page filters.** A category chip goes to `/categories/<slug>`, which renders the same gallery narrowed to that category with that chip marked `aria-current="page"`; "everything" goes to `/`. Both are prerendered, work without JavaScript, have their own addresses to share, and with `next/link` prefetching the switch feels in place.
    - **Alternative: filtering in place with `?cat=` on `/`,** as the prototype's buttons do. Rejected: the home page would have to read its query (dynamic, or client-only state with a flash), and `add-prompt-search` uses the home page's query for search, where `cat` is a search filter.
- **Copy says each thing once.** The intro under the tagline is one short line in the owner's voice (the categories are already the chips right below it), and the footer only names the site instead of repeating the tagline.
- **The current chip is in view.** On phones the chip row scrolls sideways, so a category's chip can start off screen. A small client leaf in the chip row sets the row's `scrollLeft` once on load to centre the current chip when it isn't fully visible: instant, only the row moves (no `scrollIntoView`, which could scroll the page), and without JavaScript the row simply starts at "everything". The row's edges fade (`mask-image`) where there's more row past them, driven by the row's own scroll position (a CSS scroll-driven animation, no script); a row that fits has no fade, browsers without scroll-driven animations get no fade, and a chip focused from the keyboard scrolls clear of it (`scroll-padding-inline`).
- **Short labels.** Category names are whole sentences ("Foods that low key are kind of mid, but like are comforting and slap."), which can't be chips. `short` is a required text field on categories, at most 24 characters.
- **No search box in this change.** A plain keyword box would be thrown away by `add-prompt-search`, which puts its hero search box above this same grid. The gallery is complete without one.
- **Cards** lead with the photo cropped by its focal point, then the name, main category, time and cost at default levels. Pressing a card sinks its photo to 0.98 over 140 ms, as a chip sinks to 0.97 (a transform, so nothing moves and the card's focus ring stays whole), and not at all with reduced motion. `add-meals` adds meal cards and `add-prompt-search` the "~" for estimates.

### 13. Testing

- **Vitest:** schema acceptance and rejection (every rejecting scenario in `recipe-content`); `warnContent` returning `[]`; `checkContent` (missing category, unknown token, token for an unused scale, removing a used level, category or scale, renaming a level); `lineShown`, override resolution and notes; `scaleQuantity` and `formatQuantity`; the store against PGlite (save records a revision, restore records a new save, the advisory lock path); signing and every API endpoint against the fixtures store, asserting status codes and the exact `revalidateTag` call; the contract's known-answer vector and wire shapes, including a `multiselect` and a `point` layout and a save result with warnings; every fixture section parses and passes `checkContent`; for every fixture recipe, every combination of levels shows at least one ingredient and one step; `titleParts` ("Mapo tofu, fat-ass and unhinged, for 4.", one scale, no scales); photo rules (missing photo, focal point out of range, a focal point missing a coordinate) and the category `short` limit.
- **Playwright + axe:** home lists category headers in order, each recipe once, and hides plain steamed rice; chips go to a category's address and back; a category page; steak's level word (Healthy and Fat-ass lines, note, cost, the title rewritten), mapo tofu's two words, the servings word, the bar at the top on desktop and the bottom at 390 px wide, a shared URL, the no-JavaScript default; keyboard-only menus; not-found pages; axe on home, a category page, and steak at two levels, with a menu open and with the bar showing; a signed save of steak's story through the API shows on the next load.

## Risks / Trade-offs

- [One recipes document grows large, and every edit revises all of it] → Fine at the expected size (Decision 1). Revisit with a contract v2 "collections" change past about 1 MB or when the editor slows; revisions are never pruned automatically, but Postgres handles megabytes of JSON easily.
- [An admin without the new kinds hides those fields, and one without save warnings hides the notes] → It can't corrupt them (stored values round-trip, and an unknown response key is ignored). The project is registered only after the admin ships all three additions, which is the last cross-repo step.
- [The contract file drifts across three repos] → Byte-for-byte copies with a header naming the source commit, the shared known-answer test, and wire-shape tests with a `multiselect` field, a `point` field and a save result with warnings in each repo.
- [Two saves race past the cross-section check] → One advisory lock serializes all content saves (Decision 5). There's one owner, so contention is effectively nil.
- [Mis-tagged lines leave a combination with no steps] → The fixture test covers every combination; for the owner's own content, the admin's "View site" and the title's level words show it immediately. Save warnings (Decision 6c) could flag such a combination later; this change doesn't, since the fixture test and "View site" catch it.
- [A shared link shows the default version for a moment before switching] → The query is applied on hydration, before any interaction. The alternative, server `searchParams`, would make every dish page dynamic.
- [An empty store breaks the build] → The reserved `_` param (Decision 7), and production switches to `db` only after the seed.
- [Uncategorized recipes are public by URL] → Intended (they're reachable from meals and search later). Work in progress should be written outside the site until a draft flag exists (Open Questions).
- [A recipe can't be published before it's photographed] → Intended: the owner asked for a real photo with every dish. Fixtures carry stand-ins, and the owner can save a phone shot and replace it later.
- [Phone photos crop badly in cards and the bar] → The focal point, one click in the admin, keeps the food in view; without one the crop is centred. Ten real photos should be checked on cards before launch (Open Questions).
- [The title sentence gets long] → Only level words and servings join the name for a recipe, so it's one or two lines. `add-meals` names only changed dishes (its Decision 5), which kept round 3's worst case at three lines on desktop.
- [The owner types a very long name or word] → Names, labels, blurbs and lines come from the admin app with no length limit beyond the chip label's 24 characters. A word too long for its column breaks inside it (the title, cards, card meta, the bar, the menus and the ingredient amounts) rather than make the page scroll sideways. A title word stays one piece unless it's wider than the line.
- [Two copies of the controls on screen while the bar shows] → Same `titleParts` and the same menus, so they can't disagree; the bar is `inert` while hidden.
- [Scaled amounts read oddly, like "2 cup"] → Units are printed as written; the owner writes units that read either way ("tbsp", "g", "cups"). No pluralization logic.

## Migration Plan

This is a new site, so there is no data to migrate. Order of rollout:

1. **Portfolio:** add `multiselect`, `point` and save warnings to `src/lib/admin-contract.ts` in one commit, with wire-shape tests, and merge to `main`. Nothing in the portfolio uses them, so it needs no release.
2. **Admin:** copy the contract byte-for-byte (header names the new portfolio commit), render `multiselect` and `point` in the editor and show save warnings, cover them with unit and e2e tests against the fixture project server, and release to `live`.
3. **This site, on fixtures:** ship the store, schemas, API and pages with `CONTENT_SOURCE=fixtures`, with the same contract copy. Production is read-only at this point.
4. **Provision and seed:** Neon and Blob through the Vercel marketplace (separate Neon branches per environment), run migrations and the seed against production, set `ADMIN_API_SECRETS`, then switch production to `CONTENT_SOURCE=db`.
5. **Register in the admin:** add `{ id: "recipes", name: "recipes", apiBase: "https://<domain>/api/admin/v1", secretEnv: "PROJECT_RECIPES_SECRET" }` to `src/lib/projects.ts`, set `PROJECT_RECIPES_SECRET` in the admin's Production environment (one of this site's `ADMIN_API_SECRETS`), release, and verify end to end: edit a recipe's story, tag a line, upload a photo, restore a revision.
6. **Rollback:** set `CONTENT_SOURCE=fixtures` and redeploy; the site serves the seed and refuses writes. Unregistering the project in the admin is a one-line revert. The contract additions need no rollback, since nothing depends on them except this site.

## Open Questions

Still open:

- **Production domain.** Assumed `recipes.sherrao.tech`; only `apiBase`, metadata and the README depend on it.
- **A draft flag for unfinished recipes.** Not in this change; uncategorized recipes are already off the browse pages, so a `draft` checkbox that also 404s the page can be added later without reshaping anything.
- **Ingredient sub-headings** ("for the sauce") for recipes like mapo tofu. An optional `heading` on ingredient lines would be additive.
- **Old slugs.** Renaming a recipe's slug breaks old links. Redirects from previous slugs can be added later from the revision history.
- **Category blurbs.** The fixtures carry draft blurbs in the owner's voice; the owner rewrites them in the admin.
- **Visual grouping of level options** in the admin (an optional `group` on `multiselect` options) if the "Scale: Level" labels get noisy with more scales.
- **Override precedence.** Later scale wins per field. If the owner wants a different rule (for example, the higher cost wins), only `resolveDetails` and its tests change.
- **Story formatting.** Plain paragraphs now; links or light markdown can come later.
- **Real photos on cards.** The stand-ins are inconsistent in light and angle. Check ten of the owner's own shots in the card and bar crops before launch; a consistent way of shooting (close, from above, food filling the frame) matters more than any field.
- **"normal" in the title.** At default levels the title reads "Steak night, normal, for 2." Round 3 left default levels named so they can be tapped; hiding them is calmer but a weaker control surface. Easy to flip in `titleParts`.

Resolved in the prototype rounds:

- **Home direction:** the Gallery look (round 1), with search as the hero above it (round 2's Answer, built by `add-prompt-search`). Category chips filter the grid; here they're links to the category pages (Decision 12).
- **What a card shows:** photo, name, main category, time and cost tier. No scale hint ("Richness · Heat") on cards.
- **The recipe page:** one dish page for recipes and meals, with the sentence title as its controls and the condensed bar (Decision 10). Separate toggle groups and a stepper were the earlier design and are gone.
- **Drawn plate art:** dropped. Every recipe has a real photo (Decision 11).

Resolved by the owner:

- **Focal point editing:** a click on the photo in the admin, through a new `point` field kind shipped with `multiselect` (Decisions 6b and 11), not two numbers. `add-meals` uses the same kind for spots.
