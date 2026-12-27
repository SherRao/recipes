# Design

## Context

- `/` is prerendered, so the text is ready with the HTML. Only the photos and scripts are waited for.
- `home.css` places each `.plate` with `transform: translate(var(--x), var(--y))` from the middle of the track. `Loop.tsx` takes over after hydration, writing the same transforms.
- `.plate a` already fades and scales in (`arrive`).
- With Cache Components, a page left by client navigation stays mounted and hidden: effects are cleaned up and run again on return, and CSS animations are likely to restart.
- The CSP allows inline scripts. `node_modules/next/dist/docs/app/guides/preventing-flash-before-hydration.md` covers the pattern, including two development-only catches: React warns about the script tag, and Strict Mode clears the attribute it set.

## Decisions

1. **The state is one attribute on `<html>`, `data-intro`: `gather`, `fan`, `done`.** An inline script, rendered only when there are picks, sets `gather` before the first paint if the address is bare `/`, motion is allowed, the page isn't scrolled, the referrer isn't another page of this site (a link pressed before hydration is a full load; the home page as referrer still plays, as a preview's login leaves that), it's within the 2.5s limit and `sessionStorage` has no record. It writes the record first; if storage throws, there's no intro. `<html>` needs `suppressHydrationWarning`. Inline scripts don't run on client navigation, which is what we want. Deciding in an effect would flash the finished page first.
2. **The same script handles skipping and failure,** because both can be needed before hydration. A key, scroll or press sets `done`. A press does so on release (`click`; `touchend` for touch, as iOS Safari sends no click for a tap on blank space), not on `pointerdown`, so it's still hit-tested against the page as it was. On wide screens the script also cancels what would follow, for the whole intro and not only `gather`: the words are still invisible into the fan-out. On phones it cancels only a tap that isn't on a control, which could otherwise open the dish that lands under the finger. A timer due 2.5s after navigation start sets `done` unless the component has taken over. It sets `done` rather than removing the attribute, which would restart `arrive`.
3. **A client component drives the rest.** If the state is still `gather`, it marks each plate as landed when its image has decoded, sets `fan` once all have landed and a minimum beat has passed, or at 2.5s from navigation start, then `done` when the movement ends (by timer, as `transitionend` may not fire). Leaving the page sets `done`. Photos land one at a time, at least 45ms apart: ready ones would otherwise all land at once, and only the top one would ever show. With eight that takes 315ms, plus 180ms for the last to fade in, so it fits in the beat when the scripts are quick and lengthens the gather when they aren't. The beat counts from when the stack appears (when the inline script runs, just before the first paint); the 2.5s limit counts from navigation start. With photos ready, the whole intro takes about 1.3s.
4. **The fan-out is a CSS transition of the plates' existing transform,** from zero to `var(--x), var(--y)`, declared only under `fan` so it never smooths the loop's own writes. No positions are calculated in script. The stack's size and offsets go on `.plate a` and the ring's turn on `.track`, with the separate `scale`, `translate` and `rotate` properties, never in `.plate`'s transform, which the loop takes over. The turning ring reaches past the window's edge on phones, so `<html>` has `overflow-x: hidden` under `fan`.
5. **The loop waits.** `Loop` doesn't run while the state is `gather` or `fan`, and watches for the change. It starts from the CSS positions, so there's no jump.
6. **`done` stays on `<html>`,** and `arrive` is off whenever `data-intro` is set. Visits without the intro keep `arrive`.
7. **Hiding uses opacity, not `visibility` or `display`,** so layout doesn't move and assistive technology still reads the page. Pointer events are off on the hidden parts and the dishes until `done`. On phones the stack sits on the dish name in the circle's middle (`.front`), so that name is hidden too and fades in with the fan-out: the one exception to the text staying visible there.
8. **The loading dish is the picks.** An empty plate-coloured circle sits in the middle until the first photo lands on it.
9. **The fan-out is Swirl, with the stack loader** (the owner's pick, `prototypes/home-intro/index.html?v=3&loader=stack`): all the dishes leave at once, on a curve, as the ring unwinds clockwise, the way the loop then turns. The colour loader isn't built.

    | Timing                     | Value                                  |
    | -------------------------- | -------------------------------------- |
    | Shortest gather (the beat) | 580ms                                  |
    | Between two photos landing | at least 45ms                          |
    | Each photo's fade in       | 180ms, from 0.92 of its size           |
    | Fan-out                    | 680ms `cubic-bezier(0.4, 0, 0.1, 1)`   |
    | Size in the stack          | 1.15×                                  |
    | Offset in the stack        | 0.12 of a dish, 45° apart              |
    | The ring's turn            | 150°                                   |
    | Words fade in              | 260ms, starting 340ms into the fan-out |
    | Total, with photos ready   | about 1.28s                            |

## Risks / Trade-offs

- [The intro delays a search box that was ready] → it's once per tab, short and skippable.
- [Later LCP on wide screens, since the headline starts hidden] → measure before and after on the preview; if it's bad, the owner chooses whether to show the headline from the start.
- [Slow hydration eats the time and the failsafe ends the intro] → accepted: the reader gets the page.
- [A dish passes behind the box mid-flight] → the text is above the loop already (`.ask-col` has `z-index: 2`).

## Open Questions

None.
