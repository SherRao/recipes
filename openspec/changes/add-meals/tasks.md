# Tasks

Each numbered group is one PR, using the repo's conventions. Every group needs `add-recipe-site` applied first. Group 5 (the prototype) gates groups 6 and 7's UI work; groups 1–4 don't depend on it.

## 1. Meal schema and fixtures

- [ ] 1.1 Add the `meals` schema to `src/content/schema.ts` per design.md Decision 2, reusing the recipe's slug, story, photo, category and ingredient-line pieces: unique meal slugs, at least one slot, unique slot ids, at least one option and exactly one default per slot, a recipe once per meal, `recipe/ingredient` skip token format with no duplicates, added lines without `levels` and with unique ids, pairings and clashes only to options in other slots and never both, owner details (positive whole serves, hands-on not above total, cost 1–3, `""` read as blank), `gamePlan` as strings. Export `Meal` from `src/content/types.ts`. Verify with unit tests for every rejecting scenario in `specs/meal-content/spec.md`, each asserting the flagged path, and that `pnpm exec tsc --noEmit` passes.
- [ ] 1.2 Add the fixture recipes and Steak night per design.md Decision 10. Verify with a unit test that every fixture section parses, and that the existing per-recipe level-combination test passes for the new recipes.

## 2. Cross-section checks, store and getters

- [ ] 2.1 Extend `checkContent` in `src/content/consistency.ts` with the meals pass per design.md Decision 4: meal categories, option recipes and skipped ingredients exist (flagged at the meal's paths), and recipes or categories saves that remove or re-slug a used recipe, remove or re-id a skipped ingredient, or remove a used category are refused naming the meals. Verify with unit tests for each `meal-content` and `content-api` scenario about references, including rewording a skipped ingredient (accepted), removing an unskipped ingredient (accepted), and that every fixture passes.
- [ ] 2.2 Add `meals` to the repository's section list, the fixtures store, the cached getters (`content:meals`, a missing section read as `[]`) and the restore path. Verify with unit tests against PGlite and the fixtures store: a meals save records a revision, a meals save failing `checkContent` writes nothing, and a recipes restore that drops a recipe Steak night uses is refused.
- [ ] 2.3 Add `pnpm db:seed --init <section>` to `scripts/seed-content.mts`: create the named section from an empty value only if it's missing, never overwrite. Seeding everything also seeds fixture meals. Verify against PGlite that `--init meals` creates `[]` once and leaves an existing meals section and every other section untouched, and document both in the README's Content section.

## 3. Meal logic

- [ ] 3.1 Implement `resolvePlate` and the address codec (`with`, scale keys, `serves`) in `src/content/meals.ts` per design.md Decision 5. Verify with unit tests: defaults, valid picks, a pick that isn't an option, two picks in one slot, bad levels and servings falling back.
- [ ] 3.2 Implement `pairedWith`, slot option ordering with labels, nudges and clash warnings per design.md Decision 6. Verify with unit tests for the rice-and-sauce scenarios in both directions, the nudge for rice with the dijon sauce, and the mash-and-gochujang warning.
- [ ] 3.3 Implement the plate's toggle set (scales used by the plate, scales-section order) and per-scale level state that survives a toggle going away. Verify with unit tests: default Steak night shows Richness only, gochujang glaze adds Heat after it, and a Heat level chosen earlier comes back.
- [ ] 3.4 Implement `dishLines` (shown lines with skip marks, then added lines, scaled by the dish's ratio) and `shoppingList` per design.md Decision 7. Verify with unit tests: skipped line kept and marked but left out of the list, skipped line hidden at its level, adds scaled, butter merged to 7 tbsp, mixed units side by side, ranges summed, no-quantity items once, first-appearance order.
- [ ] 3.5 Implement `mealDetails` per design.md Decision 7. Verify with unit tests for each `meal-content` details scenario (Steak night by default, Fat-ass cost, rice with no time, one dish not travelling, owner time winning).
- [ ] 3.6 Verify with a unit test that every plate of every fixture meal, at every combination of its plate's levels, shows at least one ingredient and one step per dish.

## 4. Content API: meals section

- [ ] 4.1 Add the meals editing layout to `src/content/editor-layout.ts` per design.md Decision 9, and the meals section to the manifest after recipes. Verify with unit tests that the manifest has five sections at contract version 1, the recipe choices match fixture recipes, the skip choices include `seared-mixed-veg/olive-oil` labelled "Seared mixed veg: olive oil" with a blank first option, and a newly saved recipe's ingredients appear in the next layout.
- [ ] 4.2 Cover the meals section in the API tests: read, save (200, 409, 422 with the skip path flagged, 503), revisions, restore, and the `revalidateTag('content:meals', { expire: 0 })` call; and a signed recipes save that removes the veg's olive oil answered 422 naming Steak night. Verify that `pnpm test` passes.

## 5. Meal page prototype

- [x] 5.1 With the `prototype` skill, build Steak night prototypes in `prototypes/meal/` (done: four variants, Swap, Build, Plate and Menu, recommending Swap; see its README), each with pairing labels, the nudge, the clash warning, shared Richness and Heat appearing, adjustments, the shopping list and the game plan, on mobile and desktop. Verify that each prototype opens from `prototypes/meal/` and walks through the swap and build scenarios in `specs/meal-page/spec.md`.
- [ ] 5.2 Have the owner pick a direction and answer the prototype's data questions in design.md Open Questions (pairing direction, timing notes in the game plan, shopping list shape, added lines that aren't bought), and record the answers in Decisions 2, 5, 6 and 7 (dropping the build requirement from `specs/meal-page/spec.md` if the owner decides against it). Verify that `openspec validate add-meals --strict` passes after the update.

## 6. Meal page (after 5.2)

- [ ] 6.1 Build `src/app/meals/[slug]/page.tsx` (server): name, story, photo, main category link, game plan, the default plate's dishes with adjustments, the shopping list and details, alternatives as links to their recipes, `generateStaticParams` with the reserved `_` param, and not-found. Verify with Playwright tests for Steak night with JavaScript disabled, `/meals/does-not-exist`, and that `pnpm build` lists meal pages as prerendered.
- [ ] 6.2 Build the client meal view in the chosen layout: swap and build driving one picks state, pairing order and labels, nudge, clash warning, toggles, dishes via `dishLines` with `<del>`/`<ins>` and their announced labels, the "In Steak night" note, the servings scaler, the shopping list and details, and a polite live region. Verify with Playwright tests for each `meal-page` scenario on swapping, building, pairings, toggles, adjustments, servings, shopping list and details.
- [ ] 6.3 Sync picks, levels and servings with the address (`location.search` on hydration, `history.replaceState` on change). Verify with Playwright tests that opening `?with=steamed-rice,gochujang-glaze&richness=fat-ass&serves=4` shows that plate and that a mapo tofu pick is ignored.
- [ ] 6.4 Add meal page metadata (title, description from the story, Open Graph image). Verify with a metadata test on Steak night.
- [ ] 6.5 Run the `web-design-guidelines`, `design-taste-frontend` and `emil-design-eng` reviews on the meal page and fix findings. Verify with keyboard-only Playwright tests of slot choices, toggles and the scaler, and axe on the default plate and a rice plate at Fat-ass.

## 7. "Part of" links and browsing

- [ ] 7.1 Add the "Part of" list to `src/app/recipes/[slug]/page.tsx` per design.md Decision 8, reading the `meals` getter. Verify with Playwright tests: steak links to `/meals/steak-night`, steamed rice links with `?with=steamed-rice` and opens with rice picked, mapo tofu shows none, seared mixed veg's own page doesn't show the Steak night note; and a fixtures-mode e2e that saves a new meal through the signed API and sees it under "Part of" on the next load.
- [ ] 7.2 List meals on the home and category pages (before recipes, meals-section order, categories with only meals shown, uncategorized meals hidden) and give the card a meal `kind` with the marker, default dish names and the default plate's time and cost from `mealDetails`. Verify with Playwright tests for each `browsing` scenario in this change and axe on `/` and the bougie category page.
- [ ] 7.3 Add a fixtures-mode e2e that signs a `PUT` of Steak night's story and checks that the next load of `/meals/steak-night` shows it. Verify that `pnpm test:e2e` passes with no database configured.

## 8. Integration check

- [ ] 8.1 Run the whole suite on a clean checkout with no database: `pnpm lint`, `pnpm format:check`, `pnpm test`, `pnpm build` and `pnpm test:e2e`. Verify that all pass and the build output shows the meal pages as prerendered.

## 9. Production

- [ ] 9.1 Release to `live`, then run `pnpm db:seed --init meals` against production. Verify that a signed `GET /api/admin/v1/sections/meals` answers 200 with `[]`, and the admin lists five sections.
- [ ] 9.2 Verify end to end in production from the admin: create Steak night and see it in the bougie category, on its page and as "Part of" on steak; skip the veg's olive oil and see it struck through; try to remove that olive oil line from the recipe and see it refused naming Steak night; restore the previous meals revision.

## Workflow follow-up

- Archive `add-recipe-site` before this change, so these ADDED requirements land in existing `browsing`, `recipe-page` and `content-api` specs.
- `add-prompt-search` reads meal details through `mealDetails` on the default plate, at each level combination it tries (design.md Decision 7).
