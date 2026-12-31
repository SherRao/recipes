# Proposal

## Why

The home page's picks float round the search, but on arrival they just fade in where they are. The owner wants an entrance: a dish loading in the middle, then today's dishes fanning out from it into their places.

## What Changes

- Once per tab, a load of the plain home page stacks today's photos in the middle of the loop as they arrive, then fans them out and starts the loop. It takes about 1.3 seconds, and the fan-out starts within 2.5.
- On wide screens everything but the dishes is hidden while they stack. On phones the text stays, apart from the dish name in the middle of the circle.
- Any press, key or scroll skips it. There's none with reduced motion or without scripts.

**Not included:** a loader on other pages or on navigation within the site, a spinner or progress bar, a new dependency.

## Capabilities

### New Capabilities

- `home-intro`: when the home page's entrance plays, what it shows, how long it may take and how a reader gets past it.

### Modified Capabilities

None in `openspec/specs/`, which is still empty. `home-page`, in the unarchived `redesign-home-page`, says dishes never cover the headline, the box or the controls. The intro is an exception while it plays, and task 2.1 words it there.

## Impact

- **Code:** `src/app/page.tsx`, `src/app/layout.tsx`, `src/components/home/` (a new intro component, `Loop.tsx`), `src/styles/home.css`, `prototypes/home-intro/`, `tests/e2e/`.
- **Performance:** first visits on wide screens are likely to get a later Largest Contentful Paint.
