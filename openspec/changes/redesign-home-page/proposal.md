# Proposal

## Why

The home page is a gallery with a search box on top. The owner wants a first screen that asks "what are we eating?", shows a few dishes in motion, and then says what the site is for. That design was settled in prototypes and approved on 2026-12-25 (`prototypes/home-nine/`, branch `proto/home-redesign-3`).

## What Changes

- **BREAKING** The idle home page stops being the grouped photo gallery. It becomes: the headline, one line, the search box, "browse by vibe", and today's picks floating in a slow loop around them (below them on phones), captioned "top picks".
- A second full screen below says why the site exists, offers example asks and a "back to top". Scrolling snaps between the two screens.
- A "scroll for the story" hint, and example asks that cycle once through the box's placeholder.
- "browse by vibe" opens a sheet with one photo tile per category plus "all recipes". A category tile goes to its existing `/categories/<slug>` page. "all recipes" goes to a new `/recipes` page, which holds the grouped gallery the home page had. Links that promise everything ("see all recipes", the not-found page) point there.
- **BREAKING** The category chip row leaves the home page, answers included. Category pages keep theirs, with "all recipes" pointing at `/recipes`.
- While typing, matching recipes appear as you type, without a request to the server.
- The answer keeps its line as it is. Under it, a short sentence names the filters in use as dotted words that can be tapped to drop them, replacing the filter chips. The pick is shown large beside what else fits.
- The headline, the line under it, the story and the example asks become site content, editable from the admin panel.

**Not included:** search without JavaScript. It doesn't work today (`add-prompt-search` 10.4 is open) and this change doesn't add it. Browsing through `/recipes` and the category pages works without it.

**Also not included:** the AI reading of requests. That's `add-prompt-search` groups 8 and 9, not built yet. Until then search reads keywords, as production does today.

## Capabilities

### New Capabilities

- `home-page`: the idle home page's two screens, today's picks in motion, browsing by vibe, results while typing, and how the answer is presented.

### Modified Capabilities

None in `openspec/specs/`, which is still empty. Requirements in two unarchived changes are replaced by this one, and are edited in task 1.1: `browsing` (in `add-recipe-site`: home gallery, home chips), `browsing` (in `add-meals`: meals listed on the home page) and `search` (in `add-prompt-search`: hero above the gallery, filter chips, small pick row, gallery narrowed). `add-prompt-search`'s open tasks 10.2 to 10.6 and design Decisions 11 and 14 describe the old page and are edited with them.

## Impact

- **Code:** `src/app/page.tsx`, a new `src/app/recipes/page.tsx`, new `src/components/home/`, `src/components/search/`, a route that serves the search data, `src/app/not-found.tsx`, `src/styles/`, the site schema, seed and editor layout.
- **Content:** four new optional `site` fields with seeded defaults, so stored content stays valid.
- **Dependencies:** `lenis`; the Caveat font (OFL), self-hosted like Bricolage.
- **Tests:** `tests/e2e/browsing.spec.ts`, `search.spec.ts`, `api/browsing-api.spec.ts` and `api/content-api.spec.ts` change with the page.
- **Left behind:** the prototype's 30 dummy recipes and their stand-in photos.
