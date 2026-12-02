# Home + answer, a smaller pick (round 4)

Your feedback on round 3: "Quiet and Tile are fine, but I think we can simplify/minimalize the top result more." So
everything from round 3 stays as it was: the behaviour, the idle page, the search box, the "read as" chips, the gallery
and the look. The parser, the examples, the 15 entries, the canned lines and every edge state are unchanged. This round
only changes **the pick**, the one dish the answer points at. There are two variants built on Quiet and two built on
Tile, and each pair goes from "a bit less" to "as little as possible".

## Open it

Open `index.html` in a browser. Double-click works: there's no server, no build and no network. Flip variants with the
dark pill at the bottom, the keys `1` to `4`, or `←`/`→` (when you're not typing). The choice sticks in the URL (`?v=2`).
The replay button is gone this round because nothing animates when a variant first loads. Everything that moves only
happens after you ask.

Everything from round 3 still works: the examples under the box, `?ai=down` (or the checkbox in the footer), editing and
removing chips, Esc to cancel, `/` to jump to the box, and the "drop a filter" offer when nothing fits. Try these to
see each variant with different numbers of results:

| Ask                                                                  | What fits         |
| -------------------------------------------------------------------- | ----------------- |
| bougie recipes that i can make in 30 mins (an example)               | 1, the pick alone |
| potluck dish i can make in less than 6 hrs and will last a 2hr drive | 2                 |
| recipes for 6                                                        | 3                 |
| something for 4                                                      | 6                 |
| super expensive steak dinner quick                                   | 0, offers a drop  |

## What round 3's pick had

- **Quiet:** a 120 px photo, a "recipe, feeds a crowd" line, the name, a headnote, and up to four details, all in a
  column to the right of your line.
- **Tile:** a card two columns wide with a 3:2 photo, a 26 px name, the headnote and the details. Next to your
  two-column tile, that made the first row two big blocks.

## Variants

| #   | Name       | What it removes vs round 3                                                                                                                                                                                                                                                                                                                                                                                                        | Judge it on                                                                                                                                                                                                                                                              |
| --- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Quiet·Lean | The kind line, the headnote, the right-hand column, and the detail list (it's now one line). The photo goes from 120 px to a 64 px square. What's left is a thumbnail, the name, and one line with time and cost, plus serves or travel if you asked for them (and "meal, n parts" for a meal). It sits under your sentence, so the answer is one column.                                                                         | Does the little thumbnail still earn its place? It makes the pick feel like a thing you can tap, and it's the only Quiet variant with a photo of the pick on phones.                                                                                                     |
| 2   | Quiet·Line | All of the above, plus the photo and the card. The pick is the dish's name as an underlined link under your sentence, followed by the same one line of details in quiet text. On a wide screen with a mouse, the photo fades in at the right while you hover over or focus the name. It shows up where round 3's card was. On phones and touch screens there's no photo.                                                          | Is it enough? It's the calmest version and closest to "you text me, i text back". The cost is that on phones you never see the pick's photo before you tap it. Also check that the name still reads as the answer when your line already names the dish ("steak night"). |
| 3   | Tile·Lean  | The pick's 2-column width, its 3:2 photo, the big name, the headnote and the detail pills. The pick is now an ordinary gallery card, the same size and with the same details as every other card. It still has its own spot: your tile, the pick and a one-line caption ("5 more that fit") make the first row, and the rest starts on the row below. If nothing else fits, Gallery's "nothing else fits that" goes in that spot. | Is "first row, next to my tile" enough to say "this one"? It keeps the most structure: the answer row reads tile → pick → caption, and phones get the same pairing (the pick, then the caption beside it).                                                               |
| 4   | Tile·None  | The pick as a separate element. Your tile also shrinks to one cell, the size of Gallery's own category tiles, with smaller type. After it come the results, best first. The first card is the one your line names, and nothing else marks it.                                                                                                                                                                                     | The most native and the least of a "moment". At 6 results it's just a gallery with a smart first tile. Does the sentence ("go with the grinder salad") point at the card next to it clearly enough, or do you miss a cue?                                                |

Motion is round 3's: the line settles in, the Lean row and the Line link rise 10 px after it (260 ms, ease-out), grid
newcomers rise and survivors glide. Quiet·Line's photo comes in over 200 ms with an ease-out (opacity plus a 0.97 scale
from its lower-left corner) and goes away faster (120 ms). Reduced motion keeps the fades and drops the movement.

## Recommendation

**Quiet·Lean.**

It's the smallest change that answers your note. The pick goes from a five-part card to one row, and the sentence is
left alone as the answer. Quiet·Line is the purest version, but it costs the photo on phones, and a food site with no
picture of the dish it's recommending feels like a missed beat. The 64 px thumbnail is about as little picture as still
says "food". If you'd rather keep Gallery's grammar, take **Tile·Lean** over Tile·None: Tile·None is lovely at 6 results
and a bit anonymous at 1 or 2, where the pick is just a card beside a grey tile.

## Not decided here

- **Who writes the answer line.** This is still open from round 2 (one extra field in the same structured-output call,
  or the template only).
- **Query and filters in the URL** (`?q=` plus filter params) aren't done here either.
- **Phones, Tile·Lean vs Tile·None.** On a phone, the two Tile variants differ only by the caption next to the pick and
  how big the tile's type is. With one result they're nearly the same.
- **Quiet·Line on tablets.** Below 1101 px wide (or on touch), the photo never peeks. That's on purpose, but it means an
  iPad in landscape gets the no-photo version.
- The copy is lowercase on purpose (your voice). Light theme only. The CSS plates stand in for photos, and "recipes" is
  still a placeholder name.

## Files

- `index.html`: everything, with inline CSS and JS. It's a copy of round 3's file with Note and Menu taken out and the
  pick rebuilt four ways. The picker is copied verbatim from the prototype skill's PICKER.md, minus the optional replay
  button.
- `assets/bricolage-grotesque.woff2` (SIL OFL 1.1), with its licence in `assets/licenses/`, plus the MIT licence for
  the three Tabler icon paths (search, arrow, close). Caveat wasn't copied, because only Note used it.
