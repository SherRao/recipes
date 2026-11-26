# Dish page prototypes (round 2)

One page type for recipes and meals. A recipe is a plate with one dish; a meal is a plate with slots. The sentence is
the control surface for both:

- Recipe: "Make it **fat-ass** and **unhinged**, for **4**."
- Meal: "Steak night with **rice**, **seared veg** and **soy-butter sauce**, **fat-ass**, for **4**."

Tapping a word opens its menu. Tapping something on the plate opens the same menu. Below that come the story, the
details, and either ingredients and method (recipe) or the game plan, the stacked dishes with Steak night's changes, and
a combined shopping list (meal).

Throwaway prototype. Nothing here is imported by the app.

## Opening it

Open `prototypes/dish/index.html` in a browser (double-click works; no server, no build, no network).

- Switch variants with the dark pill at the bottom, keys `1` to `4`, or `←` / `→`. `R` replays the entrance.
- Switch the demo dish with the **Demo** chips in the header: **Steak night** (meal, 4 slots, Richness, plus Heat once
  gochujang glaze is on the plate), **Mapo tofu** (recipe, Richness and Heat) and **Restaurant mash** (recipe, one
  scale).
- Everything is in the URL and survives a variant flip, so you can compare the same state in all four:
  `?v=2&d=steak-night&starch=rice&sauce=soy&richness=fatass&serves=4`. Defaults are left out.
- Inside a meal, a dish's name links to its recipe page and keeps the level (Steak night at Fat-ass → Restaurant mash at
  Fat-ass). "Part of Steak night" on the mash goes back. Other links show a small note saying where they'd go.
- Light and dark follow the OS. Reduced motion is honoured.

The plate is drawn in CSS, built on the home page Gallery's food placeholders, and it redraws for the current picks and
levels (the ribeye and herbs show up at Fat-ass, the sauce darkens at Unhinged). The look (Bricolage Grotesque, white,
ink chips, 14px tiles) is Gallery's, so the site stays coherent. Font licence: `assets/licenses/`.

## What's the same in all four

- The sentence, its menus (WAI-ARIA menu button: arrows, Home/End, type-ahead, Escape returns focus), the plate, the
  content and all the data. Only how plate, sentence and content share the page changes.
- Slot menus list paired options first with "goes with rice", then the rest, then soft clashes in italics ("doesn't
  really work with mash"). Nothing is ever blocked.
- When a pick misses a pairing, one nudge appears under the sentence: "Going with rice? Try these for the sauce instead"
  with one-tap picks and the soft warning. The flagged word and the plate component get a red dot. The nudge goes on
  the slot you didn't just change. It is announced in a polite live region, as is every change.
- Level menus show the owner's note for each level. For a meal the menu says which dishes it sets ("Richness, sets the
  steak and mash at once"), and the meal can carry its own level note (falls back to the first dish's note).
- Servings scale each dish by its own serves (mash serves 4, so Steak night for 2 shows 450 g potatoes), including added
  lines. The shopping list merges items, adds same units and lists different units side by side.
- `~45 min` marks a time the site estimated. Blank details are left out.
- Motion: menus scale from their word (170ms, ease-out), the plate component that changed fades and scales in (240ms),
  content does a short opacity settle, changed shopping rows flash. Transform and opacity only. Variant swaps are
  instant.
- axe: no violations for every variant at 1440×900 and 390×844, light and dark, on Steak night (default and rice with
  the nudge) and Mapo tofu (Fat-ass, Unhinged). No console errors.

## Variants

| #   | Name            | Axis: how plate, sentence and content share the page                                       | Judge it on                                                                                                                                                                                                            |
| --- | --------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Hero plate      | The plate and the sentence are the hero, side by side; content scrolls below               | Is the plate the thing you look at first, and does tapping it feel obvious? Once you scroll into the recipes, the controls are gone (each dish has a Swap link that jumps back up).                                    |
| 2   | Sticky sentence | The sentence is a bar pinned to the top while you scroll; the plate shrinks to a thumbnail | Does a control bar you can always reach beat seeing the plate? Tap the thumbnail for a bigger plate you can tap. The title and story lead, so it reads most like a blog post. On a phone the bar sits under the title. |
| 3   | Split           | Plate and sentence stay fixed on the left, the recipe scrolls on the right                 | On desktop, does a fixed control panel next to a long meal feel like a cooking dashboard (good or bad)? On a phone it stacks, and then it is basically Hero plate.                                                     |
| 4   | Headline        | The sentence is the page title; the plate is a figure beside it                            | "Mapo tofu, fat-ass and unhinged, for 4." as the H1. Is that the most "you" thing here, or too loud for a meal with four slots (it runs to four lines)?                                                                |

## Recommendation

**Sticky sentence**, with Hero plate's big plate as the photo slot for recipes that have no real photo yet.

The page is used while cooking: on a phone, scrolling through steps and a shopping list, flipping a level or a starch
once or twice. Sticky sentence is the only direction where the controls and the nudge are always on screen, on any
length of page, with zero extra space on a phone (one bar, three lines). It also degrades best: a recipe with no scales
is "Make it for 4." in a thin bar, and a meal with six slots just wraps one more line. Its cost is that the plate is a
thumbnail, so the "tap the steak" delight is one tap further away, and the hero is text-led until real photos exist.

Hero plate is the best first impression and the clearest demo of "a recipe is a plate with one dish", but the controls
scroll away exactly when you need them. Split is great on a wide screen and pointless on a phone, which is where this
gets used. Headline is the most fun and the most in the owner's voice; it's a strong choice for single recipes and
gets clumsy for meals.

## Data-model implications of one page type

None of these merge the data. Recipes and meals stay separate; the page derives one "plate" view from either.

1. **One plate model for both.** The page normalises a recipe to a plate with a single fixed slot (`dish`), and a meal to
   its slots. Specs for `recipe-page` and `meal-page` can share requirements (sentence, scale menus, servings,
   details, URL state) instead of duplicating them. Routes can stay `/recipes/<slug>` and `/meals/<slug>`.
2. **Pairings as undirected pairs, stored on the meal.** `pairs: [["starch:rice", "sauce:soy"], ...]` and
   `clashes: [["starch:rice", "sauce:dijon", note], ...]`. This gives the spec's "pairings work in both directions"
   for free and avoids authoring each pairing twice. The nudge is placed on the slot the reader didn't just change.
3. **Meal-level level notes (optional).** A meal may write its own note per scale level ("Sirloin, a teaspoon of oil, a
   lighter mash") because the dishes' own notes don't describe the plate. Falls back to the first dish's note.
4. **Short names.** Each recipe needs a short, lowercase name for the sentence and the plate label ("rice",
   "soy-butter sauce"). It could be derived, but "Dijon-worcestershire pan sauce" → "dijon sauce" isn't derivable.
   Probably an optional `shortName` with the full name as fallback.
5. **Plate layout per meal (only if a plate illustration ships).** Each slot needs a position on the plate, and each
   recipe needs plate art or a photo cut-out. For recipes, each scale needs a hotspot ("the pork", "the chili"). That is
   real authoring cost in Admin. With real photos the plate can't redraw for a swap; the realistic version is the
   meal's photo plus labelled hotspots, or the plate only in the thumbnail. Worth deciding before speccing.
6. **Meal time.** The page uses the owner's meal time when set; otherwise the longest dish time, marked as an estimate
   if any dish's time is one. Cost is the highest dish cost at the chosen levels.
7. **Adjustment notes can name a game-plan step** (`plan: "starch"`), so "Start this 25 min before the steak" sits
   under "Start your starch". Carried over from round 1; still needs confirming in `add-meals`.

## Not covered

- The plate drawing is a CSS placeholder. Real photos change how the hero balances (see implication 5).
- Category chip, search and links to other recipes show a note instead of navigating.
- The demo chips in the header and the variant pill are prototype chrome, not design.
- No-JavaScript fallback (spec requirement) isn't shown; every variant renders the default plate as plain HTML, so the
  server-rendered version would be the same page with the words as plain text and alternatives as links.
