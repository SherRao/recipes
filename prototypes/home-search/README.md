# Home + search prototypes (round 2)

Your feedback from round 1 was: "I love the layout of gallery. Search should also live on this page and be the main focus, with the gallery underneath." Every variant here is the Gallery home, with the same font (Bricolage Grotesque), colours, chips, grid, cards, category tiles, CSS-drawn plates and the same 15 entries. Each one adds a big search box as the hero. The variants differ only in what happens to the gallery once you ask for something.

## Open it

Open `index.html` in a browser. Double-click works: there's no server, no build and no network. Flip variants with the dark pill at the bottom, the keys `1` to `4`, or `←`/`→` (when you're not typing). `R` replays. The choice sticks in the URL (`?v=2`).

- **Try the examples.** In every variant, the examples under the box can be tapped while nothing is searched. Try "potluck dish i can make in less than 6 hrs and will last a 2hr drive", "bougie recipes that i can make in 30 mins", "recipes with instant ramen that are cheap AND fancy", "super expensive steak dinner", "super expensive steak dinner quick" (nothing fits, so it offers to drop one filter) and "mash" (one plain word, so it does a keyword search with no AI).
- **AI down.** Add `?ai=down`, or tick "prototype: pretend smart search is down" in the footer. You get plain keyword matches and a note saying so.
- **Search behaviour (same as round 1).** There's a fake ~700 ms "AI" parse, using round 1's deterministic parser copied unchanged in behaviour. It returns filters as chips. Click a chip's label to change it, or click its × to remove it. With a chip focused, Backspace removes it and ←/→ move between chips. Edits re-filter instantly, with no new AI call. Esc cancels a search that's still thinking, `/` jumps to the box, and Enter searches (the box grows to fit long requests). A polite live region announces "searching" and the result counts.
- **Estimates.** Values the site guessed show as `~20 min`, `~$$` or `travels ~2 hr`, with "(estimate)" for screen readers and a one-line legend whenever one is visible.
- Clicking any recipe or meal shows a small dark note ("would open /recipes/baked-ziti"). The note is part of the test page, not the design.

## Variants

| #   | Name     | Axis: what happens to the gallery                                                                                                                                                                                                                 | Judge it on                                                                                                                                                                                                                                                                                                                                                |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Filter   | **Subtracts.** The gallery is the result set. Cards that don't fit drop out and the rest glide into place. The filters join the category row.                                                                                                     | The vibe filter _is_ a category chip. Ask for "bougie …" and the "bougie" chip lights up, with the other filters on a second line ("plus under 30 min ×"). Tap another vibe and it swaps the filter. The counts on the chips show matches. Does one row of filters feel simple, or busy? With 15 entries, results are often 1 or 2 cards in a 4-wide grid. |
| 2   | Takeover | **Replaces.** Asking clears the stage. The headline and gallery step aside for a focused list with bigger rows, the headnote and matched details in ink. "← everything" (or the browser's back button) returns.                                   | The most "search page" of the four, and the easiest to read results in. But for the length of a search, the gallery you liked is gone. Is that fine, since you asked for something specific?                                                                                                                                                               |
| 3   | Answer   | **Narrates.** It replies in your voice ("potluck that survives a 2hr drive? you want the baked ziti."), shows one pick as a big card, then the gallery filtered to what else fits.                                                                | Personality. The pick is the match whose matching details you actually confirmed, not ones the site guessed: ziti beats the shawarma because the shawarma's "travels 2 hr" is an estimate. Read the lines for the examples. Then edit a chip and see the generic template line ("something under 8 hr, that survives a 2 hr drive? go with the …").        |
| 4   | Shelf    | **Adds.** Each ask becomes its own row on top of the gallery, laid out like one of your categories: a dark tile with your request quoted where the category line would be, and its matches beside it. Nothing below moves. Up to 3 shelves stack. | Try two or three examples in a row and compare them side by side. "put it away" drops one. It's the most playful, and it treats searches as temporary categories. It's also the only one that shows duplicates (a match also appears in its normal category below).                                                                                        |

All four share the motion rules: entrances are ease-out and under 300 ms, only transform and opacity animate, and stagger is 30 ms. The filter editor scales from the chip it belongs to. Reduced motion keeps the fades and drops the movement. Phones get the same hero. After a search, the page scrolls to the results and the keyboard closes.

## Recommendation

**Answer**, using Filter's "the vibe filter is a category chip" for the gallery under the pick.

Searches on a site with 15 to 50 entries usually return one to three things. Filter makes that look sparse (two cards in a four-wide grid). Takeover makes it look like a utility. Answer makes the small result set the point: you, telling a friend what to make. That's the same reason round 1 put your words first. It keeps the gallery right underneath, as you asked, and the pick card is where Gallery's photo-forward look earns its keep. Shelf is the most fun, but it's a feature for people who run lots of searches, and the duplicates muddy the gallery.

## Not decided here

- **Who writes the answer line?** Here the lines for the six examples are hand-written, and edited filters fall back to a template built from the filters. In the real build, that's either one extra field in the same Claude structured-output call (prompted with your voice, which costs a few output tokens and can go off-voice) or the template only. A middle option: the template's question plus your own headnote as the "why".
- **Query and filters in the URL** (`?q=` plus filter params) so results can be shared and survive a reload without another AI call. That isn't done in the prototype.
- The site's copy is all lowercase on purpose, in your voice. The web interface guidelines prefer Title Case for headings and buttons, so this is a deliberate exception.
- Light theme only, and the CSS plates stand in for photos. "recipes" is still a placeholder name.
- One copy change from round 1: the baked ziti headnote now ends "...drive to any potluck." so plain keyword search (AI down) still finds it for the potluck example. The parser also has a few more ingredient words (rice, dumplings).

## Files

- `index.html`: everything, with inline CSS and JS. The picker is copied verbatim from the prototype skill's PICKER.md.
- `assets/bricolage-grotesque.woff2` (SIL OFL 1.1) and `assets/licenses/`. That folder also has the MIT licence for the four Tabler icon paths (search, arrow, close, back).
