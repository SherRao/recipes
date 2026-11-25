# Meal page prototype: Steak night

Four ways to let a reader swap or build the components of a meal. Throwaway prototype for the `add-meals` change. Nothing here is imported by the app.

## How to open

Open `prototypes/meal/index.html` straight in a browser (`open prototypes/meal/index.html` on macOS). No server, no build, no network.

- Flip variants with the pill at the bottom, the number keys `1` to `4`, or `←` / `→`. `R` replays the current variant.
- `?v=2` picks a variant. Picks are in the URL too, e.g. `?v=1&starch=rice&sauce=soy&richness=fat`. Switching variants starts from the default plate so they're compared from the same place.
- Links to other pages (recipe pages, categories) show a small "on the real site this opens /recipes/..." toast instead of navigating.

## What's shared by every variant

Everything except the chooser is the same in all four, so the comparison is only about the interaction:

- Hero (category, title, details), the photo slot (CSS placeholder with alt text), and the story in the owner's voice.
- **Richness** (Healthy / Normal / Fat-ass) is one control that sets the steak and the mash together. Its note says which components it's setting (just the steak once you swap to rice or smashed potatoes). Cost goes to `$$$` on Fat-ass.
- **Shopping list**: worked out from the current picks, richness level and meal adjustments. It merges the same item across recipes (garlic, butter, dijon...), groups by aisle, puts staples in a "probably already have" line, and leaves out the skipped olive oil and the free steak drippings. Changed rows flash the accent color. On desktop it sticks to the right; on mobile it comes straight after the chooser.
- **Game plan**: the owner's six written steps. A swap's timing note is slotted under the step it belongs to (rice: "start this 25 min before the steak").
- **Recipes**: all four components stacked and collapsed. Expanding one shows the "In Steak night" callout, skipped ingredients struck through and added ones marked, steps for the current level, and a "Full recipe" link.
- **Pairing nudge**: pairings come from the earlier slot and land in the later one (starch decides sauce). Recommended sauces move to the top with a "Goes with rice" label. If your sauce isn't one of them you get "Going with rice? Try these instead" with one-tap picks, plus the soft "doesn't really work" line for rice with dijon. Nothing is ever blocked. Screen readers hear the nudge through a polite live region.

## Variants

| #   | Name  | Axis                                                                                                   | What to judge                                                                                        | Its cost                                                                                                                |
| --- | ----- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 1   | Swap  | Progressive disclosure in place. The default plate is a list; open one slot at a time to swap it.      | Does a reader who's happy with the default get straight to the recipes? Is the nudge where you look? | Alternatives stay hidden until you tap Swap, so you can't browse every option at a glance.                              |
| 2   | Build | Guided sequence. Starch, sauce, veg, richness, then your plate, one decision per screen.               | Does the sauce step's re-ranked list make pairing feel obvious? Does it feel like a chore?           | Makes you click through five steps even if you'd take the default. Heaviest on keyboard and focus.                      |
| 3   | Plate | Spatial, direct manipulation. Tap the thing on a plate diagram; the panel beside it shows the options. | Is the plate easier to read than a list? Does the dot on the ramekin get noticed?                    | The diagram is fixed to one meal's shape. A meal with 6 slots, or no "plate", needs a new drawing. Uses the most space. |
| 4   | Menu  | Everything exposed at once, as a restaurant menu card (native radio groups, no hidden state).          | Does seeing every option at once beat tapping to reveal? Is the card too long on a phone?            | Longest page. On mobile the sauce nudge appears a screen below the starch you just picked.                              |

## Recommendation

**Swap.** Most people visiting a meal page will cook the default plate, so the default has to read as a finished plate with no decisions forced on them. Swap does that and keeps swapping one tap away. Its nudge sits in the sauce row right under the starch you just changed, so it's the one variant where the nudge is always in view on a phone without scrolling. It works for any number of slots and any meal shape, and it's the least code to maintain.

Worth stealing from the others: Build's sauce step shows the re-ranking best (Swap already re-ranks inside its open panel), and the Plate's flag on the sauce could become a small marker on Swap's collapsed sauce row. Build would be the right call if meals start having lots of slots that depend on each other.

## Notes and assumptions

- Data is shaped like the brief's meal model: slots with a default and alternatives (each a full recipe), per-option adjustments (note, skip by ingredient id, add with amounts), pairings and soft "avoid" lists, and level tags on ingredient and step lines.
- Two small model assumptions to confirm in `add-meals`: an adjustment note can name the game-plan step it attaches to (`plan`), and pairings only flow from earlier slots to later ones, which is what decides where the nudge shows.
- Chimichurri ("make this first") and smashed potatoes ("start these 1 hr before") have made-up timing notes to show swap-specific timing. Recipe amounts are plausible but invented.
- Shopping list amounts merge tsp/tbsp/cup into one figure, roughly to the nearest quarter cup ("about 1 cup" heavy cream). Butter stays in tbsp with a stick count.
- Fonts: EB Garamond and Geist, both SIL Open Font License, self-hosted latin subsets in `assets/` (the same pairing as the recipe-page prototype).
- Light and dark mode both follow the system setting. Motion is transform/opacity only, ease-out, under 300 ms, and turns off under `prefers-reduced-motion`.
- Checked with Playwright + axe at 1440×900 and 390×844 in light and dark mode: no axe violations and no console errors.
- Delete this folder once a variant is picked and built into the app.
