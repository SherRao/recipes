# Tasks

Each numbered group is one PR, using the repo's conventions. This change starts after `add-recipe-site` and `add-meals` are applied. Groups 1–10 ship with `SEARCH_AI=off` and `ESTIMATES_AI=off` in every deployed environment, so nothing calls Claude until group 12. No test makes a real API call.

## 1. AI settings, client and spend accounting

- [x] 1.1 Add `@anthropic-ai/sdk`. Verify that `pnpm install` and `pnpm build` succeed.
- [x] 1.2 Write `src/lib/ai.ts`: zod-parsed settings for every variable in design.md Decision 12 (an invalid value turns that path off and logs the variable's name; `fake` refused on `VERCEL_ENV=production`), a `createAiClient()` seam returning one `Anthropic` client only when a key is set, the per-model price table, and `costOf(model, usage)` in micro-dollars with unknown models costed at Opus rates. Verify with unit tests for defaults, invalid values, `fake` in production, and costs for an Opus and a Haiku `usage` with cache reads and writes.
- [x] 1.3 Add the drizzle schema and a migration for `search_cache` (key, filters and expiry only; no restatement column), `search_limits`, `ai_usage` and `detail_estimates` (design.md Decisions 7 and 9). Verify that the migration applies to a fresh PGlite database in a unit test.
- [x] 1.4 Implement the usage store (Postgres and in-memory): reserve a request for a purpose and day, add a call's tokens and cost, read today's totals. Verify with unit tests against PGlite and memory, including the UTC day boundary.
- [x] 1.5 Add every variable to `.env.example` with its default and meaning, and a README section on AI use: what's sent, what's stored, the caps, the Console spend limit, the price table to check against the pricing page, and that search addresses appear in Vercel logs. Add a unit test that fails if a test process has `ANTHROPIC_API_KEY` set without `SEARCH_AI=fake`. Verify that `pnpm format:check` and `pnpm test` pass.

## 2. Estimate storage, effective details and display

- [ ] 2.1 Implement `fingerprint(recipe)` in `src/estimates/fingerprint.ts` per design.md Decision 9. Verify with unit tests that changing a step, an ingredient, the story, an owner detail or an override changes it, and changing the photo or categories doesn't.
- [ ] 2.2 Implement the estimates store (Postgres and in-memory; fixtures mode seeded from `src/content/seed/estimates.json` stamped with current fingerprints) and the cached `getEstimates()` getter tagged `estimates`, returning only rows whose fingerprint matches the stored recipe. Add seed estimates for plain steamed rice (total ~25 min) and one more fixture blank. Verify with unit tests that a stale row and a row for a removed recipe aren't returned, and that every seed estimate is current.
- [ ] 2.3 Implement `effectiveDetails` in `src/estimates/effective.ts` on top of `resolveDetails`, and pass dishes' effective details into `add-meals`' worked-out meal details with the estimated mark propagated. Verify with unit tests for each `detail-estimates` scenario on owner values winning, level overrides over estimates, and Steak night with estimated rice.
- [ ] 2.4 Build the `Detail` component (owner values as before; estimates as "~45 min", "~$$", "~holds 3 hrs" with hidden "about … estimated" text) and the "~" footnote, and use it on recipe and meal cards, the dish page's muted line and details for recipes and meals, and the answer's pick, passing estimates into the client dish view. Verify with Playwright tests that rice's dish page shows "~25 min" with the footnote, a card shows "~", changing steak's level from its title keeps marks right, and axe passes on rice's dish page.

## 3. Estimating after a save

- [ ] 3.1 Implement the estimator call in `src/estimates/estimator.ts` per design.md Decision 9 (cached system block with calibration from owner values, recipe rendered at default levels, `messages.parse` with the nullable output schema, timeout, effort, model), plus a `fake` estimator with fixed values. Verify with unit tests on a mocked client: the request shape (`output_config.format`, effort, `cache_control` on the system block, no `thinking`), only blank fields kept, and out-of-range, hands-on above total and hours without travel dropped.
- [ ] 3.2 Implement `runEstimates()` in `src/estimates/run.ts`: selection by fingerprint and failure history (3 attempts per fingerprint, not within an hour), `ESTIMATES_MAX_PER_RUN`, the estimates budget, refusals, timeouts and API errors recorded as failed, upsert by recipe and fingerprint, then `revalidateTag("estimates", { expire: 0 })` when anything was stored. Verify with unit tests on a mocked client for each `detail-estimates` scenario on saving, failures, unrelated edits and the budget, and a compare-and-set test where a newer save wins over a slow run.
- [ ] 3.3 Call `after(() => runEstimates())` from the content API's recipes save and restore handlers, and add `scripts/run-estimates.mts` (`pnpm estimates:run`). Verify with unit tests that a recipes save answers before the run (mocked `after` captures the callback), a meals save schedules nothing, and a failing run leaves the save's response and stored content unchanged; and that the script runs against PGlite with the fake estimator.

## 4. Estimates in the admin panel

- [ ] 4.1 Add the generated `estimates` section to the manifest (title, description, layout with the `details` list, `name` text and `estimated` checkbox) and the `estimated` flag, per design.md Decision 13. Verify with unit tests on the manifest in fixtures mode and a wire-shape test against the contract types.
- [ ] 4.2 Implement `GET /sections/estimates` (generated data with `ref`, version from the data and the recipes version), an always-empty revisions page and 404 on restore. Verify with unit tests, including that the admin's flag finder logic (copied into the test as a fixture) finds every entry and that the anchor path matches the checkbox.
- [ ] 4.3 Implement `PUT /sections/estimates`: 409 when stale, confirmed entries written into recipe details through the checked recipes save path (one revision, `revalidateTag`), everything else ignored. Verify with unit tests for each `detail-estimates` admin scenario (confirming rice's time, stale list, edited names and removed items ignored) and that the fixtures read-only deployment refuses it with 503.
- [ ] 4.4 Document the estimates section and how to confirm an estimate in the README. Verify that `pnpm format:check` passes.

## 5. Filter model and addresses

- [x] 5.1 Write `src/search/filters.ts`: the `SearchFilters` zod schema, `sanitizeFilters(raw, vocab)` and the vocabulary built from categories and scales, per design.md Decision 2. Verify with unit tests for unknown slugs and tokens, two levels for one scale, reversed cost, out-of-range numbers, and list caps.
- [ ] 5.2 Implement `encodeFilters` / `decodeFilters` for the address format in design.md Decision 4 and chip labels ("under 30 min", "$ only", "Richness: Fat-ass", "meals only"). Verify with unit tests for a round-trip of every filter, levels encoded as `richness=fat-ass` like dish pages, no key equal to `with` or `serves`, every key in `add-recipe-site`'s `RESERVED_ADDRESS_WORDS`, a cost of "7" ignored, and labels.
- [ ] 5.3 Implement request normalization (NFKD, accents, case, spaces, trailing punctuation, 200 characters). Verify with unit tests that "Bougie recipes in 30 mins!" and "bougie recipes in 30 mins" normalize alike.

## 6. Search index, matching, ranking and relaxation

- [ ] 6.1 Build `getSearchIndex()` (`'use cache'`, tags for every content section used and `estimates`): recipes and meals' default plates, level combinations with the 64 cap, shown ingredients and effective details per combination. Verify with unit tests that steak has three combinations, mapo tofu nine, Steak night's combinations come from its dishes' scales, and an estimate shows up after `estimates` is revalidated.
- [ ] 6.2 Implement `matchEntry` per design.md Decision 5. Verify with unit tests for every `search` scenario on filter meanings, levels and meals: excluded mushrooms, blank time fails, estimated time passes, fat-ass steak, $$$ steak via Fat-ass, steak without butter at default, healthy excludes rice, Steak night with butter excluded, ingredient term matching "instant ramen noodles", and a meal with no category still matched.
- [ ] 6.3 Implement ranking and `relax` per design.md Decision 6. Verify with unit tests that the same filters give the same order, keyword hits in names rank first, the too-strict scenario suggests dropping "under 10 min" with 3 results, and the no-help case suggests a shorter request.

## 7. Keyword parsing

- [ ] 7.1 Implement the keyword parser and plain-word detection per design.md Decision 7. Verify with unit tests that "fat-ass steak under 45 min" gives Richness: Fat-ass, under 45 min and keyword steak; "ramen" and "steamed rice" are plain words; "cheap ramen with egg" gives $ only, include egg and keyword ramen; and each brief request gives sensible filters.

## 8. Cache, limits and caps

- [ ] 8.1 Implement the search cache and visitor limit stores (Postgres and memory) and the visitor hash with `SEARCH_IP_SALT` and the UTC date, with expiry cleanup. Verify with unit tests against PGlite and memory: a hit within 30 days returning the filters only, a miss after the vocabulary changes, minute and day limits, buckets expiring, and that no stored row contains the request text, a restatement or a raw address.

## 9. AI parser

- [ ] 9.1 Implement `src/search/ai-parser.ts` per design.md Decision 3, with the deterministic cached system prompt (including the voice rules and example restatements for `answer`) and the enum schema built from the vocabulary, and the `fake` parser table for the brief's requests with their filters and restatements (from `prototypes/home-answer-min/`'s canned lines, minus the dish names). Verify with unit tests on a mocked client: request shape (model and effort from settings, `output_config.format`, `cache_control` on the system block, byte-identical system text across two requests, no `thinking`, no `metadata`, only the request text in the user turn); and fallback on timeout, `RateLimitError`, `InternalServerError`, `stop_reason: "refusal"`, `stop_reason: "max_tokens"`, null `parsed_output`, and `understood: false` with no filters.
- [ ] 9.2 Implement `interpretRequest` with the guard order in design.md Decision 7 and usage recording in `after()`. Verify with unit tests on a mocked client that a plain word, a cache hit, AI off, a Vercel deployment without `DATABASE_URL`, an over-limit visitor and a reached daily cap each make no AI call and return the right `via` and note, and that a successful call caches its filters alone, returns its checked restatement for this response only, and records its cost.
- [ ] 9.3 Implement `answerLine` and the restatement checks in `src/search/answer.ts` per design.md Decision 14: the AI's restatement only for a fresh typed request (`q` only, `via=ai`, `Sec-Fetch-Site: same-origin`), `templateAsk(filters)` otherwise, quoted words for plain-word searches, the site's reply with the pick's name, the no-results and fallback lines, and `SEARCH_AI_ANSWER=off`. Verify with unit tests for each `search` scenario on the answer line and its template, including a restatement with a URL, one over 80 characters, one with markup, an edited chip, a crafted address, a decoded canonical address, a cache hit, and a `q`-only request with `Sec-Fetch-Site: cross-site`, `none` or no header.

## 10. Home search and the answer

The UI reference is `prototypes/home-answer-min/`, variant 1, **Quiet·Lean** (design.md Decision 14); its idle state is `add-recipe-site`'s Gallery.

- [ ] 10.1 Add the hero search box to `src/app/page.tsx` and a header search on every other page (a GET form to `/`, or a search link on phones where the header has no room), and render the answer inside one Suspense boundary that reads `searchParams`, with the idle gallery as its fallback, per design.md Decision 4: decode filters, or interpret a bare `q`. Add `noindex` metadata with the canonical `/` when the query holds `q` or a filter, and `src/app/robots.ts` disallowing `/?`. Verify with Playwright tests (fixtures, no key) that `/` with no query matches `add-recipe-site`'s home and `pnpm build` still prerenders its shell, searching from a dish page opens `/` with the request in the box, "fat-ass steak under 45 min" shows the three chips and steak as the pick linking to its Fat-ass version, "steamed rice" finds plain steamed rice, `/?q=steak` is `noindex`, and `robots.txt` disallows `/?`.
- [ ] 10.2 Build the client search view: the heading folding away (visually hidden, still the `h1`) and the box gliding up, canonical address replacement, chips removable and editable without AI (switching the line to the template), the pending "reading that" state with Esc to cancel, live-region announcements, focus moves, the fallback note, the no-results suggestion in the pick's place, and clearing back to `/`. Verify with Playwright tests that removing and editing chips changes the address, pick and results with no parse (asserted through a request counter exposed by the fake parser), a shared address reproduces the chips, pick and results with the template's line, a `?q=` address opened directly rather than from the box shows the template's line, the too-strict search shows its suggestion, and keyboard-only chip removal moves focus.
- [ ] 10.3 Build the answer per design.md Decision 14: the answer line in large type, the pick as one row (64 px square thumbnail cropped at its focal point, the name, one details line with "meal, n dishes" for meals and "~" for estimates), and what else fits as the gallery's grid of the other results in rank order, with "nothing else fits that." and "see all". Verify with Playwright tests for 0, 1, 2 and 6 results (the prototype README's table of asks), a meal as the pick, and that the pick and the first grid card are never the same entry.
- [ ] 10.4 Verify the no-JavaScript path with a Playwright test that searches with scripts disabled, sees the line, pick and results, and follows a chip link.
- [ ] 10.5 With `SEARCH_AI=fake`, add Playwright tests for the brief's four requests typed in the box (chips, the AI restatement, pick and results) and for each one's canonical address reopened in a new browser context (same chips, pick and results, the template's line), and axe checks on `/` idle, with an answer, with none, and with the fallback note, at 1440×900 and 390×844.
- [ ] 10.6 Run the `web-design-guidelines`, `design-taste-frontend` and `emil-design-eng` reviews on the home page's idle and answer states and the header search against the Quiet·Lean prototype, and fix findings. Verify that the Playwright and axe tests in 10.1–10.5 still pass.

## 11. Integration check

- [ ] 11.1 Run the whole suite on a clean checkout with no database and no API key: `pnpm lint`, `pnpm format:check`, `pnpm test`, `pnpm build` and `pnpm test:e2e`. Verify that all pass, and the build shows dish and category pages still prerendered and `/` as a prerendered shell with one dynamic boundary.

## 12. Production rollout

- [ ] 12.1 Run the migration in each Neon branch and release with `SEARCH_AI=off` and `ESTIMATES_AI=off`. Verify that production search answers with keyword results and `ai_usage` stays empty.
- [ ] 12.2 Create the dedicated Console workspace with a monthly spend limit and a key; set `ANTHROPIC_API_KEY` and `SEARCH_IP_SALT` in Production and Preview (Preview with lower caps). Verify with `vercel env ls`.
- [ ] 12.3 Set `ESTIMATES_AI=on`, release, run `pnpm estimates:run` against production. Verify that blank details show "~" values on the site and the admin's "Estimated details" list shows them, and confirm one estimate from the admin to see it unmarked on the next load.
- [ ] 12.4 Set `SEARCH_AI=on` and release. Verify the brief's four requests in production give sensible chips and restatements in the owner's voice, a repeat request is served from the cache with the template's line, a shared address shows the template's line, `SEARCH_AI_ANSWER=off` switches every line to the template, and `ai_usage` shows the spend and non-zero cache-read tokens on back-to-back requests.

## Workflow follow-up

- Archive this change after 12.4 (after `add-recipe-site` and `add-meals`), syncing the `search` and `detail-estimates` specs into `openspec/specs/`.
- Decide the model question in design.md Open Questions after a week of real requests; switching is an env change.
