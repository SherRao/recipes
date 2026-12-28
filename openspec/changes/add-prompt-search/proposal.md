# Proposal

## Why

Readers don't think in the owner's categories. They think "bougie recipes that i can make in 30 mins", "recipes with instant ramen that are cheap AND fancy" or "potluck dish i can make in less than 6 hrs and will last a 2hr drive". Browsing by category can't answer that, and plain keyword search can't either, because the answer lives in the details (time, cost, serves, how long it travels) and in the scale levels, not in the words. The details are also often blank, since filling in five numbers per recipe is the boring part, so even a perfect filter would miss half the catalogue.

## What Changes

**Parts have already landed:** the filter model and addresses, keyword parsing, matching and ranking, the answer on the home page, AI settings and spend accounting (`tasks.md`). `add-recipe-site`, `add-meals` and `redesign-home-page` are in; the last owns how the home page and the answer look.

- **Depends on `add-recipe-site` and `add-meals`.** This change builds on the content sections (`site`, `categories`, `scales`, `recipes`, `meals`), the details fields and level overrides, stable ids, photos, the home, `/recipes` and dish pages, the cached getters and their `content:<key>` tags expired on save, fixtures mode, and the content API's manifest and flags. It changes no requirement of theirs: every requirement here is new, and the contract stays at version 1 with no new field kind.
- Put search on the home page: a search box on its first screen, taking a request in plain words. Other pages' headers send a request to it. Search needs JavaScript; without it the page links to `/recipes`. There's no separate `/search` page: the search lives in the home page's address.
- Claude (Haiku 5.5) turns the request into structured filters plus a short restatement of the ask for the answer line (structured outputs, validated against the site's own categories and scale levels). The site then filters and ranks its own recipes and meals with plain code. Claude never sees the catalogue and never picks results.
- **The answer:** after a request the heading folds away and the box moves to the top. Under it come one line in the owner's casual lowercase voice ("potluck that survives a 2hr drive? go with the baked ziti."), a sentence naming the filters in use, the top pick shown large, and what else fits. The line's restatement is one extra length-capped field in the same Claude call, and the site adds the pick's name. A template writes the line for keyword searches, dropped filters, cached requests, any search opened from an address (a shared link or a reload), or when the AI is down, so an AI-written line is only ever seen by the person who typed the request, on the answer it came with. AI-written lines are never stored.
- Filters: kind (recipe or meal), categories, max total time, max hands-on time, cost tier range, ingredients to include and exclude, serves at least N, travels well for at least N hours, scale levels (like "fat-ass" or "healthy"), and leftover keywords. Time, cost and ingredients are checked at the scale levels that make an entry match, so "super expensive steak dinner" finds steak at Fat-ass and links to that version.
- Each filter in use can be dropped without another AI call (values aren't edited in place). The home page's address holds the request and the filters (`/?q=…&time=30&richness=fat-ass`, levels written as on dish pages), so a search can be shared and reopened without asking Claude again (with the template's line).
- When nothing matches, the answer suggests dropping the one filter that brings back the most results.
- Plain keyword search over names, categories and ingredients is used when the request is a plain word or two, and as the fallback when the AI is off, slow, failing, refuses, or over its limits.
- Abuse and cost protection on the public search: a per-visitor rate limit on AI calls, a cache of identical (normalized) requests holding filters only, and a daily request and spend cap after which search uses keywords. Requests aren't stored, visitors' addresses are kept only as salted hashes for the rate limit, and nothing but the request text goes to Claude.
- **Estimated details.** After the owner saves recipes, Claude (Opus 5.5) estimates the blank details (total and hands-on time, cost tier, travels well, hours it holds) from the recipe's text. The work runs after the save has answered, the estimates are stored outside the content documents (so they create no revisions), and they're tied to a fingerprint of the recipe, so changing the recipe re-estimates it. Meals get no AI call: their worked-out details (from `add-meals`) use the dishes' estimates where the owner left blanks.
- Estimates are always marked as estimates ("~45 min", "~$$") on cards, dish pages (recipes and meals) and in search answers. Owner values always win. A failed estimate leaves the detail blank.
- The admin panel lists every estimate through the existing flags mechanism: the site adds a generated `estimates` section and an `estimated` flag to its manifest. Unticking "Still an estimate" and saving copies that value into the recipe as the owner's own.

## Capabilities

### New Capabilities

- `search`: the home page's search box, turning a request into filters, the answer (folding headline, answer line and its template, the large pick, what else fits), deterministic filtering and ranking of recipes and meals, droppable filters, shareable home page addresses, the no-results suggestion, the keyword fallback, abuse and cost protection, privacy and accessibility of search.
- `detail-estimates`: estimating blank details after a save, storing them apart from content, keeping them current, showing them as estimates everywhere, owner values winning, and listing and confirming them from the admin panel.

### Modified Capabilities

None in `openspec/specs/` yet: `add-recipe-site` and `add-meals` aren't archived. This change doesn't add requirements to their capabilities either. Where estimates show up on dish pages and cards, and where the admin lists them, the requirements live in `detail-estimates`, so the three changes merge in any archive order.

## Impact

- **Code:** new `src/search/` (filter schema, query normalization, the AI parser and the fake parser, keyword parser, search index, matcher and ranker, relaxation, address encoding), new `src/estimates/` (fingerprints, the estimator, the run after a save, effective details), `src/lib/ai.ts` (Anthropic client, model and effort settings, spend accounting), the answer line and its template (`src/search/answer.ts`), the home page `src/app/page.tsx` gaining the hero search box, a Suspense boundary for the answer and a client search view, a header search form on the other pages, `src/app/robots.ts`, the generated `estimates` section in the content API handlers and manifest, and the details display on cards and dish pages.
- **Data:** new tables `search_cache`, `search_limits`, `ai_usage` and `detail_estimates` (drizzle migration), with in-memory versions in fixtures mode. No change to `content_sections` or `content_revisions`, and no content migration.
- **Content API:** the manifest gains one generated section (`estimates`) and one flag (`estimated`). `GET` and `PUT /sections/estimates` start answering; revisions and restore for it are refused. No contract change; `CONTRACT_VERSION` stays 1, and the admin panel needs no code change.
- **Dependencies:** `@anthropic-ai/sdk` (zod is already a dependency from `add-recipe-site`).
- **Environment variables:** `ANTHROPIC_API_KEY`, `SEARCH_AI`, `SEARCH_AI_MODEL`, `SEARCH_AI_EFFORT`, `SEARCH_AI_TIMEOUT_MS`, `SEARCH_AI_ANSWER`, `SEARCH_AI_DAILY_REQUESTS`, `SEARCH_AI_DAILY_BUDGET_USD`, `SEARCH_RATE_PER_MINUTE`, `SEARCH_RATE_PER_DAY`, `SEARCH_IP_SALT`, `ESTIMATES_AI`, `ESTIMATES_AI_MODEL`, `ESTIMATES_AI_EFFORT`, `ESTIMATES_AI_TIMEOUT_MS`, `ESTIMATES_DAILY_BUDGET_USD`, `ESTIMATES_MAX_PER_RUN` (defaults and meaning in design.md Decision 12).
- **Infrastructure:** an Anthropic API key in a dedicated Console workspace with its own monthly spend limit as a backstop. Reuses the Neon database from `add-recipe-site`.
- **Tests:** Vitest units with a mocked Anthropic client (no real API calls in CI) for parsing, fallbacks, refusals, timeouts, caching, rate limits and spend caps, plus matching, ranking, relaxation, keyword parsing, fingerprints, the estimate run and the `estimates` section. Playwright with axe on the home page's answer states with the AI disabled (keyword fallback) and with the fake parser, and estimates shown on pages from fixture estimates.
