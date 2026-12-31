# Tasks

## 1. Feel

- [x] 1.1 Build two or three versions of the gather and fan-out in `prototypes/home-intro/` (the `prototype` skill), at desktop and phone widths. Verify that the owner has picked one, and record its timings in design.md.

## 2. The intro

- [x] 2.1 Word the intro exception in `redesign-home-page`'s `home-page` spec ("Today's picks float around the search"). Verify with `openspec validate --all`.
- [x] 2.2 Build Decisions 1 to 9. The existing specs have no shared setup: add a Playwright fixture that marks the intro seen (`addInitScript`) and have them import `test` from it. Verify that they pass.
- [x] 2.3 Add e2e tests for each scenario in `specs/home-intro`, at a wide and a narrow size. Include a click and a tap on the stacked dishes on a wide window, and a press before hydration. Verify they pass, and that the dishes don't jump when the loop starts.

## 3. Finish

- [x] 3.1 Run the `review-animations`, `emil-design-eng` and `web-design-guidelines` reviews and fix findings. Verify axe reports nothing after the intro.
- [x] 3.2 Run `pnpm lint`, `pnpm format:check`, `pnpm test`, `pnpm build` and `pnpm test:e2e`, and confirm `/` is still prerendered.
- [x] 3.3 On the preview deployment, check the intro in Safari on a real iPhone (and tap-to-skip on an iPad in landscape, if there's one) and in Firefox, and compare LCP with and without it. Verify the numbers are recorded in design.md.
    - Accepted by the owner on 2026-12-31. No LCP numbers were recorded in design.md.
