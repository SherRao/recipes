# Home + answer prototypes (round 3)

Your feedback on round 2: "For search I like **Answer** for the functionality purely. UI is mid." So the behaviour is
locked and this round is only about how the answer looks. Every variant is round 2's Answer: the search box is the hero
above the Gallery grid. You ask in plain words, it pretends to think for about 700 ms, then you get one line in your
voice, one pick, and the gallery filtered to what else fits, with chips you can change or remove. The parser, the
example asks, the 15 entries, the canned lines and every edge state are copied from round 2. The four variants differ
only in how the answer moment is set.

## Open it

Open `index.html` in a browser. Double-click works: there's no server, no build and no network. Flip variants with the
dark pill at the bottom, the keys `1` to `4`, or `←`/`→` (when you're not typing). `R` replays. The choice sticks in the
URL (`?v=2`).

- **Try the examples** under the box ("or try ..."). Each fills the box with the full ask: the potluck one, "bougie
  recipes that i can make in 30 mins", the instant ramen one, "super expensive steak dinner", the same but "quick"
  (nothing fits, so it offers to drop one filter) and "mash" (one plain word, so it's a keyword search with no AI).
- **AI down.** Add `?ai=down`, or tick "prototype: pretend smart search is down" in the footer. You get plain keyword
  matches and a line saying so.
- **Chips.** Click a chip's label to change it, or its × to remove it. With a chip focused, Backspace removes it and ←/→
  move between chips. Edits re-filter instantly and the line switches to the generic template ("something, under 30
  min? go with the ..."). The × in the box starts over. Esc cancels a search that's still thinking, `/` jumps to the box
  and Enter searches.
- **Estimates** show as `~1 hr`, with "(estimate)" for screen readers and a one-line legend whenever one is visible.
- Clicking a recipe shows a small dark note ("would open /recipes/baked-ziti"). The note belongs to the test page, not
  the design.

## Why round 2's Answer read as "mid"

- **Two headlines fought.** "what are we making?" stayed at full size while the answer arrived right under it at almost
  the same size. The answer was also two-tone (a grey question, then the black answer), so one screen had three levels
  of display type and no clear first thing to read.
- **Ink everywhere.** The four filter chips, the pick's four detail pills, the search button and the category chip were
  all filled black. Details about the dish looked exactly like the filters you asked for, and eight-plus black pills
  outshouted the answer.
- **Out of order, no rhythm.** You read the answer, then the dish, and only then saw how your words were read ("how i
  read it" sat below the pick), then "start over", a heading and a legend. That's six stacked blocks with gaps of 12,
  32, 28 and 36 px, so nothing grouped.
- **The pick was a big card, not an answer.** A 16:10 photo with the text pinned to the bottom of the right column left
  a dead box of white top right. On phones the pick was just a larger gallery card.
- **Jumpy transitions, cluttered idle.** At rest there were six outline example pills over two lines (one truncated pill
  on phones) sitting right on top of the category pills. On asking, those swapped for grey skeleton bars, then the whole
  answer popped in and shoved the gallery about 600 px down. What else fit was often one card alone in a four-wide
  grid.

## What every variant fixes

- **One headline at a time.** Once you ask, the hero folds away (it stays for screen readers) and the box glides to the
  top. Your words in the box are the question, and the answer replies under them. Clearing brings the hero back.
- **Ink is for one thing.** The search button is the only filled-black element. Filter chips are quiet tinted pills
  under the box, read as "read as ...". The pick's details are plain text, with the ones that matched your ask in ink.
- **Reading order is question, how it was read, answer, pick, then what else fits.** The gallery part sits behind a
  hairline under its own heading, and a short "that's all that fits. see all 15" ends the row instead of empty columns.
- **Calm idle.** It's one big question, one box and one line of example links (a single scrolling line on phones). The
  category row sits below with room around it.
- **Motion.** The box glides 300 ms when the hero folds. The page dims while thinking, with a quiet "reading that"
  line, and doesn't change layout. Then the answer settles in with ease-out, under 300 ms per element and staggered
  40 to 60 ms. Grid survivors glide, newcomers rise, exits are instant. Only transform and opacity animate (plus one
  blur on Quiet's line). Reduced motion keeps the fades and drops the movement.

## Variants

| #   | Name  | Axis: what the answer moment is                                                                                                                                                                                                                  | Judge it on                                                                                                                                                                                                                                                  |
| --- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Quiet | **Type.** Your line set huge and alone, with the question small above it. The pick is a small, refined card to the right (a thumbnail, name, headnote and details), and there's lots of white.                                                   | Does the sentence carry it on its own? This one works the same with a great photo, a bad phone photo or none. Long lines ("burrata and peaches. you're not cooking, you're plating.") drop a size so they stay at two or three lines.                        |
| 2   | Note  | **Photo plus handwriting.** The pick is a big photo, and your line is a handwritten slip (Caveat, the hand from round 1's Diner) taped over its corner. The name and headnote sit beside it.                                                     | It's the most personal and the most "Gallery". It only works if your real photos are good, and the hand is a bit of a costume. Would it still charm you on the fiftieth search? The no-results prompt lives on the slip too.                                 |
| 3   | Menu  | **A menu card.** The answer is the card's heading. "the pick" and "also fits" are set like dishes, with dotted leaders to the price, the headnote as the description and the details underneath. The pick's plate is set down beside the card.   | The most typographic, and the only one where everything that fits is in one block. Because the matches are the menu, **the photo grid steps away until you clear** ("browse all 15"). That's the same set in the same order, but you lose the photos for it. |
| 4   | Tile  | **Gallery's own grammar.** The answer becomes the grid's first category tile (your question as the tile's label, the answer as its big line, the chips inside), and the pick becomes its wide lead card. What else fits follows as normal cards. | The most native: nothing new, just the gallery rearranged around your ask. It's also the least of a "moment": the answer is a cell, not a headline. If nothing else fits, it shows only the pick, not the whole gallery.                                     |

## Recommendation

**Quiet.**

The thing that makes this answer worth having is your sentence, and Quiet is the only variant where nothing else
competes with it. It's also the steadiest: it looks the same with one match or six, and with good photos or none. That
matters, because round 1's lesson was that the site's personality is in your words more than in the photos. Note is
the runner-up, and the better pick if photography becomes a real part of the project. You could also borrow its slip
for the no-results moment in Quiet. Menu is lovely for one-to-three matches but costs the photo grid. Tile is the safest
but the least memorable.

## Not decided here

- **Who writes the answer line** is still open from round 2: one extra field in the same structured-output call (in your
  voice, a few tokens, can drift off-voice) or the template only. The six canned lines are hand-written. Edited chips
  fall back to the template.
- **Query and filters in the URL** (`?q=` plus filter params) for sharing and reload. That isn't done here.
- **One fix carried over from round 2:** in round 2, pressing Esc while it was thinking didn't actually cancel, because
  the controller restored the old sequence number and the parse still landed. It's fixed here (one line in
  `cancel()`), and round 2's file is unchanged.
- The copy is lowercase on purpose (your voice), which is a deliberate exception to the Title Case guideline. Light theme
  only. The CSS plates stand in for photos, and "recipes" is still a placeholder name.

## Files

- `index.html`: everything, with inline CSS and JS. The picker is copied verbatim from the prototype skill's PICKER.md.
- `assets/bricolage-grotesque.woff2` and `assets/caveat.woff2` (both SIL OFL 1.1), with their licences in
  `assets/licenses/`. That folder also has the MIT licence for the three Tabler icon paths (search, arrow, close).
