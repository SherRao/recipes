# Search prototype

Four ways to do the one-box, natural-language search from the brief. Each one is a complete flow you could ship: AI parse, filter chips, chip removal and editing, a no-results suggestion that loosens one filter, and a keyword fallback.

## How to open

Open `prototypes/search/index.html` in a browser. It works straight from `file://`, with no build step and no network. Fonts (EB Garamond and Geist, both OFL) are in `assets/`.

- Flip variants with the dark pill at the bottom, the keys `1` to `4`, or `←` / `→` when focus isn't in a field. `R` replays (re-mounts) the current variant. `?v=N` in the URL keeps your place.
- Tick **Pretend smart search is down** in the page footer, or add `?ai=down`, to see the fallback state.
- Try the owner's examples. Every variant shows them in the idle state: "bougie recipes that i can make in 30 mins", "recipes with instant ramen that are cheap AND fancy", "super expensive steak dinner", "super expensive steak dinner quick" (this one shows the no-results state), "potluck dish i can make in less than 6 hrs and will last a 2hr drive", and "mash" (a plain word, so it goes straight to keyword search with no AI call).

There is no real AI call. A small deterministic parser stands in for Claude's structured output. It returns the same `{type, value}[]` filter list the real endpoint would, after a 600 to 900 ms "thinking" delay. The site then filters its own data with plain code. Removing or editing a chip re-filters instantly, with no second AI call. Two results are marked as estimates: `~45 min` and `~$$`, shown in a dotted italic with "(estimate)" for screen readers and a one-line legend under the results.

## Variants

| #   | Variant  | Axis (interaction model)                                                                                              | What to judge                                                                                                                                                       |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Inline   | Hero search box with the parse shown as removable chips under it                                                      | Is "Read as [chip] [chip]" clear enough? Each chip has two hit targets: tap the label to edit (popover) or × to remove. Is that obvious on a phone?                 |
| 2   | Palette  | ⌘K / `/` command-palette overlay on top of the home page, live keyword matches as you type                            | Typing shows instant keyword matches. Enter asks the AI. Arrows walk the results, and Enter opens one. Does it feel fast? Does a modal suit a food blog?            |
| 3   | Sentence | The parse is written back as a sentence ("Recipes ready in _under 6 hr_, that feed _8 or more_…") with editable words | The most legible way to show what the AI understood, in the owner's voice. Tap a word to change or drop it. Does the grammar hold up as filters change?             |
| 4   | Form     | The AI fills a visible filter form. Fields it set are marked "from your request"                                      | The most honest and controllable option. It is also the most "e-commerce". The filters can be used without typing at all. On mobile they fold behind "Filters (n)". |

Keyboard across all four: Enter searches. Esc cancels a search that is thinking, closes popovers, and closes the palette. On a focused chip or token, Backspace/Delete removes it, ←/→ move between chips, and Enter opens the editor. In editors, ↑/↓ move through the options. Results open a preview dialog. The real page is the recipe-page prototype. A polite live region announces "Searching", the result counts, and the fallback.

## Recommendation

**Inline, borrowing the Sentence variant's read-back as the chip row's label.** The site is a small, minimalist blog that readers visit occasionally. They are not power users running 100 searches a day, so a dedicated search page with a big box fits better than a ⌘K palette. Palette is still worth adding later as a shortcut to the same page. Chips are the pattern people already know for removing and editing, and they work well with thumbs. Sentence is the most charming option and the best at showing what the AI understood, but its grammar gets clumsy past four filters, and the tokens are harder targets on a phone. Form is the safest choice, but it turns the feature into a filter sidebar and loses the "just ask" feel.

## Notes for the real build

- In production, keep the query and the current filters in the URL (`?q=` plus the filter params) so results can be shared and survive reloads. Keeping the parsed filters in the URL also means a reload doesn't spend another AI call.
- The live keyword matches in Palette are a cheap win in any variant, because they need no AI.
- Light theme only here. Dark mode tokens are not designed yet.
- No food photos. The prototype has no network access and there are no real assets yet. The result rows have room for a thumbnail.
