# Recipe page prototypes

Four versions of how a reader picks a recipe's scale levels (Richness, Heat) and how the ingredients and steps respond. All four use the same page (story, photo slot, details, categories, "Part of" link, servings scaler) and the same look, so the comparison is only about the interaction.

## Opening it

Open `index.html` in a browser (double-click works; no server, no build, no network). Fonts are in `assets/` (EB Garamond and Geist, SIL OFL 1.1, licences included).

- Switch variants with the dark pill at the top, or keys `1` to `4` and `←` / `→`. `R` re-mounts the current one.
- Switch demo recipe with **Demo: Pan-seared steak / Mapo tofu** in the header. The steak has one scale (Richness). The mapo tofu has two (Richness and Heat), which tests multiple toggles.
- The URL holds the variant, recipe, levels and servings (`?v=2&r=mapo&richness=fatass&heat=unhinged&serves=4`). Flipping variants keeps your choices, so you can compare the same state across all four.
- Light and dark follow the OS. Reduced motion is honoured.

## The variants

| #   | Name     | Axis                                                      | Judge it on                                                                                                                                                                                                                                                                                                                                                                            |
| --- | -------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Dock     | Where the control lives: always within reach              | Segmented controls in a sticky left rail on desktop, docked to the bottom of the screen on a phone (thumb reach while cooking). The list filters in place: lines that leave fade out, new lines fade up, and the rest slide into place. Does the motion help you see what changed, and does the dock earn its screen space on a phone?                                                 |
| 2   | Redline  | The response: show what changed compared with the default | Pick Fat-ass and the recipe shows the Normal version with tracked changes: new lines get `+` and a level tag, dropped lines are struck through (the line draws itself), and a summary gives counts plus time and cost changes. "Show changes" turns it into a clean list. Is it clear, or too busy to cook from?                                                                       |
| 3   | Lineup   | Comparing before choosing: every level side by side       | The lines that differ are laid out as columns (Healthy, Normal, Fat-ass) with rows aligned, time and cost in each header, and the lines every level shares listed once below. Click a column to cook it, and the method follows. With two scales you choose which one to compare. On a phone the columns become swipeable cards. Does it help you decide, and does it survive a phone? |
| 4   | Sentence | The control is part of the writing                        | "Make it _fat-ass_ and _unhinged_, for _4 people_." Each word opens a small menu with the owner's note for each level. The recipe below crossfades to the new version. Is it charming, or does it hide the controls? Does it still work with three scales?                                                                                                                             |

Shared across all four:

- The details row (time, $ tier, serves) and the per-level notes change with the level.
- The servings scaler multiplies quantities, rounds to ¼, and rounds up whole items like "2 bone-in ribeyes".
- The radio groups use roving focus with arrow keys. The menus follow the WAI-ARIA menu button pattern, and changes are announced in a polite live region.
- Motion uses transform and opacity only, ease-out, stays under 300ms, and is interruptible.
- axe reports no violations in light or dark mode, at 1440×900 and 390×844.

All of them run on the data model exactly as planned: lines tagged with levels, untagged meaning every level. Redline and Lineup work out their pairings from the order the lines are written in, so the editor doesn't need an extra "slot" or "replaces" field. The owner just has to keep alternative lines next to each other (sirloin, striploin, ribeye).

## Recommendation

**Dock**, with Redline's diff as an optional view inside it.

A recipe page is read while you cook: on a phone, often with messy hands, and with the level flipped once or twice. Dock keeps the controls in the same place on every recipe, puts them under your thumb on a phone, and still works with zero, one or three scales. Its response (filter in place, with lines visibly leaving and arriving) is the cleanest list to cook from.

Redline is the best at explaining the switch. "Fat-ass = +butter, garlic, thyme, rosemary, ribeye instead of striploin, +20 min, $$$" is the whole joke of the feature. But a struck-through list is worse to cook from, so it belongs behind a "What changed?" toggle in the Dock design, not as the default.

Lineup is great on desktop for deciding, but on a phone it turns into swipeable cards and stops being a comparison. Sentence has the most personality and fits the owner's voice, but it hides the controls in prose and gets clumsy with three or more scales. Its level notes in the menu are worth stealing for Dock, though.

## Not covered

- The photo is a CSS placeholder. Real photos will change how the hero balances.
- Category chips and "Part of" links point at `#` routes. Those pages don't exist here.
- Units are shown as written (no conversion), per the brief. Quantities inside step text are avoided because they wouldn't scale.
