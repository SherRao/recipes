# Tasks

Each numbered group is one PR, using the repo's conventions, and leaves the site working.

## 1. Specs and content

- [x] 1.1 Edit the replaced requirements in `add-recipe-site` (`browsing`), `add-meals` (`browsing` and task 7.2: meals are listed on `/recipes`) and `add-prompt-search` (`search`, tasks 10.2 to 10.6, design Decisions 11 and 14). Keep "Search works without JavaScript" and task 10.4 open. Verify with `openspec validate --all`.
- [x] 1.2 Add `headline`, `lede`, `story` and `asks` to the site schema, seed, editor layout and contract tests. Verify with unit tests that content saved without them parses and shows the seeded words, and that each seeded ask returns a result with AI off.

## 2. All recipes

- [x] 2.1 Add `/recipes` with the grouped gallery, chips and metadata; give the chip row the address for "all" so category pages use `/recipes` while the home row keeps `/`; repoint "see all" and the not-found link. Verify with e2e (including scripts off) and axe.

## 3. The new home page, still

- [x] 3.1 Add today's picks (Decision 3). Verify with unit tests: same date same picks, next date differs, at most eight, no repeats, uncategorised excluded, fewer than eight works.
- [x] 3.2 Replace the home gallery and chips with the two screens: hero, dishes placed by CSS, "top picks" caption, story, example asks, "why this exists", "back to top" and the scroll hint. Add the home mode (Decision 4) and drop the category chips from the answer view. Verify with e2e at 1440, 861 and 320 wide, with and without scripts, that no dish covers text; with keyboard focus; and idle to ask to answer to clear.
- [x] 3.3 Add the vibe sheet. Verify with e2e: opens, closes three ways, a tile navigates, and with scripts off the control goes to `/recipes`.
- [x] 3.4 Update `browsing.spec.ts`, `search.spec.ts`, `api/browsing-api.spec.ts` and `api/content-api.spec.ts` for the new home page, and add an e2e that saves the story through the signed API and sees it on the next load.

## 4. Motion

- [x] 4.1 Add the moving loop with pause, drag, focus, swipe and reduced motion (Decision 5). Verify with e2e, including a vertical swipe starting on a dish and a return from a dish page.
- [x] 4.2 Add the cycling placeholder. Verify with e2e that it stops on focus and stays still with reduced motion.

## 5. Scrolling

- [x] 5.1 Add `lenis` and the snap behaviour (Decision 6). Verify with e2e: a small wheel scroll settles on the story and back, a long story at 320 by 568 is fully reachable, answers scroll freely, and reduced motion has no snapping.

## 6. Search presentation

- [x] 6.1 Add the filter sentence, the large pick and the other results, and remove the filter chips. Verify with `search.spec.ts`: each filter type's phrase, dropping one and the last one, focus, the announced count, and axe on answer and no-results states.
- [x] 6.2 Add results while typing (Decision 2) and the `/` and Escape keys. Verify with unit tests that complete words give a superset of the submitted results and part words match, and with e2e that typing sends no request carrying the text.

## 7. Finish

- [x] 7.1 Run the `web-design-guidelines` and `emil-design-eng` reviews on each state against the prototype and fix findings.
- [x] 7.2 Run axe and a sideways-scroll check on idle, open sheet, typing, answer and `/recipes` at 320 and 1440 wide, light and dark. Record the size of the search data (in design.md, Risks).
- [x] 7.3 Run `pnpm lint`, `pnpm format:check`, `pnpm test`, `pnpm build` and `pnpm test:e2e`, and confirm `/` and `/recipes` are still prerendered.
- [x] 7.4 On the preview deployment, check snapping, swiping, dragging and the sheet in Safari on a real iPhone and in Firefox.
    - Accepted by the owner on 2026-12-31.
