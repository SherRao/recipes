# Proposal

## Why

Readers don't think in the owner's categories. They think "bougie recipes that i can make in 30 mins", "recipes with instant ramen that are cheap AND fancy" or "potluck dish i can make in less than 6 hrs and will last a 2hr drive". Browsing by category can't answer that, and plain keyword search can't either, because the answer lives in the details (time, cost, serves, how long it travels) and in the scale levels, not in the words. The details are also often blank, since filling in five numbers per recipe is the boring part, so even a perfect filter would miss half the catalogue.

## What Changes

- **Depends on `add-recipe-site` and `add-meals`.** This change builds on the content sections (`site`, `categories`, `scales`, `recipes`, `meals`), the details fields and level overrides, stable ids, the cached getters and their `content:<key>` tags expired on save, fixtures mode, and the content API's manifest and flags. It must be applied after both. It changes no requirement of theirs: every requirement here is new, and the contract stays at version 1 with no new field kind.
- Add one search box, in the site header and on a `/search` page, that takes a request in plain words.
- Claude turns the request into structured filters (structured outputs, validated against the site's own categories and scale levels). The site then filters and ranks its own recipes and meals with plain code. Claude never sees the catalogue and never picks results.
- Filters: kind (recipe or meal), categories, max total time, max hands-on time, cost tier range, ingredients to include and exclude, serves at least N, travels well for at least N hours, scale levels (like "fat-ass" or "healthy"), and leftover keywords. Time, cost and ingredients are checked at the scale levels that make an entry match, so "super expensive steak dinner" finds steak at Fat-ass and links to that version.
- Filters show as chips. Chips can be removed, and number and cost chips edited, without another AI call. The page's address holds the filters, so a search can be shared and reopened without asking Claude again.
- When nothing matches, the page suggests dropping the one filter that brings back the most results.
- Plain keyword search over names, categories and ingredients is used when the request is a plain word or two, and as the fallback when the AI is off, slow, failing, refuses, or over its limits.
- Abuse and cost protection on the public search: a per-visitor rate limit on AI calls, a cache of identical (normalized) requests, and a daily request and spend cap after which search uses keywords. Requests aren't stored, visitors' addresses are kept only as salted hashes for the rate limit, and nothing but the request text goes to Claude.
- **Estimated details.** After the owner saves recipes, Claude estimates the blank details (total and hands-on time, cost tier, travels well, hours it holds) from the recipe's text. The work runs after the save has answered, the estimates are stored outside the content documents (so they create no revisions), and they're tied to a fingerprint of the recipe, so changing the recipe re-estimates it. Meals get no AI call: their worked-out details (from `add-meals`) use the dishes' estimates where the owner left blanks.
- Estimates are always marked as estimates ("~45 min", "~$$") on cards, recipe and meal pages and search results. Owner values always win. A failed estimate leaves the detail blank.
- The admin panel lists every estimate through the existing flags mechanism: the site adds a generated `estimates` section and an `estimated` flag to its manifest. Unticking "Still an estimate" and saving copies that value into the recipe as the owner's own.

## Capabilities

### New Capabilities

- `search`: the search box, turning a request into filters, deterministic filtering and ranking of recipes and meals, chips, shareable addresses, the no-results suggestion, the keyword fallback, abuse and cost protection, privacy and accessibility of search.
- `detail-estimates`: estimating blank details after a save, storing them apart from content, keeping them current, showing them as estimates everywhere, owner values winning, and listing and confirming them from the admin panel.

### Modified Capabilities

None in `openspec/specs/` yet: `add-recipe-site` and `add-meals` aren't archived. This change doesn't add requirements to their capabilities either. Where estimates show up on recipe pages, meal pages and cards, and where the admin lists them, the requirements live in `detail-estimates`, so the three changes merge in any archive order.

## Impact

- **Code:** new `src/search/` (filter schema, query normalization, the AI parser and the fake parser, keyword parser, search index, matcher and ranker, relaxation, address encoding), new `src/estimates/` (fingerprints, the estimator, the run after a save, effective details), `src/lib/ai.ts` (Anthropic client, model and effort settings, spend accounting), new page `src/app/search/page.tsx` with a client search view, a header search form in `src/app/layout.tsx`, the generated `estimates` section in the content API handlers and manifest, and the details display on the card, recipe and meal pages.
- **Data:** new tables `search_cache`, `search_limits`, `ai_usage` and `detail_estimates` (drizzle migration), with in-memory versions in fixtures mode. No change to `content_sections` or `content_revisions`, and no content migration.
- **Content API:** the manifest gains one generated section (`estimates`) and one flag (`estimated`). `GET` and `PUT /sections/estimates` start answering; revisions and restore for it are refused. No contract change; `CONTRACT_VERSION` stays 1, and the admin panel needs no code change.
- **Dependencies:** `@anthropic-ai/sdk` (zod is already a dependency from `add-recipe-site`).
- **Environment variables:** `ANTHROPIC_API_KEY`, `SEARCH_AI`, `SEARCH_AI_MODEL`, `SEARCH_AI_EFFORT`, `SEARCH_AI_TIMEOUT_MS`, `SEARCH_AI_DAILY_REQUESTS`, `SEARCH_AI_DAILY_BUDGET_USD`, `SEARCH_RATE_PER_MINUTE`, `SEARCH_RATE_PER_DAY`, `SEARCH_IP_SALT`, `ESTIMATES_AI`, `ESTIMATES_AI_MODEL`, `ESTIMATES_AI_EFFORT`, `ESTIMATES_AI_TIMEOUT_MS`, `ESTIMATES_DAILY_BUDGET_USD`, `ESTIMATES_MAX_PER_RUN` (defaults and meaning in design.md Decision 12).
- **Infrastructure:** an Anthropic API key in a dedicated Console workspace with its own monthly spend limit as a backstop. Reuses the Neon database from `add-recipe-site`.
- **Tests:** Vitest units with a mocked Anthropic client (no real API calls in CI) for parsing, fallbacks, refusals, timeouts, caching, rate limits and spend caps, plus matching, ranking, relaxation, keyword parsing, fingerprints, the estimate run and the `estimates` section. Playwright with axe on `/search` with the AI disabled (keyword fallback) and with the fake parser, and estimates shown on pages from fixture estimates.
