# Design

## Context

- The reference is `prototypes/home-nine/` on `proto/home-redesign-3` (commit `57367b5`). It's plain HTML and scripts; it shows look and behaviour, and none of its code is copied as is.
- `src/app/page.tsx` renders the idle gallery in the prerendered shell and the answer inside one Suspense boundary (`add-prompt-search` Decision 4). The app uses Cache Components.
- `src/search/interpret.ts` reads every request by keyword: the AI path is a TODO (`add-prompt-search` 8.1, 9.1, 9.2).
- A search doesn't render without JavaScript: the answer streams into a Suspense boundary (`search.spec.ts` has the test marked `fixme`).
- `match.ts` matches whole words only. The idle page stays mounted, hidden by CSS, on answer addresses.
- `add-prompt-search` 10.2 to 10.6 are unticked. Read the Next.js guides in `node_modules/next/dist/docs/` before app code (AGENTS.md).

## Goals / Non-Goals

**Goals:** ship the approved design on the real content, keeping the prerendered shell, shareable addresses and browsing without JavaScript.

**Non-Goals:** search without JavaScript (`add-prompt-search` 10.4 stays open); the AI parser, limits and caps; estimates; meals on the home page; changing the dish page or the header search.

## Decisions

1. **Keep addresses, matching and the answer line.** `?q=` and filter addresses, `interpretRequest`, `search`, relaxation and `answerLine` are untouched, so the AI restatement, quoted words and fallback note behave as specified. Below the line, a second sentence is built from `chipsFor()` with a phrase for each filter type, each a `Link` ("looking for bougie, under 30 min. tap a dotted bit to drop it."). Chip value editing (a `search` requirement not yet built) is dropped. It opens "looking for something …" when the first filter is a limit or an ingredient, so it still reads. Alternative: filters inside the answer line, as in the prototype; rejected, that line is often free text.
2. **Typing results run in the browser.** Results are the union of `search(parseKeywords(text))` and, for the last word, a prefix match over name, category and ingredient words among the results for the words before it. So complete words give at least what submitting gives. The data is the whole search index (every level combination, scales, rank), the vocabulary and card fields, served by a prerendered route handler (`/api/search`) cached under the same content tags. A last word after "no" or "without" isn't prefix matched. It and the matching code (which pulls in zod) load on first focus, not with the page. Typing never calls the AI. Alternative: a server action per keystroke; rejected for latency and because typed text would leave the browser.
3. **Today's picks are chosen on the server** by a pure function of the recipes and a date, spread across categories. A `'use cache'` wrapper works out the date in a `SITE_TIMEZONE` constant (`America/Toronto`, an assumption to confirm) with `cacheLife({ stale: 300, revalidate: 900, expire: 3600 })` and the content tags, so a picks list is never more than about an hour old and `/` stays prerendered. Alternative: the `hours` profile; rejected, it can serve yesterday's for up to a day.
4. **One explicit home mode** (idle, typing, answer), derived in the client from the address and the box. The loop, placeholder timer and Lenis run only in idle and are torn down otherwise. Typed text resets on navigation.
5. **The loop is one small client component** driven by `requestAnimationFrame`, writing transforms only. CSS places the server-rendered links at the positions the script starts from, using each plate's index and the count, so nothing stacks or jumps. The pause control appears only with scripts. The dishes run along a rounded rectangle whose corners are circular (a circle on narrow screens), not the prototype's superellipse, so CSS and `src/home/loop-path.ts` can work out the same evenly spaced positions. The loop uses `touch-action: pan-y`; a horizontal drag turns it. On short phones the pause control sits in the corner, on the hint's row.
6. **`lenis` with `lenis/snap`**, on the idle view only. Type `lock` with `distanceThreshold: "100%"`: the default (half a screen) ignored small scrolls in the prototype, and `mandatory` pulled them back. The footer belongs to the second screen. Snapping is off while either screen is taller than the window. Lenis ignores everything while the sheet is open, since `lenis/snap` also hears scrolls that `data-lenis-prevent` stops. A touch that leaves the page where it was (turning the loop) doesn't snap, and one that ends part way with no direction goes to the nearer screen. Alternative: CSS `scroll-snap`; the owner asked for Lenis.
7. **The sheet is a native `<dialog>`** opened from a link to `/recipes`, so it degrades to navigation. Tile covers are derived from recipe photos.
8. **New `site` fields** with schema defaults: `headline` and `lede` (`text`), `story` (one multiline `text`, split with the existing `paragraphs()` helper, since the admin's `strings` inputs are single-line) and `asks` (`strings`). Seeded words, from the prototype:
    - `headline`: "what are we eating?"
    - `lede`: "everything i cook, some mine, some borrowed."
    - `story`, three paragraphs:
        - "this is where i dump all the dishes i cook, whether i made them up or got the idea from someone else."
        - "tell it the mood you're in and something should pop up, for me or my friends."
        - "i built it because i hate recipe websites. a recipe site should work like a smart search engine."

    Seeded asks: "bougie in 30 mins", "something with mushrooms", "cheap instant", "something with rice", each checked against the keyword parser on the seed. The prototype's "cheap and feeds 4" and "no stove tonight" are left out: the parser doesn't read servings or that phrase. `tagline` and `intro` head `/recipes`, and `intro`'s editor label changes to match. The admin needs no code change.

9. **Caveat** is self-hosted through `next/font/local` with its licence file, used only for "top picks". The licence is the Open Font License text from the font's npm package; the prototype has no licence file.

## Risks / Trade-offs

- [Snap scrolling misbehaves on real phones, especially Safari] → the prototype was only tested in desktop Chrome with emulated touch; task 7.4 checks real devices, and removing Lenis leaves two normal sections.
- [The home page no longer lists recipes, which search engines followed] → `/recipes` lists them all and is linked from the home page.
- [Search data grows with the catalogue and level combinations] → load on focus. With the ten seeded recipes it's 15 kB (2.8 kB gzipped), plus 4.3 kB of matching code.
- [Results while typing can differ from the submitted ones, since only typing matches part words] → complete words are a superset; accepted.
- [An owner-edited ask may return nothing] → only the seeded ones are tested.
- [With few real recipes the loop looks sparse] → spacing adapts to the count.
- [Without the AI, sentences like "potluck that survives a drive" match poorly] → unchanged from production today.
