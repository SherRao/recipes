# Home / browse prototypes

Four directions for the site's front door, and with it the site's look. Each one shows the name, the one-line intro, the
five categories in the owner's own words, every entry per category (recipes and meals), the search box in place, and
entry cards with a photo slot, time, cost tier and scale hint.

## Open it

Open `index.html` in a browser (double-click works; no server, no build, no network). Flip variants with the pill at
the bottom, keys `1` to `4`, or `←`/`→`. The choice sticks in the URL (`?v=2`).

Things that work in every variant: category links, hover and focus states, `/` jumps to search, phone layouts, reduced
motion. Clicking an entry or pressing enter in search shows a small dark note at the top saying what would happen. Those
notes are part of the test page, not the design. Search itself is designed in another prototype.

The photos are placeholders drawn in CSS (a plate seen from above on a table), and each one has real alt text. Fonts are
open-license woff2 files in `assets/`, with their licenses in `assets/licenses/`.

## Variants

| #   | Name     | Axis                                                      | Judge it on                                                                                                                                                                                            |
| --- | -------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Index    | Typography only, highest density, almost no images        | Can you find dinner in one scroll? Hover or tab through a row to see the one image, a preview in the category's sticky column. Does it feel like yours without photos? (Schibsted Grotesk)             |
| 2   | Magazine | Editorial: big serif, a lead story, sections like a mag   | Each category's long line is set as a blue italic pull quote. Is that the best home for the funny names? The lead (Steak night) shows how a meal is pitched. (Playfair Display + Geist)                |
| 3   | Diner    | Loudest voice: a dark chalk menu board, handwritten notes | Does the profanity and casual voice land better handwritten? Meals are boxed like combos and "tonight's special" is the card peek. Is it still minimal, or too much of a bit? (Big Shoulders + Caveat) |
| 4   | Gallery  | Photo-first grid; categories filter in place, not scroll  | Picking a chip filters the grid, and the category's line becomes the heading (`#crowd` links straight to it). This one only works if your real photos are good. (Bricolage Grotesque)                  |

Across all four, meals are marked "meal", cost is `$`/`$$`/`$$$`, and `~20 min` marks a time the site estimated rather
than one you wrote.

## Recommendation

**Index**, borrowing Magazine's treatment of the category lines for category pages.

The site's personality is in your words, not in photos. The five category lines and the headnotes are what make it
yours, and Index puts them first with nothing in the way. It's also the only direction that still looks finished on day
one with no photos, or with phone photos that don't match. It's the fastest to scan when you actually want to cook
something, and it carries the least design debt as the list grows. Magazine is the better showpiece, but it needs a
good photo for every feature to hold up. Diner is the most fun, but it's a costume you'd get tired of. Gallery is
right only if photography becomes part of the project.

## Not decided here

- Only Diner is dark. If the site should follow the system's dark mode, the chosen direction needs a dark palette.
- Category pages, and how a recipe that's in more than one category looks there (it's simply listed in each one here).
- On touch screens, Index has no preview image (hover only). That's fine for a text index, but it means no photo on
  phones until you open a recipe.
- The site name is "recipes", taken from the repo README. A real name would change the masthead in every variant.
