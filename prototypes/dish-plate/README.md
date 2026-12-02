# Dish page prototypes, round 4: a plate made of real photos

Owner direction: "I 100% want a real picture with each dish, but I also want the plate UI where you can pick different
components by clicking things on a plate." The agreed idea is a plate **put together from real photos**. Every recipe
has one photo (plus an optional focal point). A meal's plate is assembled from the photos of its current dishes, each
cropped into a portion and placed by its slot's role. Nothing is drawn and nothing is positioned per dish. Swapping a
dish swaps its photo on the plate. The meal also keeps its own photo, "as I plate it", for cards and the page.

This is a throwaway prototype and nothing in it is imported by the app. Rounds 1 to 3 are untouched.

## Opening it

Open `prototypes/dish-plate/index.html` in a browser. Double-click works: there's no server, no build, and no network
at runtime.

- Switch variants with the dark pill, the keys `1` to `4`, or `←` / `→`. `R` replays the entrance. On a phone the pill
  sits at the top, because the bar takes the bottom.
- Switch the demo dish with **Demo** in the header: **Steak night** (a meal with four slots), **Mapo tofu** and
  **Restaurant mash** (single recipes, where the plate is just the photo).
- Everything is in the URL and survives a variant flip, e.g. `?v=1&d=steak-night&starch=rice&sauce=soy&richness=fatass`.
- Light and dark follow the OS, and reduced motion is honoured. Photo credits are in `assets/photos/CREDITS.md`. The
  font licence is in `assets/licenses/`.

## What's shared

The base page is round 3's **Headline → bar** with its noise cuts. The headline names only the picks that differ from
the default plate, a quiet "On the plate:" line sits under it, and the nudge is one sentence with a soft "doesn't really
work". When you scroll, the headline condenses into a slim bar (top on desktop, bottom on a phone), and its thumbnail
is a tiny copy of that variant's plate. The data and logic (slots, pairings, levels, servings, shopping list, game plan)
are round 3's, copied unchanged.

- On desktop the plate sits to the right of the headline and story and stays in view while you read. On a phone it
  sits right under the headline.
- Clicking a dish on the plate opens **the same menu as its headline word**: a popover anchored to the dish on desktop,
  a bottom sheet with 52px rows on a phone. The steak (fixed) opens Richness, as in round 3. Every dish is a real
  button with a label such as "Mash, starch: Restaurant mash. Change". Arrow keys open the menu, Escape closes it, and
  focus comes back to the dish. A small accent dot marks the dish the nudge is about.
- One quiet line under the plate ("Tap anything on the plate to swap it.") disappears after your first swap.
- **The swap is the hero moment.** The new photo scales up from 0.9 and un-blurs into place over the old one (260ms,
  strong ease-out). The old photo waits underneath, then goes. A whole-picture change only scales from 0.97. With
  reduced motion it becomes a 160ms crossfade. Only transform, opacity and filter are animated, and variant flips are
  instant.

## Variants

The axis is **how the photo plate works**.

| #   | Name        | Axis                                                                                                                                                                                                                                                                                         | Judge it on                                                                                                                                                                                             |
| --- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Round plate | **One plate, photos cropped into portions.** A ceramic plate on a dark table. The main is big and off-centre, sides sit around it as feathered round heaps, and the sauce is in a ramekin just off the plate. The layout comes from role and count (1 to 3 sides, and any number via a ring) | Does a plate of cropped photos read as food on a plate, or as a collage? Swap starch to rice: is the swap as satisfying as the drawn plate was? This is the most "plate" of the four                    |
| 2   | Tray        | **Compartments, the photos left mostly whole.** A bento-style tray. The main gets the big compartment, sides stack beside it with a small caption, and sauces are round cups in the main's corner                                                                                            | It's the most forgiving of uneven phone photos, because rectangles keep most of each shot. Does it still feel like a plate, or like a grid of thumbnails?                                               |
| 3   | Hotspots    | **The meal's real photo, with spots.** Your "as I plate it" photo is the plate. A quiet white ring sits on each dish. Swap one and that dish's own photo pops in as a round inset on its spot, labelled                                                                                      | It's the most "real picture". Once two or three things are swapped, the insets crowd the photo and cover it (try smashed potatoes, broccolini and chimichurri). It costs the most to set up (see below) |
| 4   | Photo first | **The real photo while it's true, then a plate made of photos.** The figure shows your photo as long as the plate matches it. On the first swap it crossfades into the Round plate. The controls are a row of round dish photos under the picture, big and in thumb reach                    | Is "photo by default" worth a second control row? Swapping back to the usual brings your photo back. The picture itself isn't tappable, because the row is the control                                  |

A single recipe (Mapo tofu, Restaurant mash) shows its one photo in every variant. Levels change from the headline.

## Data and Admin cost

| Field                                                             | Round plate | Tray        | Hotspots         | Photo first                   |
| ----------------------------------------------------------------- | ----------- | ----------- | ---------------- | ----------------------------- |
| Recipe photo, `upload` + alt `text` (already in contract v1)      | yes         | yes         | for swaps        | yes                           |
| Recipe focal point, two numbers 0-100, optional (default centre)  | matters     | helps       | for insets       | matters                       |
| Meal photo, `upload` + alt `text` (already in contract v1)        | cards, page | cards, page | **is the plate** | **is the plate** until a swap |
| Slot `role`: main / side / sauce, an enum per slot (default side) | yes         | yes         | no               | yes                           |
| **Spot per slot per meal**, x and y as % of the meal photo        | no          | no          | **yes**          | no                            |

- **Round plate, Tray and Photo first** add one optional focal point per recipe and one small enum per slot. The
  layout, portion size, zoom and table are code. A focal point can be picked by clicking once on the uploaded photo.
- **Hotspots** adds two numbers per slot for every meal, and they must be re-checked whenever the meal photo is
  re-shot. Contract v1 has no visual point picker, so in practice that means four bare number pairs per meal.
- The zoom is fixed per role (main 1.5×, side 1.8×, sauce 2.6×). That works when the food fills most of the frame,
  as in a close shot from above. A wide shot with a lot of table needs either a tighter crop at upload or an optional
  per-recipe `zoom` number. That would be the one extra field, and it isn't needed for these photos.

## Recommendation

**Round plate**, with Photo first's rule for the hero photo kept as the card and the "how I plate it" photo lower on
the page, as here.

It's the owner's ask, taken literally: a plate you click, built only from photos that already exist. It costs one
optional click per recipe and one enum per slot, and it scales to any slot count without anyone placing anything.
The swap reads as the dish changing on the plate, which is the moment the drawn plate was loved for. Tray is the
safe fallback if real phone photos turn out not to survive tight round crops (test with ten real photos before
building). Hotspots looks the most honest at the default, but it costs per-meal positions, and it degrades exactly
when people use it (several swaps). Photo first is the right call only if the owner would rather see his own photo
than an assembled plate on arrival.

## Verification

Throwaway Playwright scripts live in `/tmp/recipes-work/dish-plate/`. Screenshots were taken at 1440×900 and 390×844
for every variant (Steak night default, rice chosen with the nudge, scrolled with the bar, and Mapo tofu fat-ass and
unhinged), plus menus, the phone sheet, mid-swap frames, and dark mode with reduced motion. Axe reports no violations,
with menus open and closed, and the console is clean. Keyboard checks: Tab to a dish, ArrowDown opens its menu, End
then Enter picks, and focus returns to the same dish.

## Not decided here

- The photos are stand-ins found under free licences, so they're inconsistent in light and angle. Real ones, shot
  the same way (close, from above, food filling the frame), will make Round plate look far better than it does here.
- Feathered heaps on a white plate are a stylistic bet. Crisp-edged portions are a one-line change if they read as
  "photo stickers".
- The table is one site-wide surface, so there's no colour to pick per dish. Gallery used a colour per dish. It could
  be derived from the photo automatically.
- Levels (fat-ass, unhinged) don't change any photo: there's one photo per recipe, not per level. Round 3's caption
  rule could say so if it matters.
- Hotspots' spots are placed by hand for Steak night only. If two swapped dishes' spots sit close together, the
  insets overlap.
