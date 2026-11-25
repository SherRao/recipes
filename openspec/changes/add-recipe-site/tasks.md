# Tasks

Each numbered group is one PR, using the repo's conventions. Group 1 happens in the portfolio and admin repos and is a gate for group 11. Groups 2–10 ship on `CONTENT_SOURCE=fixtures`, so production stays read-only until group 11.

## 1. Contract addition: `multiselect` (portfolio, then admin)

- [ ] 1.1 In `SherRao/Website`, add the `multiselect` kind to `LayoutField` in `src/lib/admin-contract.ts`, exactly as in design.md Decision 6, keeping `CONTRACT_VERSION = 1`. Add a wire-shape test with a `multiselect` field in a layout. Verify that `pnpm test` passes and the known-answer signature test is unchanged.
- [ ] 1.2 In `SherRao/admin`, copy the new `admin-contract.ts` byte-for-byte and update its header to the portfolio commit from 1.1. Verify that `tests/unit/admin-contract.test.ts` passes and `diff` against the portfolio's file shows only the header.
- [ ] 1.3 In `SherRao/admin`, render `multiselect` in `src/editor/FieldView.tsx`: a fieldset with the label as legend, one checkbox per option, hint and field error described on the fieldset, values kept in option order with no duplicates, a missing value read as `[]`, and stored values that aren't options shown ticked as "(not an option)". Verify with unit tests on the form-state helper (order, toggling, unknown values kept) and the `a11y` e2e spec.
- [ ] 1.4 In `SherRao/admin`, add a `multiselect` field to the fixture project server and an e2e test that ticks two options, saves, and reads back the array in option order. Verify that `pnpm test:e2e` passes, then release the admin to `live`.

## 2. Dependencies and contract copy

- [ ] 2.1 Add `zod`, `drizzle-orm`, `drizzle-kit`, `@neondatabase/serverless`, `@vercel/blob` and (dev) `@electric-sql/pglite`. Verify that `pnpm install` and `pnpm build` succeed.
- [ ] 2.2 Copy the portfolio's `admin-contract.ts` from 1.1 into `src/lib/admin-contract.ts` byte-for-byte, with the same header style naming the portfolio commit, and add the known-answer signature and wire-shape tests (including a `multiselect` layout). Verify that `pnpm test` passes.

## 3. Content schema and fixtures

- [ ] 3.1 Write `src/content/schema.ts` with zod schemas for `site`, `categories`, `scales` and `recipes` per design.md Decisions 2 and 3: slug and id formats, unique recipe slugs, unique category slugs, unique scale ids and level ids, scale ids not in `RESERVED_ADDRESS_WORDS` (design.md Decision 3), at least two levels and exactly one default per scale, unique ingredient ids per recipe, `scale:level` token format with no duplicates, positive quantities with `quantityMax` above `quantity`, positive whole `serves`, hands-on not above total, cost 1–3, alt text required with a photo, at least one ingredient and one step, extra categories only with a main one and never the main one, one note per level. Export inferred types from `src/content/types.ts`. Verify that `pnpm exec tsc --noEmit` passes.
- [ ] 3.2 Add the fixtures in `src/content/seed/` per design.md Decision 8 (site copy, the five categories with the owner's exact names, Richness and Heat, pan-seared steak, mapo tofu, plain steamed rice, a salad, an instant-ramen recipe, one checked-in photo under `public/`). Verify with a unit test that every fixture section parses with its schema.
- [ ] 3.3 Add schema rejection tests for every rejecting scenario in `specs/recipe-content/spec.md` (photo without alt, no steps, duplicate slug, extra category without main, two defaults, one level, scale id `serves`, duplicate ingredient id, zero quantity, hands-on above total, two notes for one level). Verify that `pnpm test` passes and each test asserts the flagged field path.

## 4. Cross-section checks and recipe logic

- [ ] 4.1 Implement `checkContent` in `src/content/consistency.ts` per design.md Decision 5: references to categories, scales and levels exist, tokens belong to scales the recipe uses (lines, notes and overrides), and removals of used categories, scales or levels are refused with a message naming the recipes. Verify with unit tests for each `recipe-content` and `content-api` scenario about references, including renaming a level (accepted) and changing a level's id while in use (refused), and that every fixture passes.
- [ ] 4.2 Implement `lineShown`, `resolveDetails` (later scale wins per field) and `levelNotes` in `src/content/scales.ts`. Verify with unit tests using steak (Healthy, Normal, Fat-ass lines, the Fat-ass cost and note) and mapo tofu (a line tagged on both scales), and a test that every combination of levels for every fixture recipe shows at least one ingredient and one step.
- [ ] 4.3 Implement `scaleQuantity` and `formatQuantity` in `src/content/quantities.ts` per design.md Decision 7. Verify with unit tests: 2 tbsp for 2 at 4 servings is 4, a 2–3 range doubles to 4–6, 1 cup halved is "½", 1.333 is "1⅓", 0.37 is "0.37", lines without a quantity are unchanged.

## 5. Content store

- [ ] 5.1 Add the drizzle schema and first migration for `content_sections` and `content_revisions` (from the portfolio), and `pnpm db:generate` and `pnpm db:migrate` scripts. Verify that the migration applies to a fresh PGlite database in `tests/unit/repository.test.ts`.
- [ ] 5.2 Implement the content repository (database and fixtures implementations selected by `CONTENT_SOURCE`, default `fixtures`): `get`, `save` with the version check and `checkContent` run in one transaction behind a shared advisory lock, `listRevisions`, `getRevision`, and restore as a checked save. Verify with unit tests against PGlite and the fixtures store: a save records a revision, a stale save is refused, a save that fails `checkContent` writes nothing, restore records a new save, and a restore that fails `checkContent` is refused.
- [ ] 5.3 Implement cached getters in `src/content/index.ts` (`'use cache'`, `cacheTag('content:<key>')`, `cacheLife('max')`, schema parse, throw on failure) and lenient reference resolution for pages. Verify with unit tests that a schema-invalid row or an unreachable store throws rather than returning partial data (so the last good cache entry keeps serving), and that an unknown category reads as none.
- [ ] 5.4 Write `scripts/seed-content.mts` (`pnpm db:seed`): validate every fixture section and `checkContent`, upsert, read back and compare. Verify against PGlite in `tests/unit/repository.test.ts`, and that it fails cleanly without `DATABASE_URL`.
- [ ] 5.5 Update `README.md` (a Content section like the portfolio's: sections, schema, reads, history, files, fixtures, database setup) and `.env.example` (`DATABASE_URL`, `BLOB_READ_WRITE_TOKEN`, `CONTENT_SOURCE`). Verify that `pnpm format:check` passes and the documented seed command runs as written against PGlite or fails cleanly without a database.

## 6. Content API: signing and reads

- [ ] 6.1 Add the shared handler wrapper for `src/app/api/admin/v1/**` (verify the signature before any other work, 401 with no detail, unknown section keys 404) and `ADMIN_API_SECRETS` with rotation. Verify with unit tests that every route rejects unsigned, tampered, wrong-path and expired requests without touching the repository, and accepts either of two configured secrets.
- [ ] 6.2 Add `src/content/editor-layout.ts`, built per request from the store: `site`, `categories`, `scales` (nested levels with `default` checkbox) and `recipes` (main category `select` with a "None: hidden from browsing" option, `alsoIn`, `scales` and every line's `levels` as `multiselect` with "Scale: Level" labels, notes and overrides with level `select`s, ingredient `id` as a `slug` from `item`, photo `upload`). Verify with a unit test that the options match the fixture categories and level tokens, and that a newly saved category appears in the next layout.
- [ ] 6.3 Add `GET /api/admin/v1/manifest` (contract 1, project name and origin from `site`, the four sections, the `photo` upload kind, `flags: []`, `saving`, `uploadMode`). Verify with unit tests in fixtures mode and with `VERCEL` set (saving off, with the reason).
- [ ] 6.4 Add `GET /api/admin/v1/sections/[key]` and `GET /api/admin/v1/sections/[key]/revisions?limit&offset`, read from the store. Verify with unit tests for a valid section, a section that fails its schema (issues with the raw data), a missing section, an unknown key like `drafts` answered 404, paging and an empty history.

## 7. Content API: writes and uploads

- [ ] 7.1 Add `PUT /api/admin/v1/sections/[key]`: 200 with the new version, 409 stale, 422 with field errors (schema or `checkContent`), 503 read-only, then `revalidateTag(contentTag(key), { expire: 0 })`. Verify with unit tests for each status, a mock of `next/cache` asserting the exact call, and the "scales save removes a level in use" scenario naming mapo tofu.
- [ ] 7.2 Add `POST /api/admin/v1/sections/[key]/revisions/[id]/restore` with the same checks, statuses and invalidation; a revision from another section is refused. Verify with unit tests, including restoring a recipes revision that refers to a removed category.
- [ ] 7.3 Add `src/lib/upload-rules.ts` (the portfolio's `photo` kind only), `POST /api/admin/v1/uploads/token` (Blob client token, 503 when uploads are off) and `POST /api/admin/v1/uploads` with `/uploads/*` for local fixtures mode; add the Blob host to `images.remotePatterns` and the CSP's `img-src`. Verify with unit tests for an allowed WebP, a disallowed HTML file, a bad path and read-only, and by fetching a locally uploaded file.
- [ ] 7.4 Add a Playwright test that signs a `PUT` of steak's story to the production build in fixtures mode and checks that the next load of `/recipes/pan-seared-steak` shows it. Verify that `pnpm test:e2e` passes with no database configured.
- [ ] 7.5 Document the content API, `ADMIN_API_SECRETS` and rotation, and local development with the admin on :3001 in `README.md` and `.env.example`. Verify that `pnpm format:check` passes.

## 8. Browsing

- [ ] 8.1 Build the home page (`src/app/page.tsx`): site intro, then categories with at least one recipe in the owner's order, each with name, blurb, recipe cards and a link to its page; recipes with no category are left out. Verify with a Playwright test that categories appear in fixture order, steak appears under both its categories, and plain steamed rice doesn't appear.
- [ ] 8.2 Build `src/app/categories/[slug]/page.tsx` with `generateStaticParams` (the reserved `_` param when empty), the "nothing here yet" state and not-found for unknown slugs. Verify with Playwright tests for a category page, an empty category and `/categories/does-not-exist`, and that `pnpm build` lists the category pages as prerendered.
- [ ] 8.3 Build the recipe card (name, optional photo through `next/image`, main category name, total time and cost tier at default levels when not blank, link), and metadata and Open Graph tags for home and category pages. Verify with a Playwright test that steak's card on the large-group page names the bougie category and shows 30 min and $$, plain steamed rice's details are left out, and a metadata test reading the category page's Open Graph tags.
- [ ] 8.4 Run the `web-design-guidelines` and `design-taste-frontend` reviews on home and category pages and fix findings. Verify with Playwright axe checks on `/` and a category page.

## 9. Recipe page

- [ ] 9.1 Build `src/app/recipes/[slug]/page.tsx` (server): name, story paragraphs, photo with alt, main category link, details with blanks left out, and `generateStaticParams` with the reserved `_` param; not-found for unknown slugs. Verify with Playwright tests for steak, plain steamed rice (no category link, no time) and `/recipes/does-not-exist`, and that `pnpm build` lists recipe pages as prerendered.
- [ ] 9.2 Build the client recipe view: one radio-group toggle per scale at its default, filtering lines with `lineShown`, step numbers following the shown lines, the chosen level's note, details from `resolveDetails`, and a polite live region. Verify with Playwright tests for steak at Healthy and Fat-ass (lines, note, $$ to $$$) and mapo tofu at Healthy and Unhinged (steps numbered without gaps).
- [ ] 9.3 Add the servings scaler (labelled stepper from 1 to four times `serves`) using `scaleQuantity` and `formatQuantity`. Verify with a Playwright test that steak at 4 servings shows "4 tbsp" and "salt, to taste" unchanged.
- [ ] 9.4 Sync the chosen levels and servings with the address (`location.search` on hydration, `history.replaceState` on change, unknown values ignored). Verify with Playwright tests that opening `?richness=fat-ass&serves=4` shows that version, a bad level falls back to Normal, and the page with JavaScript disabled shows the default version.
- [ ] 9.5 Add recipe page metadata (title, description from the story's start, Open Graph image from the photo). Verify with a metadata test on steak.
- [ ] 9.6 Run the `web-design-guidelines`, `design-taste-frontend` and `emil-design-eng` reviews on the recipe page and fix findings. Verify with keyboard-only Playwright tests of the toggles and scaler, and axe checks on steak at its default and at Fat-ass.

## 10. Integration check

- [ ] 10.1 Run the whole suite on a clean checkout with no database: `pnpm lint`, `pnpm format:check`, `pnpm test`, `pnpm build` and `pnpm test:e2e`. Verify that all pass and the build output shows `/`, the category pages and the recipe pages as prerendered.

## 11. Production and admin registration (after 1.4)

- [ ] 11.1 Provision Neon Postgres and Vercel Blob through the Vercel marketplace on this site's project, with separate Neon branches per environment. Verify that `vercel env ls` shows `DATABASE_URL` and `BLOB_READ_WRITE_TOKEN` for production, preview and development.
- [ ] 11.2 Set `ADMIN_API_SECRETS` in the site's Production environment, run `pnpm db:migrate` and `pnpm db:seed` against production, then set `CONTENT_SOURCE=db` and release to `live`. Verify that a signed `GET /api/admin/v1/manifest` against the production domain answers 200 with `saving.enabled: true`, and an unsigned one answers 401.
- [ ] 11.3 In `SherRao/admin`, register `{ id: "recipes", name: "recipes", apiBase: "https://<domain>/api/admin/v1", secretEnv: "PROJECT_RECIPES_SECRET" }` in `src/lib/projects.ts`, document it in the admin README, set `PROJECT_RECIPES_SECRET` in the admin's Production environment, and release. Verify with the admin's `projects` unit test and that the admin lists the recipes project as available.
- [ ] 11.4 Verify end to end in production from the admin: edit steak's story and see it on the next load; tag a line Fat-ass and see it only at Fat-ass; try to remove a used level and see it refused naming the recipe; upload a photo, save it, and see it render; restore the previous recipes revision.

## Workflow follow-up

- Archive this change after 11.4, syncing the four new specs into `openspec/specs/`.
- In the admin repo, add the `multiselect` kind to its `content-admin` spec (or a delta) so the panel's spec says it edits multi-value fields.
- Write `add-meals` next, against the ingredient ids and the `checkContent` extension point from this change.
