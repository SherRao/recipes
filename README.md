<div align="center">

# recipes

**things i cook, sorted by how i actually think about them.**

A minimalist recipe lookup and food blog. Recipes are grouped by vibe, not cuisine: the bougie ones that are annoying to make but low key impress, instant food made fancy, salads with no real cooking, the mid-but-comforting ones, and the ones that feed a crowd.

[![Next.js](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)

</div>

---

## 🚀 Getting started

Requires Node.js 26 (see `.nvmrc`) and [pnpm](https://pnpm.io).

```bash
pnpm install
cp .env.example .env.local   # optional: everything works on the fixtures with no variables set
pnpm dev                     # http://localhost:3000
```

## 📝 Content

Everything on the site (the site copy, the categories, the scales, every recipe and every meal) lives in a Neon Postgres database, one JSON document per section: `site`, `categories`, `scales`, `recipes` and `meals`. A meal points at recipes by slug rather than copying them (`openspec/changes/add-meals/`). It's edited from the owner's admin panel ([SherRao/admin](https://github.com/SherRao/admin)) through this site's signed content API, and edits are live on the next page load, with no deploy. The design is in `openspec/changes/add-recipe-site/`.

- **Schema.** `src/content/schema.ts` defines every section with zod. Saves are checked against it, reads are checked against it, and the TypeScript types in `src/content/types.ts` come from it.
- **Checks across sections.** `src/content/consistency.ts` refuses a save or restore that leaves a recipe pointing at a category, scale or level that doesn't exist, or tagged with a level of a scale it doesn't use, or a meal pointing at a category, recipe or ingredient that doesn't exist. Removing something a recipe or meal still uses (a category, a level, a recipe, or an ingredient a meal skips) is refused with the recipes and meals named. The check and the write run in one transaction behind one advisory lock.
- **Reads.** `src/content/index.ts` has one getter per section (`getSite()`, `getCategories()`, `getScales()`, `getRecipes()`, `getMeals()`). A meals section that was never saved reads as no meals. Each is cached with `'use cache'` and tagged `content:<section>`, so pages stay prerendered until a save expires the tag. If a read fails, the last good cached content keeps serving.
- **History.** Every save records the section's previous version in `content_revisions`, and any revision can be restored (as a new save, checked like one).
- **Files.** Recipe photos uploaded from the admin live in Vercel Blob (`photos/<uuid>.<ext>`).
- **Fixtures.** `src/content/seed/` holds a full copy of the content, with stand-in photos in `public/fixtures/` (credits in `public/fixtures/CREDITS.md`). With `CONTENT_SOURCE=fixtures` (the default), the site reads it instead of the database, so tests and CI need no database, and switching production back to `fixtures` is the rollback. Running locally on fixtures, saves and uploads are kept in memory until the server restarts.

### Content API

The owner's admin panel reads and edits content through a signed API under `/api/admin/v1/`: the manifest (`GET /manifest`, with each section's editing layout, and the generated [estimates section](#estimated-details)), section reads and saves (`GET`/`PUT /sections/<key>`), history (`GET /sections/<key>/revisions?limit&offset`), restores (`POST /sections/<key>/revisions/<id>/restore`) and photo uploads (`POST /uploads/token` for Vercel Blob, `POST /uploads` locally). Every request carries `x-admin-timestamp` (Unix seconds) and `x-admin-signature`, an HMAC-SHA256 over the method, path and query, timestamp and the body's SHA-256, made with one of the secrets in `ADMIN_API_SECRETS`. Requests more than five minutes off the site's clock are refused, and with no secret set every request is refused. A save answers its new version and any `warnings` (none yet); a refused one answers 409 (stale), 422 (with field errors) or 503 (read-only). Saves are live on the next page load.

The contract, `src/lib/admin-contract.ts`, is owned by [SherRao/admin](https://github.com/SherRao/admin) and copied byte for byte into this repo. Never edit it here: change it in SherRao/admin first, then copy the whole file and update the pinned hash in `tests/unit/admin-contract.test.ts`.

A Vercel deployment reading fixtures can't save (each instance would have its own copy), so it reports saving as off and answers writes with 503.

To rotate a secret without downtime:

1. Add the new secret to the site's list (`ADMIN_API_SECRETS=old,new`) and deploy.
2. Switch the admin app to the new secret and deploy it.
3. Remove the old secret from the site's list (`ADMIN_API_SECRETS=new`) and deploy.

#### Editing locally with the admin

Run this site on fixtures and the admin app next to it:

```bash
# here: no database or Blob store needed
ADMIN_API_SECRETS=local-dev-secret pnpm dev            # http://localhost:3000
# in SherRao/admin, with this site registered at http://localhost:3000/api/admin/v1
PROJECT_RECIPES_SECRET=local-dev-secret pnpm dev       # http://localhost:3001
```

Saves and uploads are kept in memory until this server restarts; uploads are served from `/uploads/photos/...`.

### Database setup

```bash
DATABASE_URL=... pnpm db:migrate   # create or update the tables
DATABASE_URL=... pnpm db:seed      # copy src/content/seed into the database, then check it reads back the same
DATABASE_URL=... pnpm db:seed --init meals   # create one missing section as empty; never overwrites
```

The seed copies every section, fixture meals included. It validates every section and the checks across them first, and writes nothing if one fails. Running it again overwrites the content with the fixtures, recording what it replaced as revisions.

`--init <section>` is for a section added after the database was seeded, like `meals` in production: it creates that one section as an empty list only if it doesn't exist yet, and never touches it or any other section if it does (seeding everything would overwrite the owner's content). The site section has no empty value, so it can't be created this way. After changing `src/db/schema.ts`, run `pnpm db:generate` to write a new migration into `drizzle/`. Without `DATABASE_URL`, both commands stop with an error and change nothing.

## 🤖 AI use

Claude does two jobs, both optional: it reads a search request into filters (plus a short restatement of the ask for the answer line), and it estimates the details a recipe left blank (times, cost, how well it travels). Requests are read by Claude Haiku 5.5 and estimates made by Claude Opus 5.5 unless `SEARCH_AI_MODEL` or `ESTIMATES_AI_MODEL` names another. It never picks or ranks results and never writes recipe content. The design is in `openspec/changes/add-prompt-search/`, and every setting is in `.env.example`. Both are off until `SEARCH_AI=on` or `ESTIMATES_AI=on` is set with an `ANTHROPIC_API_KEY`: search uses keywords and blank details stay blank. A setting with an invalid value turns its AI path off and logs the variable's name.

- **What's sent.** For search, only the request text (at most 200 characters) and the site's own categories and scales. No address, cookie, user agent or user id. For estimates, the recipe's own text and the owner's filled-in details for calibration.
- **What's stored.** The search cache keeps a one-way fingerprint of each request and the filters it was read as, for 30 days. The rate limit keeps salted hashes of visitors' addresses (`SEARCH_IP_SALT`), which expire by the end of the UTC day they count. Expired rows are deleted after the next search that isn't answered by plain words. `ai_usage` keeps daily request, token and spend counts. Request text and the AI's restatements are never stored, and logs carry only the failure reason and model.
- **Caps.** Per visitor, `SEARCH_RATE_PER_MINUTE` and `SEARCH_RATE_PER_DAY` AI reads; site-wide, `SEARCH_AI_DAILY_REQUESTS` reads and `SEARCH_AI_DAILY_BUDGET_USD` of estimated spend per UTC day; estimates have their own `ESTIMATES_DAILY_BUDGET_USD`. Past a cap, search uses keywords until midnight UTC.
- **Console spend limit.** Use a key from a dedicated Anthropic Console workspace with a monthly spend limit. It's the backstop behind the caps above.
- **Prices.** Spend is estimated from each response's token usage with the table in `src/lib/ai.ts` (US dollars per million tokens: Claude Opus 5.5 and 5.6 $4 input, $5 cache write, $0.20 cache read, $20 output; Claude Sonnet 5.6 $2, $2.50, $0.10, $10; Claude Haiku 5.5 $0.10, $0.125, $0.01, $0.50). Check it against the [pricing page](https://platform.claude.com/docs/en/about-claude/pricing) when a price or model changes. A model missing from the table is costed at $10, $12.50, $0.25 and $50, the highest of any current model.
- **Search addresses are visible.** A search is a `/?q=…` address, so the request shows up in the reader's browser history and in Vercel's request logs for their retention period. Anthropic processes it under its API data policy.
- **Tests never call Claude.** Unit tests use a fake client, end-to-end tests run with no key or with `SEARCH_AI=fake` (its canned requests are in `src/search/ai-parser.ts`), and a guard test fails if a test process has `ANTHROPIC_API_KEY` set without `SEARCH_AI=fake`.

### Estimated details

After a recipes save or restore, the site estimates each blank detail (total and hands-on time, cost, whether it travels and for how long) from the recipe's own text, up to `ESTIMATES_MAX_PER_RUN` recipes at a time. The save doesn't wait for it. Estimates are kept in the `detail_estimates` table, never in the recipes, so they add no revisions and can't make a save stale. The owner's values always win, and an estimate shows with a "~" ("~45 min") and a line saying what that means. Changing a recipe's text or details replaces its estimates; a failed one is tried again on a later save, three times at most per version of the recipe.

- **Confirming one.** The admin panel lists them all under the "Estimated details" flag, and in a section of the same name. Untick "Still an estimate" and save: the value is written into the recipe as yours, as a normal recipes revision, and the "~" goes. Anything else changed in that section is ignored, and it has no history of its own. To change a value, edit the recipe.
- **Filling in many at once.** `CONTENT_SOURCE=db DATABASE_URL=... ESTIMATES_AI=on ANTHROPIC_API_KEY=... pnpm estimates:run` does what a save does; run it again for the rest. `--all` redoes every estimate, for after a model or prompt change. The site shows them from its next deployment.
- **On fixtures,** the estimates come from `src/content/seed/estimates.json` and new ones are kept in memory.

## 🧰 Scripts

| Command                         | What it does                                        |
| ------------------------------- | --------------------------------------------------- |
| `pnpm dev`                      | Start the dev server                                |
| `pnpm build`                    | Build for production, with type checking            |
| `pnpm start`                    | Serve the production build                          |
| `pnpm lint`                     | Run Oxlint (warnings fail)                          |
| `pnpm format:check`             | Check formatting with Oxfmt (`pnpm format` fixes)   |
| `pnpm test`                     | Run unit tests (Vitest)                             |
| `pnpm test:e2e`                 | Run end-to-end tests against the production build   |
| `pnpm db:generate`              | Write a migration from `src/db/schema.ts`           |
| `pnpm db:migrate`               | Apply the migrations to `DATABASE_URL`              |
| `pnpm db:seed`                  | Copy the fixtures into `DATABASE_URL`               |
| `pnpm db:seed --init <section>` | Create one missing section as empty                 |
| `pnpm estimates:run`            | Estimate blank recipe details (`--all` redoes them) |

Run `pnpm build` before `pnpm test:e2e`, and `pnpm exec playwright install chromium` once.

## 🤝 Contributing

Commits follow [Conventional Commits](https://www.conventionalcommits.org) (checked by commitlint). Code is linted with Oxlint and formatted with Oxfmt. Changes start as OpenSpec proposals (`/opsx:explore`, `/opsx:propose`).

## 🚢 Releasing

`live` is production (Vercel deploys it). Don't push to it directly.

1. Merge PRs into `main`. [release-please](https://github.com/googleapis/release-please) keeps a release PR open with the next version and changelog.
2. When you're ready to ship, merge the release PR. This tags the release and merges it into `live`, which deploys.

---

<div align="center">
<sub>made in waterloo, on 🍁</sub>
</div>
