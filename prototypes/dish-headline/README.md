# Dish page prototypes, round 3: a calm Headline

Round 2's owner feedback: "I like both **Headline** and **Sticky**, but I prefer Headline. The UI is super noisy and
busy though." This round keeps Headline's idea (the sentence is the page title and the control surface) and only asks
one question: where does the noise go?

Throwaway prototype. Nothing here is imported by the app. Round 2 (`prototypes/dish/`) is untouched.

## Opening it

Open `prototypes/dish-headline/index.html` in a browser (double-click works; no server, no build, no network).

- Switch variants with the dark pill, keys `1` to `4`, or `←` / `→`. `R` replays the entrance. On a phone the pill
  moves to the top whenever a variant puts its own control at the bottom (variants 2 and 4, and any open bottom sheet).
- Switch the demo dish with **Demo** in the header: **Steak night** (meal), **Mapo tofu** (Richness and Heat),
  **Restaurant mash** (one scale). The demo switch is prototype chrome.
- Everything is in the URL and survives a variant flip:
  `?v=2&d=steak-night&starch=rice&sauce=soy&richness=fatass&serves=4`. Defaults are left out.
- Light and dark follow the OS. Reduced motion is honoured. Font licence: `assets/licenses/`.

Data and logic are round 2's, copied unchanged: slots, pairings ("goes with rice", "doesn't really work with mash",
the nudge), level notes, servings scaling, meal adjustments (skipped struck, added marked, "In Steak night" note), the
combined shopping list, the game plan, `~` for estimates, "Part of Steak night" links.

## Critique of round 2 Headline

Above the fold on Steak night there were about a dozen things asking to be looked at. Each one, and what happened to it:

| #   | Element (round 2)                                                                               | What it did to the page                                           | This round                                                                                                                                                                                                                  |
| --- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Header: three outlined demo pills (one solid black) and a 380px filled search field             | The loudest shapes on the page were chrome                        | **Demoted.** Demo is plain text buttons; search is a smaller borderless field (hidden on a phone, as before)                                                                                                                |
| 2   | Kicker: bold "Meal, 4 dishes" plus an outlined category chip                                    | Two styles before the title even starts                           | **Cut** "Meal, 4 dishes" (the plate line says what's in it). **Merged** the category, time and cost into one muted line above the headline                                                                                  |
| 3   | Headline: five filled grey pills at 68px, each with a chevron, four lines                       | The main source of noise: five buttons shouting inside a sentence | **Cut** pills and chevrons. A changeable word is ink with a dotted underline; it only gets a fill on hover, press or open. Size down to 60px (34px on a phone)                                                              |
| 4   | Every dish named in the headline, even untouched ones                                           | Four lines for a default meal                                     | **Cut.** The headline names only dishes that differ from the owner's default plate, which is exactly the owner's own example: "Steak night with rice and soy-butter sauce, fat-ass, for 4." Levels and servings always stay |
| 5   | (none)                                                                                          |                                                                   | **Added** one quiet line under the headline, "On the plate: steak, rice, seared veg and soy-butter sauce." Every dish in it opens the same menu as the headline word                                                        |
| 6   | Nudge: a pink box with two white chip buttons and an italic warning, ~130px tall                | A second hero                                                     | **Merged** into one sentence: "Going with rice? Try **soy-butter sauce** or **gochujang glaze** for the sauce instead." with the soft warning as a muted second line. No box                                                |
| 7   | Red dots on the token and on the plate                                                          | Two alarms for one suggestion                                     | **Kept one** small dot on the word that has the suggestion (the plate keeps its dot only in Pocket, where the plate is tappable)                                                                                            |
| 8   | Level notes as a list under the headline ("Fat-ass: Lard. Yes, really.")                        | More text competing with the title                                | **Moved** to where they matter: under Ingredients for a recipe, under each dish for a meal. Still shown inside the level menu                                                                                               |
| 9   | Three stat blocks: Time, Cost, Serves with 20px values                                          | A dashboard under a sentence                                      | **Demoted.** Serves is cut (it's in the sentence). Time and cost sit in the muted line above the headline. The full block only exists inside Bare's fold and Pocket's sheet                                                 |
| 10  | Plate figure with a label pill on every component, plus "Tap anything on the plate to swap it." | Five more labels and a hint                                       | **Hidden** labels until hover, focus or open; hint cut. Each variant answers the plate question differently (none, thumbnail, photo, drawn)                                                                                 |
| 11  | Full-width hairline, then the story in two newspaper columns                                    | Reads as a layout, not a voice                                    | **Cut** the rule; the story is one 62ch column at 18.5px                                                                                                                                                                    |
| 12  | Game plan: grey number circles and pink note boxes                                              | Ten filled shapes                                                 | **Demoted** to muted numerals; swap notes are muted text with a thin rule                                                                                                                                                   |
| 13  | Recipes: each dish a grey tile with a white "In Steak night" box inside                         | A wall of tiles                                                   | **Cut** the tiles; dishes are separated by space and a hairline. "In Steak night:" is plain text. Swap is a quiet dotted link                                                                                               |
| 14  | Shopping list: sticky grey panel, a source line under every item                                | Fifteen extra lines of tiny grey text, always on screen           | **Cut** the panel and the source lines (the dishes already show where things go). Rows are 40px for thumbs. Where it lives is the variant axis                                                                              |
| 15  | Menus: popovers on a phone                                                                      | Tiny targets one-handed                                           | **Changed** on phones to a bottom sheet with 52px rows, in thumb reach                                                                                                                                                      |

## Variants

Same headline, plate line, nudge, menus and content in all four. They differ on one axis: **where the secondary stuff
(details, game plan, shopping list, the picture) goes**.

| #   | Name            | Axis: where the noise goes                                                                                                                                                                                                                                                                                | Judge it on                                                                                                                                                                          |
| --- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Bare            | **Folded in place.** Headline, story, recipes. One row ("1 hr 15 min, $$, 15 things to buy / Game plan and shopping list +") opens both. No picture                                                                                                                                                       | Does the page feel finished with no image at all? Is one row enough to find the list at the store? The game plan is some of your best writing; is it OK behind a tap?                |
| 2   | Headline → bar  | **Nowhere; the controls follow you.** Everything stays in the flow (plan, recipes, list in three columns). When the headline scrolls away it comes back as a slim bar: top on desktop, bottom on a phone (thumb reach), with a small drawn-plate thumbnail                                                | Scroll to the veg and swap rice from the bar. On a phone, is a sentence at the bottom of the screen right while cooking? This is Headline and Sticky as one page.                    |
| 3   | Photo, no plate | **Replaced by one calm photo.** The drawing is gone; one wide photo (stand-in: the default plate, static) sits under the headline. When your picks no longer match it, a caption says "The photo shows the usual: mash, dijon sauce and normal richness." Shopping list in a quiet side column on desktop | Do you miss the plate redrawing when you swap? Is the caption honest enough, or annoying? This is the version you can actually ship with phone photos.                               |
| 4   | Pocket          | **Into a sheet you pull up from anywhere.** A pinned "Plan and list" button (or "Ingredients" on a recipe) opens details, game plan and shopping list as a side sheet on desktop and a bottom sheet on a phone. The drawn plate stays, at its calmest: no labels until you point at it                    | Is the drawn plate worth keeping when it's this quiet? Mid-recipe, is "Ingredients" one tap away better than scrolling up? Does a pinned button feel like an app rather than a blog? |

Motion everywhere: menus scale from their word (170ms, strong ease-out); phone sheets slide up (280ms, drawer curve)
and leave faster (200ms); the bar slides in (220ms); Bare's fold settles (220ms); the pocket slides (300ms); swapped
plate food fades and scales in (240ms); changed shopping rows flash. Transform and opacity only; reduced motion keeps
fades only. Variant swaps are instant.

Keyboard and ARIA: every word, plate zone and Swap link is a WAI-ARIA menu button sharing one menu (arrows,
Home/End, type-ahead, Escape returns focus; if the word left the headline, focus falls back to its twin in the plate
line). Words keep their plain text as their name, so the H1 reads as a sentence to a screen reader. The bar is
`inert` while hidden. The pocket is a modal dialog with a focus trap. Changes are announced in a polite live region.

Verified with Playwright at 1440×900 and 390×844 (Steak night default, rice with the nudge, scrolled mid-page, Mapo
tofu fat-ass and unhinged), plus menus, the fold, the bar, the pocket and dark mode: axe reports no violations and the
console is clean. Worst-case headline (Steak night with smashed potatoes, broccolini and gochujang glaze, fat-ass and
unhinged) is 3 lines on desktop; the usual cases are 1 to 2.

## Recommendation

**Headline → bar, with Photo, no plate's photo.** Headline at the top, one photo under it, everything else in the
flow, and the sentence coming back as a bar when you scroll (at the bottom on a phone).

The page gets used on a phone, mid-cook, with one hand. Bare and Pocket get calm by hiding things, and the things they
hide (the game plan, the list) are exactly what you want at the stove. Headline → bar gets calm by subtraction instead:
no pills, no boxes, no tiles, no panel, and nothing is ever more than a scroll away. It is also literally the two
directions the owner liked, joined: Headline's title on arrival, Sticky's bar once you're cooking. Its cost is a
second copy of the controls on screen when the bar shows, and a long page for meals (that's the content, not chrome).

If the owner wants it even quieter, Bare's fold row is the next thing to borrow, for the shopping list only.

## The plate question: drawn art, photo or thumbnail

**Recommendation: drop the drawn plate. Ship one photo per recipe and per meal; the thumbnail is the same photo,
cropped.**

| Option                                            | What it needs in data and Admin                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Verdict                        |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| Drawn plate that redraws (rounds 1 and 2, Pocket) | Per meal: a position box per slot (four numbers each; contract v1 has `number` but no visual position picker, so it's four bare fields per slot). Per recipe: art for every level it uses (the steak alone has three looks) and a hotspot per scale. That art is hand-drawn CSS in this prototype; in reality it would be a cut-out photo per recipe per level, composited onto a plate, which phone photos won't survive. A new upload per level, plus layout fields, for every recipe, forever | Not sustainable for one person |
| Thumbnail of the drawn plate (bar)                | Everything above, just smaller                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Same cost, less payoff         |
| One photo (Photo, no plate)                       | One `upload` field and one alt-text `text` field per recipe and per meal, already in contract v1 and already the brief's default. The "photo shows the usual" caption is computed from data the page already has (default picks and levels). Zero new contract fields                                                                                                                                                                                                                            | **Ship this**                  |

The photo doesn't change when you swap rice in, and the caption is the honest fix. A cheap later upgrade: every slot
option is a full recipe with its own photo, so the plate line could show small photos of the picked dishes with no
extra authoring at all.

## Not decided here

- At default levels a meal reads "Steak night, normal, for 2." The word "normal" is a bit flat. Hiding default levels
  too ("Steak night, for 2.") would be calmer but makes the headline a weaker control surface; left as is.
- "Only non-default dishes in the headline" means the first option is the default. That's already round 2's model.
- Desktop menus close when the page scrolls, like a native select. Bare's fold state isn't in the URL.
- Photos are CSS stand-ins (the Gallery's plates). With real photos, check the wide crop on desktop (5:2) and the
  4:3 crop on a phone; the owner would need to shoot with room around the plate, or the site needs a focal point field.
- Category, search and non-demo recipe links show a note instead of navigating.
