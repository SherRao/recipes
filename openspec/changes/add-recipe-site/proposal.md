# Proposal

## Why

The repo is a bare scaffold: one placeholder page, no content and no way to add any. The owner wants a place for the things they actually cook, sorted the way they think about them (vibes, not cuisine), where each recipe tells its own story and can flip between versions like "healthy" and "fat-ass" without a second copy. Content should be edited from the owner's existing admin panel and go live on the next page load, the same way the portfolio works, so nothing about editing has to be built twice.

## What Changes

- Add the recipe content model, stored as four sections:
    - `site`: name, tagline and the home page intro, in the owner's voice.
    - `categories`: the owner's vibe categories (name, slug, blurb), in display order.
    - `scales`: shared, named sets of ordered levels, like Richness (Healthy · Normal · Fat-ass) and Heat (Mild · Spicy · Unhinged), each with one default level.
    - `recipes`: every recipe, with its story, one photo, ingredients, steps, categories, the scales it uses and its details (total and hands-on time, cost tier, serves, travels well and for how long).
- Ingredient and step lines can be tagged with scale levels. An untagged line belongs to every level. Each level can carry a short note, and a level can override a recipe's time and cost.
- Every ingredient line has a stable id inside its recipe, so the later `add-meals` change can skip or reference a specific ingredient, and renaming its text doesn't break that.
- A recipe has an optional main category and any number of extra ones. A recipe with no category (like plain steamed rice) has a page but is hidden from browsing.
- Add the content store, mirroring the portfolio: Neon Postgres through drizzle, one JSON document per section with revision history, zod schemas for validation on save and on read, Vercel Blob for photos, and `CONTENT_SOURCE=fixtures` (the default, used by tests and CI) or `db`.
- Saves check references across sections: a recipe can't point at a category or scale level that doesn't exist, and removing a category, scale or level that a recipe still uses is refused.
- Add the signed content API at `/api/admin/v1/` (manifest, read section, save, revisions, restore, upload token and local upload), on the same contract as the portfolio, so the owner's admin panel can edit this site.
- **Contract addition:** add a `multiselect` field kind to contract v1 (several values from a fixed list, stored as an array). Tagging lines with scale levels, picking a recipe's scales and its extra categories need it. The contract stays at version 1, because the change is additive and the admin learns the kind before this site is registered.
- Add public browsing: a home page that lists the categories, each with its blurb and recipes, and one page per category.
- Add the recipe page: story, photo, details, one toggle per scale that shows only the matching lines plus that level's note, a servings scaler that multiplies quantities, and amounts in the single unit system they were written in.
- Out of scope: meals (`add-meals`), search and estimated details (`add-prompt-search`), unit conversion, comments and ratings.

## Capabilities

### New Capabilities

- `recipe-content`: what recipes, categories, scales and the site copy are made of, the rules that keep them valid and consistent, and how they're stored, versioned and read.
- `content-api`: the site's signed, machine-to-machine interface that the owner's admin panel uses to read, save, restore and upload content, including the `multiselect` field kind.
- `browsing`: the home page and category pages, and which recipes they list.
- `recipe-page`: a single recipe's page, with its scale toggles, servings scaler and quantities.

### Modified Capabilities

None. This is the repo's first change.

## Impact

- **Code:** new `src/content/` (schemas, editing layout, cached getters, fixtures), `src/db/` (tables and the Postgres store), `src/lib/admin-contract.ts`, `src/lib/admin-api.ts`, `src/lib/upload-rules.ts`, route handlers under `src/app/api/admin/v1/**` and `src/app/uploads/**`, and pages `src/app/page.tsx`, `src/app/categories/[slug]/page.tsx` and `src/app/recipes/[slug]/page.tsx`. `drizzle/` migrations and `scripts/seed-content.mts`.
- **Config:** `next.config.ts` (Blob image host in `images.remotePatterns` and the CSP's `img-src`), `.env.example`, `README.md`.
- **Dependencies:** `zod`, `drizzle-orm`, `drizzle-kit`, `@neondatabase/serverless`, `@vercel/blob`, and `@electric-sql/pglite` for store tests.
- **Infrastructure:** Neon Postgres and Vercel Blob through the Vercel marketplace on this site's Vercel project. New environment variables `DATABASE_URL`, `BLOB_READ_WRITE_TOKEN`, `CONTENT_SOURCE` and `ADMIN_API_SECRETS`.
- **Other repos (follow-ups, tracked in tasks.md):**
    - The portfolio (`SherRao/Website`): add the `multiselect` kind to its `src/lib/admin-contract.ts` first, since it's the contract's source of truth.
    - The admin panel (`SherRao/admin`): copy the contract byte-for-byte, render the new kind in its editor, then register this project in `src/lib/projects.ts` with its secret.
- **Tests:** Vitest units for schemas, cross-section checks, scale filtering, quantity scaling, the store and the API. Playwright with axe for browsing and the recipe page, and an e2e test that publishes through the signed API.
