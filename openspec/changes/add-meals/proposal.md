# Proposal

## Why

The owner doesn't cook steak on its own. They cook steak night: steak, a starch, a veg and a sauce, with the veg done in the steak pan and the sauce that goes with whatever starch is on the plate. `add-recipe-site` gives every dish its own self-contained recipe, but there's no way to say how dishes go together, what changes when they're cooked together, or what to buy for the whole plate. Meals are the "packaged deals" that make the site useful on a weeknight and impressive on a weekend, and they reuse recipes instead of copying them.

## What Changes

- **Depends on `add-recipe-site`.** This change builds on its content store, sections, cross-section checks, ingredient ids, scales, editing layouts and pages, and must be applied after it. It doesn't change the contract: the `multiselect` kind from `add-recipe-site` is the only addition it relies on.
- Add a fifth content section, `meals`. A meal has a name, a slug, a story, one photo, categories (a main one, extras, or none, exactly like a recipe), an optional game plan, optional owner values for serves, time and cost, and an ordered list of slots.
- A slot (like "Starch") has options, each a reference to a full recipe, and exactly one default. A slot with one option is fixed.
- Each option can carry adjustments for this meal: an "In Steak night" note, ingredients of its recipe to skip, and extra ingredients to add. Steps are never rewritten.
- Each option can name options in other slots that it pairs best with, or that don't really work with it. Both are suggestions; nothing is ever blocked.
- Saves are checked across sections: a meal can only point at recipes, ingredients and categories that exist, and removing or renaming a recipe slug, removing or re-id-ing an ingredient a meal skips, or removing a category a meal uses, is refused with a message naming the meals.
- Add the meal page at `/meals/<slug>`: the plate (the default picks, changeable per slot, or built slot by slot), pairing suggestions and soft warnings, one toggle per scale used on the plate that sets every dish using it, a servings scaler, each dish's recipe stacked with the meal's adjustments shown, a combined shopping list, the game plan, details worked out from the dishes, and the whole choice in a shareable address. Without JavaScript it shows the default plate.
- How swap and build are laid out is decided by a prototype in `prototypes/meal/` before the page is built; the specs describe behavior only.
- Recipe pages say which meals they're part of ("Part of: Steak night") and link to them.
- Browsing lists meals alongside recipes in their categories, marked as meals.
- The admin edits meals through the same signed API, with choices (recipes, their ingredients, categories) listed from current content.
- Out of scope: search over meals (`add-prompt-search`), estimated details for meals, a merged cooking timeline, optional ("no sauce") slots, unit conversion in the shopping list.

## Capabilities

### New Capabilities

- `meal-content`: what a meal is made of (slots, options, adjustments, pairings, game plan, details), the rules that keep it valid and consistent with recipes and categories, and how its details are worked out.
- `meal-page`: a single meal's page, with picking dishes, pairing suggestions, shared scale toggles, adjustments, the combined shopping list, the game plan and the shareable address.

### Modified Capabilities

None in `openspec/specs/` yet: `add-recipe-site` isn't archived, so its capabilities don't exist there. This change adds requirements to three of them as ADDED deltas, which merge cleanly whichever change is archived first:

- `browsing`: meals are listed in categories alongside recipes and marked as meals.
- `recipe-page`: a recipe's page links to the meals it's part of.
- `content-api`: the manifest offers the meals section, and the meals editor lists recipes and their ingredients from current content.

## Impact

- **Code:** `src/content/` (meal schema and types, `checkContent` extended with meals, meal logic: plate resolution, adjustments, pairings, shopping list and details, fixtures for Steak night and its dishes, the meals editing layout), the repository's section list and seed script, the manifest, and new page `src/app/meals/[slug]/page.tsx` with a client meal view. Changes to `src/app/page.tsx`, `src/app/categories/[slug]/page.tsx` and `src/app/recipes/[slug]/page.tsx`, and the card component.
- **Prototype:** `prototypes/meal/` gets the swap and build prototypes that decide the meal page's layout.
- **Content API:** the manifest lists five sections; `GET` and `PUT /sections/meals` start answering. No contract change; `CONTRACT_VERSION` stays 1.
- **Data:** a new `meals` row in `content_sections` in production, created empty during rollout. No migration of existing sections.
- **Dependencies, config, other repos:** none. The admin needs no change: it renders the meals editor from the manifest.
- **Tests:** Vitest units for the meal schema, cross-section checks in both directions, plate resolution, pairing order, adjustments, the shopping list and derived details. Playwright with axe for the meal page, "Part of" links and meals in browsing, and an e2e test that saves a meal through the signed API.
