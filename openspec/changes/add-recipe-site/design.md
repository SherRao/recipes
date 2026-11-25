# Design

## Context

See proposal.md for the motivation. These are the facts that shape the approach:

- **The repo is a scaffold.** `src/app/` has a placeholder `layout.tsx`, `page.tsx` and `globals.css`; `tests/e2e/smoke.spec.ts` is the only test. `next.config.ts` already has `cacheComponents: true` and a CSP whose `img-src` is `'self' data:`. There is no content, database or API yet.
- **The portfolio already solved the content problem.** `SherRao/Website` (`origin/main`) keeps content in Neon as one JSON document per section (`content_sections`, append-only `content_revisions`), validates with zod on save and on read, reads through `'use cache'` getters tagged `content:<key>`, stores uploads in Vercel Blob, and reads `src/content/seed/` when `CONTENT_SOURCE=fixtures`. Its signed content API (`/api/admin/v1/*`, `openspec/changes/extract-content-admin`) is what the owner's admin panel (`SherRao/admin`) talks to.
- **Contract v1 is section-based.** `src/lib/admin-contract.ts` (portfolio branch `feat/admin-api-5-uploads`, copied byte-for-byte into the admin with a header naming the commit) defines the manifest, the wire types, signing, and the `LayoutField` kinds: `text`, `slug`, `number`, `checkbox`, `select` (one value from static options), `group`, `list`, `strings`, `placeholder`, `upload` and `variant`. There is no field for picking several values.
- **The site generates its manifest per request**, so `select` options can be computed from current content (like the list of categories).
- **The admin's editor ignores kinds it doesn't know.** `FieldView` in `SherRao/admin` switches on `field.kind` and renders nothing for an unknown kind; the form state still holds the field's stored value, so a save sends it back unchanged.
- **The admin registers projects in code.** `src/lib/projects.ts` lists `{ id, name, apiBase, secretEnv }`, and a project whose secret env var isn't set isn't registered.
- **Next 16 rules that matter here** (`node_modules/next/dist/docs`): route handlers can't call `updateTag`, so the portfolio's API uses `revalidateTag(tag, { expire: 0 })`; with Cache Components, `generateStaticParams` must return at least one param or the build fails; reading `searchParams` on the server makes a page dynamic.

## Goals / Non-Goals

**Goals:**

- Reuse the portfolio's store, API and admin wholesale. The only contract change is one additive field kind.
- Recipe pages stay prerendered and cached until a save; scale toggles and the servings scaler run in the browser.
- The model is ready for the next two changes without reshaping: meals can point at a recipe and at one of its ingredients, and search can filter on structured details.
- Bad content can't reach a page: every save and restore is checked against the schema and against the other sections.

**Non-Goals:**

- Meals, the "Part of" links, search, AI estimates of blank details. They come in `add-meals` and `add-prompt-search`.
- Unit conversion, pluralizing units, nutrition, comments, ratings, print styles.
- Drafts or scheduled publishing. Saves publish immediately, like the portfolio.
- A contract v2. This change stays on v1 (Decision 1).

## Decisions

### 1. Recipes map onto contract v1 as four sections, with all recipes in one list

| Section      | Holds                                                   | Editor in the admin                        |
| ------------ | ------------------------------------------------------- | ------------------------------------------ |
| `site`       | name, tagline, home intro, description for metadata     | a few text fields                          |
| `categories` | list of `{ slug, name, blurb }`, in display order       | one list                                   |
| `scales`     | list of `{ id, name, levels: [{ id, name, default }] }` | a list with a nested list of levels        |
| `recipes`    | list of recipes (shape in Decision 2)                   | one list, each item summarized by its name |

`add-meals` will add a fifth section, `meals`.

- **Why:** it works with today's admin and API as they are, apart from the `multiselect` kind. Cross-section checks (Decision 5) happen in one place, on the site. The admin's list editor already handles add, remove, reorder and summaries, and the owner's catalogue is tens of recipes, not thousands.
- **Cost:** every recipe edit records a revision of the whole recipes list, and the recipes editor is one long list. At roughly 3–6 KB of JSON per recipe, 100 recipes make a revision of about half a megabyte, which Postgres and the API handle fine. Two tabs editing different recipes conflict, and the existing version check refuses the stale save.
- **Alternative: one section per recipe (`recipe:<slug>`), listed dynamically in the manifest.** Gives per-recipe history and small documents. Rejected for now: the contract has no way to create or delete a section, so adding a recipe would need new endpoints and admin UI (a contract change bigger than the one this design avoids), and the admin's project page would list every recipe next to the real sections.
- **Alternative: a contract v2 "collections" concept** (a section that is a set of separately versioned documents with create and delete). The right long-term shape, but it changes three repos and the portfolio gains nothing from it. Revisit when the recipes document passes about 1 MB, the editor gets slow, or meals make the list unwieldy; it would be its own change, with the stored data split per recipe by a migration.

### 2. The recipe document

```ts
type Recipe = {
    slug: string; // "pan-seared-steak": the URL, never regenerated from the name
    name: string;
    story: string; // plain text, paragraphs split on blank lines
    photo?: { src: string; alt: string };
    category: string; // main category slug, "" for none
    alsoIn: string[]; // extra category slugs (multiselect)
    scales: string[]; // scale ids, in the order the toggles show (multiselect)
    details: {
        serves: number; // positive integer, the servings scaler's base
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
- **Scale order in `scales` is the recipe's toggle order**, and since a multiselect stores values in the options' order, that is the order of the scales section. That's acceptable: Richness before Heat everywhere is fine, and it makes override precedence (Decision 3) predictable.
- **Plain-text story.** Paragraphs only, no markdown, so the owner can't break the layout and the description for link previews is just the first sentences.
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

### 6. The contract addition: a `multiselect` field kind

Added to the `LayoutField` union in the portfolio's `src/lib/admin-contract.ts`, right after `select`:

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

### 7. Reads, caching and invalidation

- `src/content/index.ts` has one getter per section, each `'use cache'`, `cacheTag('content:<key>')`, `cacheLife('max')`, parsed with the schema, throwing on failure so the last good entry keeps serving (as in the portfolio). Pages compose them: home and category pages read `site`, `categories` and `recipes`; recipe pages read `recipes`, `categories` and `scales`.
- The API's save and restore handlers call `revalidateTag(contentTag(key), { expire: 0 })` after success, so the next request is a blocking refresh and edits are live on the next page load. Per-recipe tags would add nothing, because the whole recipes document is read either way.
- The manifest and section reads come from the store, never the cache, so the admin always sees the latest categories and levels in its choices.
- `/categories/[slug]` and `/recipes/[slug]` use `generateStaticParams` with the current slugs, so known pages are prerendered. Slugs added after a build render on first request and are then cached. If the store has no recipes or categories, the function returns a reserved `_` slug that renders not-found, because Cache Components fails the build on an empty list.
- **Scale toggles and the servings scaler are a client component.** The server passes it the whole recipe (every line with its tags) and the scales it uses. Its first render uses the default levels and the recipe's servings, so the prerendered HTML is the default version and works without JavaScript. After hydration it reads `location.search` (`?richness=fat-ass&heat=unhinged&serves=4`), ignores unknown values, and keeps the address in sync with `history.replaceState`. It doesn't use server `searchParams` or `useSearchParams`, which would make the page dynamic or need a Suspense fallback.
- Toggles are radio groups (`fieldset`/`legend`), the scaler is a labelled number stepper with minus and plus buttons, and a polite live region announces the version shown ("Showing Fat-ass, 4 servings").
- **Quantities:** `scaleQuantity(q, from, to)` multiplies by `to / from`. `formatQuantity` shows a whole number, or a mixed fraction in halves, thirds, quarters or eighths when within 0.02 of one, otherwise at most two decimals. Units print as written.

### 8. Store, uploads and read-only mode mirror the portfolio

- Copy the portfolio's tables (`content_sections`, `content_revisions`), drizzle setup, repository interface (database and fixtures implementations behind `CONTENT_SOURCE`), seed script, signing wrapper, API handlers and upload rules, then change the section list and schemas. Copying beats a shared package for the same reason the contract is copied: two consumers, different release cadences.
- **Uploads:** one kind, `photo`, with the portfolio's photo rules (JPEG, PNG, WebP, AVIF or GIF, up to 10 MB, `photos/<uuid>.<ext>`). Blob client uploads with a token from `POST /uploads/token`; in local fixtures mode `POST /uploads` stores the file in memory and serves it at `/uploads/*`. `next.config.ts` adds the Blob host to `images.remotePatterns` and to the CSP's `img-src`.
- **Read-only:** a Vercel deployment reading fixtures reports `saving: { enabled: false, reason }` and answers writes with 503. Locally on fixtures, saves and uploads live in memory until restart, which the e2e tests use.
- **Flags:** none yet. `add-prompt-search` will add one for estimated details.
- **Fixtures** in `src/content/seed/`: the site copy; the owner's five categories with their exact names and draft blurbs in the owner's voice; Richness (Healthy · Normal* · Fat-ass) and Heat (Mild* · Spicy · Unhinged); and at least pan-seared steak (Richness, with the sirloin / striploin / bone-in ribeye lines and the butter baste), mapo tofu (Richness and Heat), plain steamed rice (no category, no scales), one no-cook salad and one instant-ramen recipe. One small photo is checked in under `public/` so the e2e tests can check image rendering without Blob.

### 9. URLs

`/` (home), `/categories/<slug>`, `/recipes/<slug>`. `add-meals` will use `/meals/<slug>`. Plural, readable paths over short ones like `/r/<slug>`, since links get shared in group chats.

### 10. Testing

- **Vitest:** schema acceptance and rejection (every rejecting scenario in `recipe-content`); `checkContent` (missing category, unknown token, token for an unused scale, removing a used level, category or scale, renaming a level); `lineShown`, override resolution and notes; `scaleQuantity` and `formatQuantity`; the store against PGlite (save records a revision, restore records a new save, the advisory lock path); signing and every API endpoint against the fixtures store, asserting status codes and the exact `revalidateTag` call; the contract's known-answer vector and wire shapes, including a `multiselect` layout; every fixture section parses and passes `checkContent`; for every fixture recipe, every combination of levels shows at least one ingredient and one step.
- **Playwright + axe:** home lists categories in order and hides plain steamed rice; a category page; steak toggles (Healthy and Fat-ass lines, note, cost), mapo tofu's two scales, the servings scaler, a shared URL, the no-JavaScript default; not-found pages; axe on home, a category page and steak at two levels; a signed save of steak's story through the API shows on the next load.

## Risks / Trade-offs

- [One recipes document grows large, and every edit revises all of it] → Fine at the expected size (Decision 1). Revisit with a contract v2 "collections" change past about 1 MB or when the editor slows; revisions are never pruned automatically, but Postgres handles megabytes of JSON easily.
- [An admin without `multiselect` support hides those fields] → It can't corrupt them (stored values round-trip). The project is registered only after the admin ships the kind, which is the last cross-repo step.
- [The contract file drifts across three repos] → Byte-for-byte copies with a header naming the source commit, the shared known-answer test, and a wire-shape test with a `multiselect` field in each repo.
- [Two saves race past the cross-section check] → One advisory lock serializes all content saves (Decision 5). There's one owner, so contention is effectively nil.
- [Mis-tagged lines leave a combination with no steps] → The fixture test covers every combination; for the owner's own content, the admin's "View site" and the toggles show it immediately. A save-time warning would need a warnings channel the contract doesn't have.
- [A shared link shows the default version for a moment before switching] → The query is applied on hydration, before any interaction. The alternative, server `searchParams`, would make every recipe page dynamic.
- [An empty store breaks the build] → The reserved `_` param (Decision 7), and production switches to `db` only after the seed.
- [Uncategorized recipes are public by URL] → Intended (they're reachable from meals and search later). Work in progress should be written outside the site until a draft flag exists (Open Questions).
- [Scaled amounts read oddly, like "2 cup"] → Units are printed as written; the owner writes units that read either way ("tbsp", "g", "cups"). No pluralization logic.

## Migration Plan

This is a new site, so there is no data to migrate. Order of rollout:

1. **Portfolio:** add `multiselect` to `src/lib/admin-contract.ts` with a wire-shape test, and merge to `main`. Nothing in the portfolio uses it, so it needs no release.
2. **Admin:** copy the contract byte-for-byte (header names the new portfolio commit), render `multiselect` in the editor, cover it with unit and e2e tests against the fixture project server, and release to `live`.
3. **This site, on fixtures:** ship the store, schemas, API and pages with `CONTENT_SOURCE=fixtures`, with the same contract copy. Production is read-only at this point.
4. **Provision and seed:** Neon and Blob through the Vercel marketplace (separate Neon branches per environment), run migrations and the seed against production, set `ADMIN_API_SECRETS`, then switch production to `CONTENT_SOURCE=db`.
5. **Register in the admin:** add `{ id: "recipes", name: "recipes", apiBase: "https://<domain>/api/admin/v1", secretEnv: "PROJECT_RECIPES_SECRET" }` to `src/lib/projects.ts`, set `PROJECT_RECIPES_SECRET` in the admin's Production environment (one of this site's `ADMIN_API_SECRETS`), release, and verify end to end: edit a recipe's story, tag a line, upload a photo, restore a revision.
6. **Rollback:** set `CONTENT_SOURCE=fixtures` and redeploy; the site serves the seed and refuses writes. Unregistering the project in the admin is a one-line revert. The contract addition needs no rollback, since nothing depends on it except this site.

## Open Questions

- **Production domain.** Assumed `recipes.sherrao.tech`; only `apiBase`, metadata and the README depend on it.
- **A draft flag for unfinished recipes.** Not in this change; uncategorized recipes are already off the browse pages, so a `draft` checkbox that also 404s the page can be added later without reshaping anything.
- **Ingredient sub-headings** ("for the sauce") for recipes like mapo tofu. An optional `heading` on ingredient lines would be additive.
- **Old slugs.** Renaming a recipe's slug breaks old links. Redirects from previous slugs can be added later from the revision history.
- **Category blurbs.** The fixtures carry draft blurbs in the owner's voice; the owner rewrites them in the admin.
- **Visual grouping of level options** in the admin (an optional `group` on `multiselect` options) if the "Scale: Level" labels get noisy with more scales.
- **Override precedence.** Later scale wins per field. If the owner wants a different rule (for example, the higher cost wins), only `resolveDetails` and its tests change.
- **Story formatting.** Plain paragraphs now; links or light markdown can come later.
- **What a card shows.** Name, photo, main category, time and cost tier (what every home prototype shows, and what `add-prompt-search` marks as estimates). The home prototypes also show a scale hint ("Richness · Heat"); whether cards carry it, and which home direction ships (the prototype recommends Index), is the owner's call.
