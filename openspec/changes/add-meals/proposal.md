# Proposal

## Why

The owner doesn't cook steak on its own. They cook steak night: steak, a starch, a veg and a sauce, with the veg done in the steak pan and the sauce that goes with whatever starch is on the plate. `add-recipe-site` gives every dish its own self-contained recipe, but there's no way to say how dishes go together, what changes when they're cooked together, or what to buy for the whole plate. Meals are the "packaged deals" that make the site useful on a weeknight and impressive on a weekend, and they reuse recipes instead of copying them.

## What Changes

- **Depends on `add-recipe-site`.** This change builds on its content store, sections, cross-section checks, ingredient ids, scales, photos and focal points, editing layouts, the gallery and the dish page, and must be applied after it. It has been applied, and `redesign-home-page` has since moved the gallery from the home page to `/recipes`. It doesn't change the contract: it relies on `add-recipe-site`'s one contract rollout (the `multiselect` and `point` kinds and save warnings) and adds nothing to it.
- Add a fifth content section, `meals`. A meal has a name, a slug, a story, its own photo of the plate as the owner made it (required, with alt text and an optional focal point), categories (a main one, extras, or none, exactly like a recipe), an optional game plan (steps in order, each optionally tagged with slot options so it shows only when one of them is picked, like "start the rice, 25 min before the steak" tagged with the rice), optional owner values for serves, time and cost, and an ordered list of slots.
- A slot (like "Starch") has options, each a reference to a full recipe, and exactly one default. A slot with one option is fixed. A slot can have a spot: where its dish sits on the meal's photo, placed by clicking the photo in the admin (the `point` kind), and a "small inset" checkbox for a sauce or anything else small on the plate. Saving two spots so close that the page would move an inset aside gets a warning in the admin, never a refusal. A meal's worked-out total and hands-on times are its dishes' added up; the owner can set both times, or neither.
- Recipes gain an optional short name ("rice" for plain steamed rice), used where a dish is named inside a meal's sentences.
- Each option can carry adjustments for this meal: an "In Steak night" note (like cooking the veg in the steak pan with the drippings), ingredients of its recipe to skip, and extra ingredients to add, which are things bought for the meal (like dijon and worcestershire). Steps are never rewritten.
- Each option can name options in other slots that it pairs best with, or that don't really work with it. Both are written once and hold both ways, so any slot's pick re-ranks the other slots' menus. Both are suggestions; nothing is ever blocked.
- Saves are checked across sections: a meal can only point at recipes, ingredients and categories that exist, and removing or renaming a recipe slug, removing or re-id-ing an ingredient a meal skips, or removing a category a meal uses, is refused with a message naming the meals.
- Meals get the **dish page** from `add-recipe-site` at `/meals/<slug>`, not a page of their own. The title sentence names only the dishes that differ from the default plate ("Steak night with rice and soy-butter sauce, fat-ass, for 4."), and a quiet "On the plate: …" line lists them all. Every dish word opens its slot's menu: paired options first ("goes with rice"), clashing ones softly labelled ("doesn't really work with mash"), nothing blocked. A nudge is one plain sentence. One level word per scale used on the plate sets every dish that uses it, and one servings word scales them all. The title condenses into the same bar when it scrolls away.
- **The plate is the meal's own photo, with hotspots.** Each slot with a spot gets a tappable spot on the photo that opens its menu. When a slot is swapped away from its default, the picked recipe's photo appears as a round inset on that spot, cropped around its focal point; default picks leave the photo untouched. Insets that would overlap are nudged apart, the same way every time, with a thin line back to their spot. Changing levels doesn't change any photo.
- Below: the story, the details, each dish's recipe stacked with the meal's adjustments shown, a combined shopping list and the game plan's steps for the current picks. The whole choice is in a shareable address. Without JavaScript it shows the default plate.
- The UI reference is `prototypes/dish-plate/`, variant **Hotspots**, the owner's pick in the fourth prototype round. Swapping and building as separate modes, and a drawn plate, are dropped.
- Recipes' dish pages say which meals they're part of ("Part of: Steak night") and link to them.
- The gallery at `/recipes` and the category pages lists meals alongside recipes in their categories, marked as meals, with the meal's own photo, and the home page's "browse by vibe" sheet counts them. The home page's "top picks" and the results shown while typing stay recipes only.
- The admin edits meals through the same signed API, with choices (recipes, their ingredients, categories) listed from current content.
- Out of scope: search over meals (`add-prompt-search`), estimated details for meals, a merged cooking timeline, optional ("no sauce") slots, unit conversion in the shopping list.

## Capabilities

### New Capabilities

- `meal-content`: what a meal is made of (its photo, slots with their spots, options, adjustments, two-way pairings, the game plan with its tagged steps, details), the warning for spots set too close, recipes' short names, the rules that keep it valid and consistent with recipes and categories, and how its details are worked out.

### Modified Capabilities

None in `openspec/specs/` yet: `add-recipe-site` isn't archived, so its capabilities don't exist there. This change adds requirements to three of them as ADDED deltas, which merge cleanly whichever change is archived first:

- `browsing`: meals are listed in the gallery's categories (`/recipes` and category pages) alongside recipes, marked as meals, and counted by "browse by vibe".
- `dish-page`: a meal's dish page (the title naming changed dishes, the plate line, slot menus with pairings, the nudge, hotspots and insets nudged apart, shared level words, stacked dishes, the shopping list, the game plan, the shareable plate), and recipes' dish pages linking to the meals they're part of.
- `content-api`: the manifest offers the meals section, and the meals editor lists recipes and their ingredients from current content.

## Impact

- **Code:** `src/content/` (meal schema and types, `checkContent` extended with meals, meal logic: plate resolution, adjustments, pairings, game-plan steps, inset placement, the spot warning, shopping list and details, fixtures for Steak night and its dishes, the meals editing layout), the repository's section list and seed script, the manifest, and new page `src/app/meals/[slug]/page.tsx` rendering the shared dish components from `src/components/dish/` with a plate (the plate line, slot menus, the hotspot photo with insets, stacked dishes, shopping list, game plan). Changes to `src/app/recipes/[slug]/page.tsx` ("Part of"), `/recipes`, the category pages, `src/content/select.ts`, the gallery and card components and `src/home/vibes.ts`.
- **Prototype (reference only):** `prototypes/dish-plate/`, variant Hotspots, with Steak night's photo and spots.
- **Content API:** the manifest lists five sections; `GET` and `PUT /sections/meals` start answering. The recipes layout gains the short name field. No contract change of its own; `CONTRACT_VERSION` stays 1: the photo, focal point and spot fields are `upload`, `point` and `group` fields, the game plan a `list` with a `multiselect`, and a meals save can return the spot warning through save warnings, all of which the admin renders after `add-recipe-site`'s rollout.
- **Data:** a new `meals` row in `content_sections` in production, created empty during rollout. No migration of existing sections.
- **Dependencies, config, other repos:** none. The admin needs no change: it renders the meals editor from the manifest.
- **Tests:** Vitest units for the meal schema (photo, spots, game-plan tags, short names), cross-section checks in both directions, the spot warning, plate resolution, the meal's title sentence, pairing order in both directions, game-plan steps, inset placement, adjustments, the shopping list and derived details. Playwright with axe for a meal's dish page (menus, hotspots, insets nudged apart on desktop and phone, the bar), "Part of" links and meals on `/recipes`, and an e2e test that saves a meal through the signed API.
