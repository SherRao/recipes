# Design

## Context

See proposal.md for the motivation. These are the facts that shape the approach:

- **Content comes from `add-recipe-site` and `add-meals`.** Sections `site`, `categories`, `scales`, `recipes` and `meals`, each one JSON document read through `'use cache'` getters tagged `content:<key>` and expired with `revalidateTag(tag, { expire: 0 })` by the content API's save and restore handlers. Recipe details are `serves` (required), `totalMinutes`, `handsOnMinutes`, `cost` (1–3), `travelsWell`, `holdsHours`, all optional except `serves`, and blank means absent, never zero. Level overrides (time and cost) are resolved by `resolveDetails`, later scale wins per field. Lines are filtered by `lineShown(tags, chosen)`. Level tokens are `<scale id>:<level id>`.
- **Meals' details are worked out, not entered** (`add-meals`, `meal-content`): for a plate and levels, serves is the smallest, hands-on the sum, total the larger of the longest dish and that sum, cost the highest, travels well only if every dish does and holds for the shortest; any blank input makes the result blank; owner-set meal values win. Meal and recipe addresses carry levels in the query (`?richness=fat-ass`).
- **The site is mostly prerendered.** Dish pages (recipes and meals), the home page and category pages are cached until a save. Reading `searchParams` or `headers()` on the server makes a route dynamic; with Cache Components, doing it inside a Suspense boundary keeps the rest of the page as a prerendered shell.
- **The home page is the Gallery** (`add-recipe-site` Decision 12): the site intro, category chips that link to `/categories/<slug>`, and a photo grid of cards under a header per category. Recipes and meals are both shown on the **dish page** (`add-recipe-site` Decision 10), whose address carries levels as `richness=fat-ass`, `serves`, and for meals `with`.
- **The UI is decided.** In round 2 the owner picked the **Answer** behaviour ("for the functionality purely"): the search box as the hero above the Gallery, and an answer that narrates in the owner's voice, shows one pick, and narrows the gallery to what else fits. Round 3 settled how it looks (one headline at a time, quiet chips, "Quiet"), and in round 4 the owner picked **Quiet·Lean**, the smallest pick. The UI reference is `prototypes/home-answer-min/` (variant 1); its README lists what each round removed. The earlier home and search prototypes were deleted and are in git history before commit `eb4e3b7`.
- **Next 16 `after()`** (`node_modules/next/dist/docs/01-app/03-api-reference/04-functions/after.md`) runs a callback after the response is sent, from route handlers too, for up to the route's `maxDuration`, and runs even when the handler failed.
- **Contract v1 flags are computed by the admin.** The admin's flag page (`SherRao/admin` `src/app/p/[project]/flags/[flag]/find.ts`) reads every section listed in the manifest through `GET /sections/:key` and lists every object whose `<flag>` key is `true`, labelled with its `name`, and links to `#f-<path>-<flag>` in that section's editor. The editor keeps keys that aren't in the layout when it saves (`src/editor/form-state.ts`, `clean` spreads the stored value). `add-recipe-site` reports `flags: []`.
- **Claude API** (bundled `claude-api` skill docs, TypeScript SDK `@anthropic-ai/sdk`): structured outputs through `client.messages.parse` with `output_config.format: zodOutputFormat(schema)`, giving `parsed_output` (null when parsing failed); `output_config.effort` sets effort (`low` … `max`); on `claude-opus-5-5` thinking is always on and effort is the only depth control, so `thinking` is omitted; `stop_reason` can be `refusal` (with `stop_details`) or `max_tokens`; prompt caching is a prefix match with `cache_control: { type: "ephemeral" }` on the system block and a 512-token minimum on current models; `usage` reports input, cache-write, cache-read and output tokens. Listed prices: Claude Opus 5.5 $4 / $20 per million input / output tokens, cache reads $0.20; Claude Haiku 5.5 $0.10 / $0.50.

## Goals / Non-Goals

**Goals:**

- The AI only translates words into a small, typed filter object and a short restatement of the ask. Everything else a reader sees (which entries, in what order, at which level, which one is the pick) is decided by plain, tested code over the site's own data.
- Search is never broken by the AI: every AI problem degrades to keyword results on the same page.
- A hard ceiling on what the public can spend: cache, per-visitor limit, daily caps, and a Console spend limit behind them.
- Estimates never overwrite, hide or masquerade as the owner's values, and never touch content history.
- No contract change and no admin code change.

**Non-Goals:**

- Search-as-you-type, autocomplete, spelling correction beyond what the AI does, or a conversation with the AI.
- Letting the AI read recipes at search time, rank results, pick the top result, or write any text the reader sees beyond the capped restatement in the answer line (Decision 14).
- A separate `/search` page. The home page is the search page.
- Matching meal swaps (non-default plates) or scaling servings to meet a "serves" filter.
- Per-level estimates (estimates fill the base details only).
- Analytics on what people search for.

## Decisions

### 1. Claude makes filters, the site does the searching

The request goes to Claude with the site's vocabulary (categories and scales), and comes back as one `SearchFilters` object (Decision 2). The site validates it, then filters and ranks its own index (Decision 5).

- **Why:** the catalogue is tens of entries with structured details, so exact filtering is cheap and explainable. Filters can be shown as chips, edited, shared in an address and replayed with no AI call. The AI's answer is small (a few hundred tokens) and never contains content, so it can't hallucinate a recipe.
- **Alternative: send the catalogue to Claude and let it pick.** Better at fuzzy vibes, but every search costs the whole catalogue in tokens, results can't be explained as chips, the same request can give different results, and a model mistake shows a wrong recipe.
- **Alternative: embeddings.** Needs a vector store and re-embedding on save, and still can't do "under 30 minutes" or "$$$ only". Not worth it at this size.

### 2. The filter model

```ts
type SearchFilters = {
    kind?: "recipe" | "meal"; // absent: both
    categories: string[]; // category slugs, any one matches
    maxTotalMinutes?: number;
    maxHandsOnMinutes?: number;
    costMin?: 1 | 2 | 3;
    costMax?: 1 | 2 | 3;
    include: string[]; // ingredient terms, all must match a shown line
    exclude: string[]; // ingredient terms, none may match a shown line
    minServes?: number;
    travelsHours?: number; // travels well and holds at least this long
    levels: string[]; // level tokens, at most one per scale
    keywords: string[]; // matched against names, category names and ingredients
};
```

- One zod schema (`src/search/filters.ts`) is the source of truth for the parser output, the address encoding and the keyword parser's output. `sanitizeFilters(raw, vocab)` drops unknown category slugs and level tokens, keeps the first level per scale, swaps `costMin`/`costMax` if reversed, drops numbers out of bounds (times 1–2880 minutes, serves 1–100, hours 0.5–48), trims and lowercases terms, removes duplicates, and caps each list at 5 entries of at most 40 characters.
- `kind` is set only when the request distinguishes ("a full meal", "just a side", "meals"). "Recipes" in casual speech ("bougie recipes") doesn't set it, and "dinner" doesn't either.
- Dish and ingredient words go to `keywords` unless the request is explicitly about an ingredient ("with instant ramen", "no mushrooms").
- Cost words map to tiers by the prompt: "cheap" → max $, "expensive"/"super expensive" → min $$$. "Fancy" and "bougie" map to categories (from their names and blurbs), not to cost.

### 3. The parser call

`src/search/ai-parser.ts`, with the shared client in `src/lib/ai.ts`.

- **Client:** official `@anthropic-ai/sdk`, one module-level `new Anthropic()` reading `ANTHROPIC_API_KEY`, created only when AI is on. Per request: `maxRetries: 0` and `timeout: SEARCH_AI_TIMEOUT_MS` (default 5000) as request options, plus an `AbortSignal` tied to the same deadline. A retry would blow the latency budget; the keyword fallback is the retry.
- **Request:** `client.messages.parse` with `model: SEARCH_AI_MODEL` (default `claude-opus-5-5`), `output_config: { effort: SEARCH_AI_EFFORT (default "low"), format: zodOutputFormat(ParserOutput) }`, `max_tokens: 2048` (thinking is always on for Opus 5.5 and counts against it), no `thinking`, no `temperature` (rejected on some current models), no `metadata`.
- **Schema:** the API-facing `ParserOutput` is the filter shape with every field required and nullable or an array (what structured outputs handle best), plus `understood: boolean` (false when the request isn't about food) and `answer: string | null`, the ask restated in the owner's voice for the answer line (Decision 14). Category slugs and level tokens are `z.enum`s built from the current vocabulary in the owner's order, so the model can't invent them. Number bounds aren't relied on in the API schema; `sanitizeFilters` enforces them afterwards.
- **System prompt (stable, cached):** fixed instructions (Decision 2's rules, examples of the brief's requests and their filters and restatements, rough meanings: "quick" ≈ 30 min, "weeknight" ≈ 45 min, "potluck" ≈ serves 6+ and travels; the voice for `answer`: lowercase, casual, like texting a friend, a question of at most 80 characters that restates the ask and never names a dish, because Claude doesn't know what fits), then the vocabulary: each category's slug, name and blurb, each scale's levels with names and which is default, and the cost tiers. Built deterministically (owner order, no dates or ids that vary), one `system` text block with `cache_control: { type: "ephemeral" }`, about 1.5–2.5K tokens, above the 512-token minimum. The user turn is only the request text, wrapped as data ("The reader typed: …").
- **Cache economics:** traffic is low, so the 5-minute cache will often be cold; a write costs 1.25× input and a read 0.05× on Opus 5.5, so one hit per write pays for it. The vocabulary changes only on a categories or scales save, which also changes the enum schema, so both change together.
- **Outcomes that fall back to keywords** (never cached, reason logged without the request text): timeout or abort; any `Anthropic.APIError` (429, 5xx, 529 overloaded, auth); `stop_reason` of `refusal` (log `stop_details.category`) or `max_tokens`; `parsed_output` null; `sanitizeFilters` leaving nothing and `understood: false`. A sanitized answer with `understood: false` but some filters is used as is.
- **Prompt injection:** the request is untrusted. The worst a crafted request can do to the filters is make them odd, because the output is schema-bound with enumerated vocabulary, the site never executes model text, and the system prompt holds nothing secret. The `answer` restatement is the one piece of model text the site shows; Decision 14 bounds it.

### 4. Flow: the home page is the search page, filters in its address

- **The box.** On `/` the hero holds a `<search>` landmark with a GET form to `/` (`q`), a growing text box and one filled submit button; under it a single line of example asks. Every other page has a quieter search field in its header (or, on phones where the header has no room, a search link to `/`) with the same GET form to `/`. There is no separate public JSON endpoint and no `/search` route; the home page is the endpoint.
    - **Why no `/search`:** the owner's pick puts the answer on the home page above the gallery, so a second route would render the same page. One address per search, and the home page stays the one place to start.
- **Address format:** `/?q=<request>&via=ai|kw|cache&kind=meal&cat=<slug>&cat=<slug>&time=30&hands=20&cost=1-2&has=instant+ramen&without=mushrooms&feeds=6&travels=2&richness=fat-ass&kw=steak`. `encodeFilters` / `decodeFilters` round-trip through the schema; invalid values are dropped.
    - **One scheme with the dish pages.** Levels are written as on dish pages (`richness=fat-ass`, scale id as the key), so a level reads the same in a search address and in the result link it leads to. The other keys never reuse a dish page word for a different meaning: `with` is a meal's picks and `serves` the servings word, so the ingredient filter is `has` and "serves at least" is `feeds`. Every key here is in `add-recipe-site`'s reserved address words, so no scale id can collide with one. Category chips stay paths (`/categories/<slug>`), so `cat` only ever means the search filter.
- **Rendering `/`** (`src/app/page.tsx`): the static shell (header, hero heading and intro, the box) prerenders, and one Suspense boundary reads `searchParams`. Its fallback is the idle Gallery, so the prerendered page with no query is exactly `add-recipe-site`'s home. With a query: if `via` or any filter param is present, it decodes the filters and renders the answer (Decision 14) without AI; if only `q` is present, it runs `interpretRequest(q, ctx)` (Decision 7), renders the answer (with the AI's line only when Decision 14 allows it), and a small client island replaces the address with the canonical filter address (`history.replaceState`), so copying the address shares filters, not a request that would be re-interpreted. Without JavaScript the address keeps `?q=`, and reopening it hits the cache and shows the template's line.
- **Chips** are links to the same address without (or with an edited) filter, so they work without JavaScript and never call the AI. With JavaScript, the client view navigates with `router.replace` and moves focus (Decision 11). Number chips open a small number input; the cost chip a $ / $$ / $$$ range picker. Clearing the box goes to `/`.
- **Pending state:** with JavaScript, submitting dims the page and shows one quiet "reading that" line (`aria-busy`, polite live region) without moving the layout, until the answer streams in. Esc cancels. Without JavaScript the Suspense fallback is the idle gallery.
- **Not indexed:** when the query holds `q` or any filter, `generateMetadata` returns `robots: { index: false, follow: false }` with the canonical URL `/`. `src/app/robots.ts` disallows `/?` (home page addresses with a query) and nothing else, so `/`, category pages and dish pages (whose queries are levels) stay crawlable.
- **Alternative: a POST JSON API plus client-side filtering.** Instant chip edits, but two code paths (no-JS needs the server anyway), and a JSON endpoint is easier to script against. Server rendering over a cached index is fast enough for tens of entries.

### 5. Search index and matching

`getSearchIndex()` (`'use cache'`, tagged `content:recipes`, `content:meals`, `content:categories`, `content:scales` and `estimates`, `cacheLife('max')`) precomputes one entry per recipe and per meal:

- name, slug, kind, main and extra category names, normalized searchable text;
- for each **level combination** (cartesian product of the entry's scales' levels, default combination first; if a product passes 64, only the default and every single-scale change from it): the shown ingredient items (normalized), and the effective details (Decision 10) with which values are estimates.
- For a meal: its default plate, with scales the union of its dishes' scales; ingredients are each dish's shown lines at the combination with the meal's skips and adds applied, and details are `add-meals`' worked-out details for that plate and combination, with estimates filled in. Functions from `add-meals` are reused, not reimplemented.

`matchEntry(entry, filters)` (pure):

1. `kind` and `categories` (main or extra) are checked once.
2. Level filters fix those scales; an entry that doesn't use a named scale fails. Combinations are tried in order (default first); the entry matches on the first combination that passes every remaining filter, and that combination is the result's version.
3. Details: a filter on a detail fails when the effective value is blank. `travelsHours` needs `travelsWell === true` and `holdsHours >= N`. `minServes` uses `serves` as written.
4. Ingredient terms match an ingredient's normalized item text as whole words, plural-insensitive (strip a trailing `s`/`es`), all words of the term in order ("instant ramen" matches "instant ramen noodles, 1 pack").
5. Keywords match the name, category names or any shown ingredient; each keyword must match something.

Normalization everywhere: NFKD, strip accents, lowercase, collapse spaces, drop punctuation except inside numbers.

### 6. Ranking and the no-results suggestion

- **Order:** score = 3 per keyword hit in the name + 2 per hit in a category name + 1 per hit in an ingredient, + 1 when the match is at the default levels; then fewer estimated values among the filtered details; then the main category's position in the categories section (no category last); then position in its section, recipes before meals at equal position. Deterministic for the same content and filters. At most 50 results.
- **Relaxation:** if there are no results, `relax(filters)` re-runs the match once per removable filter (each keyword, each include and exclude term, each level, `kind`, the category set as one, each detail limit) and suggests the one with the most results. Ties go to the earlier filter in this order: detail limits, levels, kind, categories, excludes, includes, keywords. If none brings anything back, the page suggests a shorter request and links to the home page. Pure code, at most a dozen passes over tens of entries.
- **Display:** the first result is the pick and the rest are "what else fits" (Decision 14). Both use the details line (time, cost, plus serves or travel hours when filtered on, with "~" for estimates) and say "fat-ass version" when the matched combination isn't the default. Every link carries the combination's non-default levels.
- **The pick is the first result.** The order already prefers matches whose filtered details are the owner's rather than estimates, which is the prototypes' rule for the pick ("ziti beats the shawarma because the shawarma's 'travels 2 hr' is an estimate"), so no second rule is needed.

### 7. Interpreting a request, with guards in order

`interpretRequest(q, ctx)` in `src/search/interpret.ts`, where `ctx` holds the vocabulary, the stores, the visitor's hashed address and the settings:

1. **Normalize** (Decision 5's rules, cut to 200 characters). Empty → no filters.
2. **Plain words:** one or two tokens that all match the vocabulary of names, category names, ingredient items or level names → keyword parser, `via=kw`, no notice.
3. **AI off** (`SEARCH_AI=off`, no key, or a Vercel deployment without `DATABASE_URL`, since limits can't be shared without it) → keyword parser with no notice (it's the normal mode there).
4. **Cache:** key = SHA-256 of normalized request + vocabulary fingerprint (hash of the categories and scales the prompt uses) + model + prompt version. Hit → filters, `via=cache`, and the template's line (Decision 14). Not counted against limits.
5. **Visitor limit:** increment the visitor's minute and day buckets; over `SEARCH_RATE_PER_MINUTE` (default 6) or `SEARCH_RATE_PER_DAY` (default 60) → keyword results with "Smart search is taking a breather, here are plain matches."
6. **Daily cap:** if today's (UTC) search requests ≥ `SEARCH_AI_DAILY_REQUESTS` (default 300) or estimated spend ≥ `SEARCH_AI_DAILY_BUDGET_USD` (default 2) → keyword results with the same note. Otherwise reserve one request.
7. **AI parse** (Decision 3). Success → sanitize the filters and check the restatement (Decision 14), store the filters alone in the cache (30-day expiry), `via=ai`. The restatement goes into this response only and is never stored. Failure → keyword parser with "Couldn't reach the smart search, so these are plain matches."
8. After the response (`after()`): add the call's cost from `usage` to today's spend, and delete expired cache and limit rows now and then.

- **Keyword parser** (`src/search/keyword-parser.ts`): recognizes `<number> min|mins|minutes|hr|hrs|hours` (with "under"/"less than"/"in") as `maxTotalMinutes`; `$`, `$$`, `$$$`, "cheap", "expensive" as cost; scale level names and ids as levels; exact category names or slugs as categories; "meal(s)" as kind; "with X" / "no X" / "without X" as include/exclude; stop words are dropped ("recipes", "that", "i", "can", "make", "dish", …); what's left becomes keywords. It's the AI-off path and the fallback, so it's tested against the same brief requests (with weaker but sensible results).
- **Spend accounting:** `src/lib/ai.ts` holds a price table per model (Opus 5.5: $4 input, $5 5-minute cache write, $0.20 cache read, $20 output per million; Haiku 5.5: $0.10 / $0.125 / $0.01 / $0.50) and computes each call's cost from `usage`. An unknown model is costed at the Opus rates and logs a warning, so a typo in the model name can't make spend look free. Reservation before the call plus cost after it means concurrent searches can overshoot the cap by at most the few in flight.
- **Stores** (`src/search/store.ts`): Postgres when `DATABASE_URL` is set, in-memory otherwise (local dev and tests). Tables:
    - `search_cache (key text primary key, filters jsonb, created_at, expires_at)`: filters only, so the cache saves cost without ever replaying an AI-written line;
    - `search_limits (bucket text primary key, count int, expires_at)`, buckets `m:<visitor>:<yyyymmddhhmm>` and `d:<visitor>:<yyyymmdd>`, incremented with one `insert … on conflict do update … returning count`;
    - `ai_usage (day date, purpose text, requests int, input_tokens, cache_write_tokens, cache_read_tokens, output_tokens bigint, cost_micro_usd bigint, primary key (day, purpose))`, purposes `search` and `estimates`.
- **Visitor hash:** HMAC-SHA256 with `SEARCH_IP_SALT` over the first `x-forwarded-for` address (set by Vercel) and the UTC date, so a visitor can't be followed across days and the raw address is never stored. Rows expire within two days. Without a salt in production, AI search is off.
- **Alternative: Upstash Redis for limits.** The natural tool for counters, but it's another marketplace integration and secret for tens of writes a day; Neon is already there. Revisit if search traffic grows. Vercel's firewall rate rules can be added on top for floods, independent of this.

### 8. Privacy

- Sent to Anthropic: the request text (≤ 200 characters) and the site's own categories and scales. No address, user agent, cookie or `metadata.user_id`.
- Stored by the site: cache fingerprints and filters (30 days), salted hashed visitor buckets (≤ 2 days), daily usage counts. Restatements, which paraphrase what someone typed, are never stored (Decision 14). No request text in the database or application logs; failure logs carry the reason and model only.
- Outside the site's control, and documented in the README: the request is in the `/?q=` address, so it appears in the reader's browser history and in Vercel's request logs for their retention period; Anthropic processes it under its API data policy.

### 9. Estimating blank details after a save

- **Trigger:** the content API's `PUT /sections/recipes` and restore handlers call `after(() => runEstimates())` after a successful write. The backfill script `pnpm estimates:run` (`scripts/run-estimates.mts`) calls the same function. Meals saves trigger nothing (Decision 10).
- **What a run does** (`src/estimates/run.ts`): read recipes from the store (not the cache); for each recipe, compute its **fingerprint** = SHA-256 of a canonical JSON of name, story, serves, scales used, ingredients and steps (with level tags), the owner's details and overrides, plus `ESTIMATOR_VERSION` and the model. Photo and categories are left out, so a photo change doesn't re-estimate. A recipe needs work when it has a blank estimable detail and its stored row has a different fingerprint, or has none, or failed fewer than 3 times for this fingerprint and not within the last hour. Up to `ESTIMATES_MAX_PER_RUN` (default 10) recipes per run, in section order, one call each; the rest wait for the next save or the script. After storing anything, `revalidateTag("estimates", { expire: 0 })`.
- **The call:** same client, `client.messages.parse` with `ESTIMATES_AI_MODEL` (default `claude-opus-5-5`), `ESTIMATES_AI_EFFORT` (default `low`), `timeout: ESTIMATES_AI_TIMEOUT_MS` (default 30000), `maxRetries: 1`, `max_tokens: 4096`. Output schema: `{ totalMinutes, handsOnMinutes, cost, travelsWell, holdsHours }`, each nullable ("can't tell"). Only blank fields are kept from the answer.
- **Prompt:** a cached system block with instructions (estimate for the recipe as written, at its servings, for a home cook; hands-on means active work; "travels well" means survives a couple of hours at room temperature in a container and still tastes right) and **calibration**: the owner's own filled-in details for up to 12 recipes (name and details), so "$$" and "quick" mean what the owner means. The user turn is the recipe rendered as plain text at its default levels (name, story, serves, ingredients with amounts, numbered steps) and the owner's filled-in details.
- **Checks before storing:** bounds as in Decision 2, integer minutes, hands-on not above the effective total (owner or estimated), `holdsHours` only when travels well (owner or estimated), dropped field by field.
- **Concurrency:** no lock. Rows are upserted per recipe with the fingerprint; readers only use a row whose fingerprint matches the recipe as currently stored, so a slow run that finishes after a newer save writes a row nobody reads until it's replaced. Two overlapping runs can duplicate a call, which the budget absorbs.
- **Budget:** `ESTIMATES_DAILY_BUDGET_USD` (default 1), counted in `ai_usage` under `estimates`, separate from search, so public search can't starve the owner's estimates and vice versa.
- **Storage:** `detail_estimates (recipe text primary key, fingerprint text, model text, values jsonb, status text, attempts int, updated_at)`; `status` is `ok` or `failed`. Fixtures mode uses an in-memory store seeded from `src/content/seed/estimates.json` (values per recipe slug), stamped with each fixture recipe's current fingerprint at load, so fixture edits never make seed estimates stale.
- **Alternative: estimate at search time.** Adds latency and cost to every search and makes results depend on a live call. Rejected by the brief.
- **Alternative: write estimates into the recipes document** (with an `estimated` flag per field). Uses the flags mechanism directly, but every estimate becomes a revision, an estimate landing mid-edit makes the owner's next save stale, and the owner's own history fills with machine edits.

### 10. Effective details: owner first, then estimate

- `effectiveDetails(recipe, chosenLevels, estimate)` (`src/estimates/effective.ts`) = `resolveDetails` from `add-recipe-site` for owner values and overrides, then each still-blank field filled from the estimate, returning values plus a set of which fields are estimated. Only a matching-fingerprint estimate is passed in.
- **Meals:** `add-meals`' worked-out details take each dish's details as input; this change passes each dish's effective details, and a meal detail is marked estimated when any dish value it used was estimated. Owner-set meal values win and are never marked. So meals never need their own AI call.
- **Getter:** `getEstimates()` (`'use cache'`, tag `estimates`) returns current rows. Dish pages, cards and the search index read it alongside content, so a new estimate shows on the next load like a save does.
- **Display:** one `Detail` component prints owner values as in `add-recipe-site` and estimates as `~45 min` / `~$$` / `~holds 3 hrs` with visually hidden text "about 45 minutes, estimated"; each page with an estimate has a short footnote "~ = our best guess from the recipe, not measured" in the owner's voice. The client dish view gets estimates in its props, so changing levels from the title keeps the marks right.

### 11. Accessibility details

- The hero form and the header form are `<search>` elements with a visible or visually hidden label ("ask for something, or search by name"), a text box, and a submit button. `/` jumps to the box.
- When the hero heading folds away it's visually hidden, not removed, so the page keeps one `h1`.
- The answer line, the result count ("5 more that fit") and the fallback note are in one polite live region; the pick is a link whose name is the dish's name and its details line.
- Chips are a list; each has its label and a remove button named "Remove filter: under 30 min". After removal, focus moves to the next chip, or the previous, or the results heading. Editable chips open a labelled input in a popover that returns focus on close.
- Estimate marks carry hidden "estimated" text; `~` alone is never the only signal.
- Axe runs on `/` idle, with an answer, with no results, and with the fallback note.

### 12. Configuration

| Variable                     | Default           | Meaning                                                                                                            |
| ---------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------ |
| `ANTHROPIC_API_KEY`          | none              | Claude API key. Without it, search is keyword-only and nothing is estimated.                                       |
| `SEARCH_AI`                  | `on`              | `on`, `off`, or `fake` (canned parser for tests; refused on `VERCEL_ENV=production`, which falls back to `off`).   |
| `SEARCH_AI_MODEL`            | `claude-opus-5-5` | Model for request parsing. `claude-haiku-5-5` is the cost option (Open Questions).                                 |
| `SEARCH_AI_EFFORT`           | `low`             | `output_config.effort` for parsing.                                                                                |
| `SEARCH_AI_TIMEOUT_MS`       | `5000`            | Time limit for one parse, after which keywords are used.                                                           |
| `SEARCH_AI_ANSWER`           | `on`              | `on` shows the AI's restatement to the person who typed the request; `off` always uses the template (Decision 14). |
| `SEARCH_AI_DAILY_REQUESTS`   | `300`             | AI parses per UTC day, site-wide.                                                                                  |
| `SEARCH_AI_DAILY_BUDGET_USD` | `2`               | Estimated search spend per UTC day.                                                                                |
| `SEARCH_RATE_PER_MINUTE`     | `6`               | AI parses per visitor per minute.                                                                                  |
| `SEARCH_RATE_PER_DAY`        | `60`              | AI parses per visitor per UTC day.                                                                                 |
| `SEARCH_IP_SALT`             | none              | Secret for hashing visitor addresses. Required for AI search in production.                                        |
| `ESTIMATES_AI`               | `on`              | `on`, `off`, or `fake` (fixed values for tests; refused in production).                                            |
| `ESTIMATES_AI_MODEL`         | `claude-opus-5-5` | Model for estimates.                                                                                               |
| `ESTIMATES_AI_EFFORT`        | `low`             | `output_config.effort` for estimates.                                                                              |
| `ESTIMATES_AI_TIMEOUT_MS`    | `30000`           | Time limit for one estimate.                                                                                       |
| `ESTIMATES_DAILY_BUDGET_USD` | `1`               | Estimated estimate spend per UTC day.                                                                              |
| `ESTIMATES_MAX_PER_RUN`      | `10`              | Recipes estimated per run after a save.                                                                            |

Settings are parsed once with zod in `src/lib/ai.ts`; an invalid value turns that AI path off and logs one error naming the variable, so a typo can never mean unlimited spend or a broken page. All are documented in `.env.example` and the README.

### 13. The admin panel lists estimates through a generated section

The contract's flags are computed by the admin from section data, but estimates live outside the sections. So the site adds a **generated section**:

- The manifest lists a sixth section, `estimates` ("Estimated details": "Details the AI guessed because you left them blank. Untick "Still an estimate" and save to keep a value as yours. To change a value, edit the recipe; that replaces the estimate."), and the flag `{ key: "estimated", title: "Estimated details", description: "Everything the AI estimated that you haven't confirmed." }`.
- `GET /sections/estimates` builds its data from the store on each request: `{ details: [{ ref: "recipe:plain-steamed-rice:totalMinutes", name: "Plain steamed rice: total time ~25 min", estimated: true }, …] }`, one entry per current estimated field, in recipe order. Its version is a hash of that data plus the recipes section's version.
- Layout: a `list` `details` (item "estimate", summary `name`) with a `text` field `name` (hint: "for reference, changes here are ignored") and a `checkbox` `estimated` labelled "Still an estimate". `ref` isn't in the layout and round-trips because the editor keeps unknown keys. The admin's flag page lists each entry labelled "details: Plain steamed rice: total time ~25 min" and links to `#f-details-<i>-estimated`, the checkbox itself.
- `PUT /sections/estimates`: refused with 409 if the version isn't current. For each entry with `estimated: false` whose `ref` is a current estimate, the value is written into that recipe's details as an owner value, through the same checked save path as the recipes section (advisory lock, schema, `checkContent`, one revision, `revalidateTag`), which then triggers its own `after()` run (a no-op for confirmed fields). Every other change (edited names, removed or added items) is ignored. Responds with the new generated version.
- Revisions for `estimates` are always an empty page; restore answers 404.
- **Alternatives:**
    - A contract addition for read-only or computed flags. Cleaner, but it changes three repos for one list.
    - Overlay an `estimated: true` key onto recipes in `GET /sections/recipes` and strip it on save. Makes the editing read differ from the stored data and the revision history, and risks the overlay being saved back.
    - No admin listing; show estimates only on the site. Fails the brief.

### 14. The answer

The UI reference is `prototypes/home-answer-min/`, variant 1, **Quiet·Lean**.

- **Order on the page:** the box at the top with the request in it; the light chips under it ("read as …"); the answer line; the pick; a hairline and the gallery narrowed to what else fits. That's question, how it was read, answer, pick, then the rest (round 3's fix for round 2's out-of-order blocks). The search button is the only filled-black thing; chips are quiet tinted pills, and the pick's details are plain text with the ones that matched the ask in ink.
- **The answer line** is two parts in one line of large type: a restatement of the ask, then the reply. `answerLine(restatement, filters, pick, via)` in `src/search/answer.ts`:
    - **Restatement:** the AI's `answer` only for a fresh typed request (below) with `SEARCH_AI_ANSWER` on; otherwise `templateAsk(filters)` ("something bougie, under 30 min?", built from chip labels, like the prototype's `askPhrase`). For a plain-word search it's the words quoted ("“mash”?").
    - **Reply:** always the site's: "go with the <pick>." (for keyword matches "that's the <pick>."), or "nothing fits all of that." When AI was expected but not used it's "smart search is down right now. plain word match: the <pick>." The pick's name comes from the results, never from the model, so the line can't name something that isn't the pick.
    - **Why the AI only restates:** Claude never sees the catalogue (Decision 1), so it can't say anything true about the pick. Restating the ask is the part that carries the voice ("potluck that survives a 2hr drive?"), costs about 20 output tokens in a call that's already being made, and can't be wrong about the food.
- **Checking the restatement** before it's shown: trimmed, one line, at most 80 characters, no URL, email address, `@` handle or markup (`<`, `>`), ends with "?", and the request was `understood`. Anything else is dropped (stored as null) and the template is used. It's always rendered as text, never as HTML.
- **Only the asker sees the AI's line (the owner's call).** A fresh typed request is a `q`-only address, interpreted by a real AI call for this response (`via=ai`, not `cache`), and requested from a page of this site (`Sec-Fetch-Site: same-origin`, which the browser sets for the site's own search forms and which no link from elsewhere can fake). Only its answer uses the AI's restatement. Everything else uses the template: any address with filters (the canonical address a shared link carries, chip links, a reload after the address was replaced), a cache hit, and a `q`-only address opened from outside the site (pasted, followed from a chat) or from a browser that doesn't send the header. The restatement is never stored, not in the cache, the address or the logs.
    - **Why:** a shared link shows what the site decided (chips, pick, results), never words a model wrote for someone else, and nobody can put words on the page by editing or crafting an address. The asker still gets the voice on the answer to their own question.
    - **Cost:** the friend a link is sent to sees a different first half of the line than the asker did, and a repeat of a cached request shows the template. Both are accepted.
    - **Alternative: show the cached line on a shared address while the cache holds it** (what this design had). Rejected by the owner: it replays model text to people who didn't ask, and it means keeping paraphrases of what people typed for 30 days.
- **The pick (Quiet·Lean):** one row under the line: a 64 px square thumbnail of the photo (cropped by its focal point), the name, and one details line, "1 hr · $$ · travels 3 hr" (serves or travel only when the request filtered on them; for a meal, "meal, 4 dishes" first). It's the smallest pick that still shows a photo on phones; round 3's card (kind line, headnote, detail list) was cut.
- **What else fits** is the gallery's own grid with only the other results, in rank order, as normal cards, without category tiles. When nothing else fits: "nothing else fits that." with "see all" back to `/`. The category chip row stays above it and keeps linking to category pages.
- **No results:** the line says nothing fits, the pick's place holds the relaxation offer (Decision 6), and the grid is hidden.
- **Motion** (the prototype's): the heading folds and the box glides up over 300 ms; the line settles in, then the pick row rises 10 px (260 ms, ease-out); grid newcomers rise and survivors glide; exits are instant. Only transform and opacity; reduced motion keeps the fades.
- **Alternatives** (round 4's other variants): Quiet·Line (the pick as a link, its photo only on hover) is calmer but shows no photo on phones; Tile·Lean and Tile·None make the pick an ordinary gallery card, which reads anonymous at one or two results. The other round 3 looks (Note, Menu, Tile) were cut there.
- **Alternative for the line: template only, for everyone.** Free and predictable, but every line sounds the same. It's what every opened address, cache hit and fallback shows, and the `SEARCH_AI_ANSWER=off` setting makes it the only line.

### 15. Testing

- **No real API calls in CI.** `src/lib/ai.ts` exports a `createAiClient()` seam; unit tests inject a fake with a `messages.parse` that returns canned `parsed_output`, `stop_reason` and `usage`, or throws `Anthropic.APIConnectionTimeoutError`, `Anthropic.RateLimitError`, `Anthropic.InternalServerError`. A guard test fails if any test process has `ANTHROPIC_API_KEY` set without `SEARCH_AI=fake`.
- **Vitest:** `sanitizeFilters` (unknown slugs and tokens, bounds, reversed cost, caps); `answerLine` and the restatement checks (AI line kept, too long, two lines, a URL, markup, not a question, `understood: false`, edited filters, plain words, fallback, no results, `SEARCH_AI_ANSWER=off`), and the template on a decoded address, on a cache hit and on a `q`-only request not from the site (another `Sec-Fetch-Site` or none); no restatement in any stored cache row; the parser request shape (model, effort, `output_config.format`, `cache_control` on the system block, identical system text for two requests, no `thinking`, no `metadata`); every fallback outcome; normalization and cache keys; limits and caps against PGlite and memory; cost accounting from `usage`; keyword parser on the brief's requests; `matchEntry` across levels and meals; ranking order; relaxation choice; address round-trip; fingerprints (photo change keeps, step change changes); `runEstimates` (selection, retries, checks, compare-and-set, budget); `effectiveDetails` and meal propagation; the estimates section's GET, PUT confirm, conflicts and ignored edits.
- **Fake parser** (`SEARCH_AI=fake`): a table from normalized brief requests to filters; anything else falls back to keywords. Used by Playwright.
- **Playwright + axe** (production build, fixtures, no key): the idle home page unchanged from `add-recipe-site`; keyword fallback for "fat-ass steak under 45 min" (heading folded, chips, the template line, the pick row, what else fits, no note since AI is off); plain-word "ramen"; chips removed and edited (template line); the canonical address replaced and reopened; clearing back to `/`; a search from a dish page's header; no-results suggestion; no-JavaScript search and chip links; `noindex` on `/?q=` and `robots.txt`; with `SEARCH_AI=fake`, the four brief requests typed in the box with their canned restatements, and each one's canonical address reopened in a new browser context showing the template's line; estimates from `estimates.json` shown as "~" on rice's dish page, a card and the pick; axe on the idle and answer states at 1440×900 and 390×844.

## Risks / Trade-offs

- [Opus at low effort is slower than a search box should be] → 5 s timeout with keyword fallback, cache for repeats, a pending state; the model is an env var, and Haiku is the documented cheaper and faster option.
- [The AI maps a vibe word to the wrong category] → The chips show exactly what was understood and are one click to remove; the vocabulary in the prompt includes the owner's blurbs; the fake-parser set of requests doubles as a manual check list after prompt changes.
- [Distributed abuse from many addresses] → The site-wide daily request and spend caps bound the damage regardless of address count, and the Console workspace spend limit bounds it again. Worst case is a day of keyword-only search.
- [Cap overshoot from concurrent requests] → Bounded by the requests in flight at the moment the cap is crossed; cents.
- [Unknown details hide entries from filtered results] → Estimates fill most blanks; the no-results suggestion offers dropping the detail filter.
- [Estimates are wrong] → Always marked "~", never override the owner, listed in the admin to confirm, and re-made when the recipe changes. Calibration with the owner's own values keeps the scale consistent.
- [A recipe changes and its estimate disappears until the run finishes] → Seconds after a save; a failed run leaves the detail blank as the spec requires, and the next save retries.
- [The generated `estimates` section is unusual for the contract] → It uses only v1 behaviour (a section, a flag, a checkbox), refuses history and restore explicitly, and ignores anything but unticking. Documented in the section's description and the README.
- [Request text in Vercel logs and browser history] → Documented; GET is needed for shareable addresses and no-JavaScript search.
- [The AI's restatement goes off-voice, or a crafted request gets it to say something the owner wouldn't, and the link is shared] → It's at most 80 characters, one question, no links, handles or markup, plain text, and it never names a dish. The pick and results are always the site's. `SEARCH_AI_ANSWER=off` switches every line to the template at once; a shared or crafted address never shows an AI-written line, and none is stored.
- [The home page stops being fully static] → Only the Suspense boundary that reads the query is dynamic; its fallback is the idle gallery, so `/` with no query is served from the prerendered shell.
- [Combination explosion for entries with many scales] → Capped at 64 combinations, then default plus single-scale changes.
- [Opus 5.5 pricing or behaviour changes] → Prices live in one table checked against the pricing page in the README; the parser tests pin the request shape.

## Migration Plan

1. Ship the code with `SEARCH_AI=off` and `ESTIMATES_AI=off` in every environment: keyword search goes live, no AI calls, nothing estimated. Run the drizzle migration for the four new tables in each Neon branch.
2. Create a dedicated Anthropic Console workspace for this site with a monthly spend limit, and an API key in it. Set `ANTHROPIC_API_KEY` and `SEARCH_IP_SALT` in Production and Preview (Preview with lower caps).
3. Set `ESTIMATES_AI=on`, release, run `pnpm estimates:run` against production to backfill, and review the "Estimated details" list in the admin.
4. Set `SEARCH_AI=on`, release, and try the brief's requests in production; check `ai_usage` for spend and cache-read tokens.
5. **Rollback:** set `SEARCH_AI=off` and/or `ESTIMATES_AI=off` (instant; search keeps working on keywords, existing estimates keep showing). To hide estimates entirely, delete the rows in `detail_estimates` and redeploy. The new tables can be dropped with no effect on content.

## Open Questions

Still open:

- **Model for search and estimates.** Defaults are `claude-opus-5-5` at `low` effort as the owner chose. `claude-haiku-5-5` is roughly 40× cheaper per token and faster, and may be good enough for turning a sentence into filters. The owner decides; it's a change of `SEARCH_AI_MODEL` / `ESTIMATES_AI_MODEL` only, and the fake-parser request list can be run against both by hand before switching.
- **Default caps and limits** (300 requests and $2 a day for search, $1 for estimates, 6 a minute and 60 a day per visitor, 5 s timeout). Placeholders until real traffic and latency are seen.
- **What the cost tiers mean.** Estimates are calibrated from the owner's own values; the owner may prefer written definitions (for example, $ under about $5 a serving) in the prompt.
- **Unknown details and filters.** Entries with a blank detail fail that filter. An alternative is to include them last with "time unknown".
- **"Serves at least N"** uses the servings as written. The servings word on a dish page could make anything serve 8; the owner may want scaling counted for large-group requests.
- **Meal swaps in search.** Only the default plate is matched; a rice plate of Steak night isn't found by "steak with rice". Matching alternatives can come later in the index.
- **Editing a value in the estimates list** before confirming, rather than only confirming as is.
- **Per-level estimates** (Fat-ass steak takes longer). Base details only for now.
- **Where the "~" explanation lives** (footnote, tooltip, or both) is a UI detail for the build; the prototypes show a one-line legend whenever a "~" is visible.
- **A reply that says why.** The reply is a template ("go with the baked ziti."); the prototypes' hand-written replies said why ("you're not cooking, you're plating."). That needs the pick in the model call (a second call after ranking, or using the owner's headnote), which isn't in this change.
- **Category chips during an answer.** They keep linking to category pages, which leaves the search. They could narrow the answer instead (the prototype shows counts per chip); that's additive later.

Resolved in the prototype rounds:

- **Where search lives:** on the home page, as the hero above the Gallery, with no `/search` page (Decision 4).
- **What happens after a request:** the Answer behaviour, laid out as Quiet·Lean (Decision 14).
- **Who writes the answer line:** one extra field in the same structured-output call, length-capped and checked, with a template fallback (Decision 14).
- **Query and filters in the address:** on `/`, in the same scheme as dish pages (Decision 4).

Resolved by the owner:

- **AI lines on shared links:** never. Every search opened from an address shows the template's line; the AI's line is only shown to the person who typed the request, on that answer (Decision 14).
- **Keeping restatements:** not kept. The cache holds filters only, so it saves cost without replaying lines; a repeat request shows the template (Decisions 7 and 14).
