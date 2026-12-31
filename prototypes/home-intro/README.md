# Home page intro: three fan-outs, two loaders

For task 1.1 of `openspec/changes/archive/2026-12-31-add-home-intro`: how today's dishes gather in the middle and fan out. This is a
throwaway prototype, and nothing in it is imported by the app.

## Open it

Open `index.html` in a browser. Double-click works: there's no server, no build and no network. The photos are copies of
the ones in `public/fixtures/`, kept in `assets/photos/` with their credits.

- Switch with the dark pill, the keys `1` to `3`, or `←` / `→`. `R` or `↻` plays it again.
- Switch the loader with the button at the bottom right, the `L` key, or `?loader=wipe` / `?loader=stack` (the default).
  It works with all three, like `?v=2&loader=wipe`.
- `?slow=4` plays everything four times slower.
- `?photos=slow` makes the photos arrive one by one. With `?photos=stuck`, one never does. Combine them, like
  `?v=2&photos=slow`.
- For the phone version, make the window 860px wide or less.

## The fan-outs

These describe them with the stack loader. What the colour loader changes is below.

| #   | Name  | How the dishes leave                                                                        | When it's right                                           | What it costs                                                                                 |
| --- | ----- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 1   | Deal  | One after another, clockwise from the top of an untidy pile, in straight lines              | You want to notice each dish                              | The busiest. The last dish passes behind the headline as it fades in, and each one moves fast |
| 2   | Bloom | All at once. One big dish flicks through the picks, then bursts into all of them, shrinking | You want one clear moment, with the food shown big        | The flicking is quick. The real page would need bigger photos than it loads now               |
| 3   | Swirl | All at once, on a curve. The ring unwinds clockwise, the way the loop then turns            | You want the intro and the loop to feel like one movement | The most movement, and photos are tilted until they arrive                                    |

## The loaders

- **Stack:** the photos land on each other in the middle as they arrive.
- **Colour:** one dish sits in the middle, grey, and fills with colour from left to right as the photos arrive. Then the
  rest come out from behind it. Until its own photo is there, it's an empty plate. If time runs out (2.5s), the colour
  fills up as the dishes leave.

With the colour loader:

- **Deal:** the middle dish holds still while the others are dealt from behind it, and goes last, to the top.
- **Bloom:** the colour replaces the flicking through photos.
- **Swirl:** the dishes stay upright as the ring turns, or the colour would come in at a slant.

## Timings

In milliseconds, with the photos ready. Total is what was measured, in Chromium. First, with the stack loader:

|                                 | Deal                                 | Bloom                            | Swirl                          |
| ------------------------------- | ------------------------------------ | -------------------------------- | ------------------------------ |
| Between two photos landing      | 45                                   | 55                               | 45                             |
| Each photo's fade in            | 180                                  | 100                              | 180                            |
| Shortest gather                 | 580                                  | 580 (takes about 620)            | 580                            |
| Fan-out                         | 640: 360 a dish, 40 apart            | 600                              | 680                            |
| Curve                           | `cubic-bezier(0.23, 1, 0.32, 1)`     | `cubic-bezier(0.32, 0.72, 0, 1)` | `cubic-bezier(0.4, 0, 0.1, 1)` |
| Size in the stack               | 1×                                   | 1.9×                             | 1.15×                          |
| Turn                            | each dish up to 14°                  | none                             | the whole ring, 150°           |
| Words fade in (260 long), after | 280 (420 for the name in the circle) | 220                              | 340                            |
| **Total**                       | **about 1240**                       | **about 1250**                   | **about 1280**                 |

With the colour loader, the gather is one sweep of about 600. The fan-out, its curve and the words are the same.

|           | Deal       | Bloom      | Swirl      |
| --------- | ---------- | ---------- | ---------- |
| **Total** | about 1250 | about 1220 | about 1290 |

When photos arrive slowly, the colour moves on an eighth for each one and eases into place.

## What isn't real here

- It plays on every load and flip, not once per tab.
- Links, "go" and "browse by vibe" do nothing, and the loop can't be dragged.
- With reduced motion there's no intro, but the dishes' names aren't shown under them as they are on the site.
- On a phone the pill covers the end of the site's name.
