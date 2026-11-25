# Design

## Context

See proposal.md for the motivation. These are the facts that shape the approach:

- **`add-recipe-site` comes first.** It defines four sections (`site`, `categories`, `scales`, `recipes`) stored one JSON document each with revisions, one pure `checkContent` run on the content as it would be after every save, restore and seed, inside one transaction behind a shared advisory lock, and cached getters tagged `content:<key>`. Its design already reserves a fifth section `meals`, the URL `/meals/<slug>`, and the meal-to-ingredient reference `{ recipe slug, ingredient id }` (its Decisions 1, 4 and 9).
- **Ingredient lines have stable ids; steps don't.** Ids are unique per recipe and never regenerated. Level tags are `scale:level` tokens like `richness:fat-ass`.
- **Contract v1, plus `multiselect`.** Layout fields are `text`, `slug`, `number`, `checkbox`, `select` (one value, options listed in the manifest, no `optional`), `group`, `list`, `strings`, `placeholder`, `upload`, `variant` and the new `multiselect`. The manifest is generated per request and per section, so choices can come from current content but can't depend on another field of the item being edited.
- **The admin renders list items expanded.** `SherRao/admin`'s `lists.tsx` renders every item's fields in a fieldset; nothing is collapsed. A field inside a deeply nested list is rendered once per item.
- **Recipe pages are prerendered, and toggles run in the browser.** The client view reads `location.search` after hydration and writes it back with `history.replaceState`; server `searchParams` would make the page dynamic.
- **The meal page's layout isn't decided yet.** `prototypes/meal/` now has four Steak night variants (Swap, Build, Plate, Menu) on shared data and recommends Swap, borrowing Build's re-ranked sauce step; the owner hasn't picked. The specs say what the reader can do, not how it looks. The prototype also surfaced data assumptions that aren't in this design yet (Open Questions).
- **`add-prompt-search` is written in parallel** and will filter meals by their details. It only needs the worked-out details of a meal's default plate (Decision 7).

## Goals / Non-Goals

**Goals:**

- Meals reuse recipes by reference, and nothing a meal points at can disappear underneath it.
- No contract change, no admin change: meals are edited with the fields the admin already renders.
- The meal page stays prerendered and cached until a save, like recipe pages, and every derived thing (plate, toggles, adjustments, shopping list, details) is one pure function the page and the tests share.
- One shareable address per plate.

**Non-Goals:**

- A merged cooking timeline built from the dishes' steps. The owner writes the game plan.
- Rewriting steps per meal, or per-level adjustments (Open Questions).
- Optional slots ("no sauce"), nested meals, a meal using another meal.
- Unit conversion or aisle grouping in the shopping list.
- Search over meals and estimated meal details. `add-prompt-search` owns them.

## Decisions

### 1. Meals are a fifth section, `meals`, one list

Same reasoning as `add-recipe-site` Decision 1: it works with today's API and admin, cross-section checks stay in one place, and the owner has a handful of meals, not hundreds. A meal document is small (a few hundred bytes per option, since it holds references, not recipes), so the section stays far below the recipes document in size.

- **Alternative: meals inside the recipes section,** as recipes with a `kind`. One editor and one list, and no new cross-section check for recipe references. Rejected: recipe and meal fields barely overlap, the recipes editor's every item would show both sets, and every meal edit would revise the whole recipes document.
- **Alternative: per-meal sections or contract v2 collections.** Rejected for the same reasons as for recipes. If collections arrive, meals move with recipes.

### 2. The meal document

```ts
type Meal = {
    slug: string; // "steak-night": the URL, never regenerated from the name
    name: string;
    story: string; // plain text, paragraphs split on blank lines
    photo?: { src: string; alt: string };
    category: string; // main category slug, "" for none
    alsoIn: string[]; // extra category slugs (multiselect)
    details: {
        // owner values; blank = worked out (Decision 7)
        serves?: number;
        totalMinutes?: number;
        handsOnMinutes?: number;
        cost?: 1 | 2 | 3;
    };
    gamePlan: string[]; // short steps, in order; [] for none
    slots: {
        id: string; // "starch": unique in the meal
        name: string; // "Starch"
        options: {
            recipe: string; // recipe slug, unique across the whole meal
            default: boolean; // exactly one per slot
            note?: string; // the "In Steak night: …" note
            skip: { ingredient: string }[]; // "seared-mixed-veg/olive-oil"
            add: {
                id: string; // unique in this option's added lines
                quantity?: number;
                quantityMax?: number;
                unit?: string;
                item: string;
                note?: string;
            }[];
            pairsWith: string[]; // recipe slugs of options in other slots (multiselect)
            clashesWith: string[]; // same rules, the soft "doesn't really work"
        }[];
    }[];
};
```

- **An option is identified by its recipe slug within the meal.** The schema refuses the same recipe twice in one meal, so pairings, the address and "Part of" links can all name just a recipe slug. A meal with rice in two slots is not a real case; if one turns up, options would need their own ids (Open Questions).
- **The default is a checkbox on each option**, exactly one per slot, like a scale's default level. A `select` of the slot's own options isn't possible because the manifest can't compute choices from the item being edited (`add-recipe-site` Decision 3).
- **Category fields, photo, story and slug are the recipe's,** with the same schema pieces reused, so the meal and recipe editors behave the same.
- **The game plan is `strings`**: an ordered list of plain lines, which is exactly what the admin's `strings` kind edits.
- **Added lines aren't level-tagged.** The brief's adjustments are level-independent, and tags on added lines would need a second matching rule for the meal's toggle set. Tags can be added later as an optional `levels` field without reshaping anything (Open Questions).
- **Steps get nothing.** The only per-meal change to how a dish is cooked is the note. Step positions are fragile and steps have no ids (`add-recipe-site` Decision 4).

### 3. Skips are `recipe/ingredient` tokens, edited as a list of selects

A skip is stored as `{ ingredient: "seared-mixed-veg/olive-oil" }`: the recipe slug and the ingredient id joined by `/`, which can't appear in either (both are lowercase words and dashes), next to `:` already used by level tokens.

- **Choices come from current content.** The manifest lists every ingredient of every recipe, sorted by recipe name then ingredient order, labelled "Seared mixed veg: olive oil", with a first option `""` labelled "Pick an ingredient". The site can't narrow the list to the option's own recipe, because choices can't depend on another field of the item (the manifest is per section). So the field's hint says "Only ingredients of this dish's recipe count", and the save is the check: a skip whose recipe part isn't the option's recipe, or whose ingredient doesn't exist, is flagged at `meals.<m>.slots.<s>.options.<o>.skip.<k>.ingredient`.
- **Why a list of selects and not a `multiselect`.** A `multiselect` renders one checkbox per option, and with every ingredient of every recipe that's hundreds of checkboxes, rendered expanded for every option of every slot of every meal (the admin doesn't collapse list items). At 50 recipes of about 12 lines, Steak night's 7 options alone would render over 4,000 checkboxes. A `select` is one control per skip, keyboard type-ahead finds "Seared…", and options rarely skip more than two lines. The stored shape gets a wrapper object, which is the cost.
- **Pairings and clashes do use `multiselect`**, with every recipe as an option (labelled by name): tens of checkboxes, not hundreds, usually several values each, and a plain `string[]` stored. The same "options in other slots of this meal" rule is enforced on save.
- **Alternatives:**
    - A contract addition for dependent choices (options filtered by a sibling field's value). The right editor, but a contract change in three repos for one field. Revisit if the skip list gets painful.
    - `strings` of free-text tokens. No choices at all; typos found only on save.
    - Matching skips by ingredient text. Breaks on the first rewording, which is why ids exist.

### 4. Cross-section checks grow a meals pass

`checkContent({ site, categories, scales, recipes, meals })` gains checks in both directions, in the same transaction and lock as today:

- **From meals:** every category exists; every option's recipe exists; every skip's recipe is its option's recipe and its ingredient exists there. Errors are flagged at the meal's field paths.
- **Into meals:** a recipes save or restore that removes a recipe a meal uses, changes its slug, or removes or changes the id of a skipped ingredient is refused, with a message naming the meals ("seared-mixed-veg/olive-oil is still skipped by Steak night") and a field error on the recipe's `ingredients` list or slug. A categories save that removes a category a meal uses is refused the same way.
- **Within one meal** (the zod schema, no other section needed): slot ids unique, one default per slot, a recipe once per meal, pairings and clashes only to options in other slots, never both, no duplicate skips, added-line ids unique, quantity rules, hands-on not above total.
- **Scales aren't involved.** Meals never name a level, so a scales save needs no meals check; the meal page takes its toggles from the dishes.
- **Lenient reads**, as for recipes: if stored content is somehow inconsistent, the page drops options whose recipe is missing, slots left with no options, and skips of unknown ingredients, rather than failing.

### 5. The plate, the address and the page

- **One pure `resolvePlate(meal, picks)`** returns the picked recipe per slot: an address pick wins if its recipe is an option in some slot of this meal; otherwise the default. If two picks land in one slot, the first wins.
- **The address** is `/meals/steak-night?with=steamed-rice,gochujang-glaze&richness=fat-ass&serves=4`. `with` lists only picks that differ from the default, so the default plate has a bare address. Because a recipe appears once per meal, each slug says which slot it's for. Scale keys and `serves` are the recipe page's, so the same level words work on both. `with` is one of `add-recipe-site`'s reserved address words, so no scale can be called `with`. Unknown values are ignored.
    - **Alternative: one parameter per slot** (`?starch=steamed-rice`, what the prototype uses). Reads well but slot ids would share a namespace with scale ids, needing a cross-section rule between meals and scales.
- **Rendering** follows recipe pages (`add-recipe-site` Decision 7): the server page reads `meals`, `recipes`, `categories` and `scales`, and passes the client meal view the meal, every recipe any of its options uses (all options, not only defaults, so swaps need no fetch) and their scales. The first render is the default plate at default levels and the meal's serves, so the prerendered HTML is the no-JavaScript page; after hydration it applies `location.search` and keeps it in sync with `history.replaceState`. `generateStaticParams` lists meal slugs with the reserved `_` fallback.
- **No JavaScript:** each slot lists its alternatives as plain links to their recipe pages, since the address is only read in the browser.
- **Swap and build** are two ways to drive the same `picks` state, so they can't disagree about the plate or the address. The prototype (task group 5) decides whether they ship as two modes, a build flow that lands on the swap view, or one combined layout; any of them satisfies the specs as long as both the swap and build scenarios pass. If the owner decides after the prototype that build isn't worth having, the build requirement is removed from this change before its UI is built.
- **Dish order** is slot order. Each dish shows its slot name, its recipe's name linking to `/recipes/<slug>` with the current levels for the scales it uses, its level notes, ingredients and steps. Its story and photo stay on its own page, so the meal page doesn't read as five blog posts stacked.
- **Accessibility:** slot choices and toggles are radio groups (`fieldset`/`legend`), the scaler the recipe page's stepper. Skipped lines use `<del>` plus visually hidden "skipped in Steak night"; added lines `<ins>` plus "added for Steak night"; a polite live region announces plate, level and servings changes.

### 6. Pairings, nudges, clashes and toggles

- **Pairings are symmetric.** `pairsWith` is stored on one side, and `pairedWith(a)` is every option `a` lists plus every option that lists `a`. The owner enters a pairing once, on whichever option it occurs to them.
- **Order in a slot:** options paired with any current pick in another slot come first, in the owner's order, each labelled with the pick(s) it goes with ("goes with rice"); then the rest, in the owner's order. Nothing is hidden or disabled.
- **Nudge:** for a slot whose current pick isn't paired with a pick that has pairings into this slot, show "Going with <pick>? Try these instead: …" listing the paired options as one-tap choices. It never changes a pick by itself.
- **Clash warning:** for each pair of current picks marked as clashing (either direction), one line naming both. Never a block.
- **Toggles:** the scales used by the dishes on the current plate, deduplicated, ordered by the scales section (the recipe page uses the recipe's order, but a plate has no single recipe to take an order from). The chosen level per scale lives in state keyed by scale id, so it survives the toggle disappearing on a swap and coming back. A level applies to every dish using that scale; matching, notes and overrides are change 1's `lineShown`, `levelNotes` and `resolveDetails`, unchanged.

### 7. Adjustments, servings, shopping list and details

- **`dishLines(recipe, option, levels, ratio)`** returns the shown lines (via `lineShown`), each marked skipped if its id is skipped, followed by the added lines, all quantities multiplied by `ratio`. Skipped lines stay in the dish's list and are dropped from the shopping list.
- **Servings:** one scaler from 1 to four times the meal's serves. A dish's ratio is the chosen servings divided by its recipe's own serves, through change 1's `scaleQuantity` and `formatQuantity`.
- **Shopping list:** over every dish's non-skipped lines, group by item text normalized (trimmed, lowercased, spaces collapsed), then within an item by unit as written (lowercased, `""` for none). Quantities in one unit are added, ranges adding their low and high ends separately (a fixed amount adds to both). An item with several units shows them side by side ("2 tbsp + 100 g"). Lines with no quantity add no amount; an item with no amounts at all shows its name only. Entries keep the order of first appearance (slot order, then line order). Notes like "patted dry" are left off.
    - **Why item text, not ingredient ids:** ids are per recipe and fixed at creation, so they can say `oil` in one recipe and `olive-oil` in another for the same line text, while the reader merges what they read. A wording mismatch ("olive oil" and "extra virgin olive oil") leaves two entries, which is safe; merging different things is not.
- **Details, `mealDetails(meal, plate, levels)`:** each dish's details after its level overrides, then serves = the smallest, hands-on = the sum, total = the larger of the longest dish and the hands-on sum (one cook does hands-on work one thing at a time; passive time overlaps), cost = the highest tier, travels well = all do, holds = the shortest. Any dish blank makes that detail blank. Owner values replace the worked-out ones for every plate.
    - **Alternatives for time:** the sum of totals overstates a meal where the mash boils while the steak sears; the longest dish understates a meal with four hands-on dishes. The chosen rule is a cheap middle, and the owner overrides when they know better.
    - **Alternative for cost:** adding tiers (three $ dishes make $$$) has no real meaning on a three-step scale; highest tier is predictable. The owner overrides.
- **Search reads the default plate.** `add-prompt-search` gets a meal's details as `mealDetails(meal, defaultPlate, levels)` for each level combination it tries; cards and link previews use the default levels. It passes each dish's effective details (owner value, else a current estimate), so "blank" here means blank after estimates, and a meal value worked out from an estimate is marked as one.

### 8. Recipe pages and browsing

- **"Part of":** recipe pages also read `meals`; a recipe lists every meal with an option for it, in meals-section order, linking to `/meals/<slug>`, plus `?with=<recipe>` when it isn't that slot's default. Uncategorized meals are listed too, since the link is the way to reach them. Because the recipe page composes the cached `meals` getter, a meals save's `revalidateTag('content:meals', { expire: 0 })` refreshes recipe pages with no extra wiring.
- **Browsing:** home and category pages read `meals` too. In each category, meals come before recipes (they're the bigger thing to cook and there are few of them), in meals-section order. A category shows on the home page if it has a recipe or a meal. The meal card is the recipe card plus a "Meal" marker and the default plate's dish names; cards stay one component with a `kind`.
- **Delta handling:** these extend `browsing`, `recipe-page` and `content-api`, which only exist in `add-recipe-site` so far, so they're written as ADDED requirements. Change 1's scenarios are worded so they stay true with meals (an "Empty category" is one with nothing listed; the unknown-section example is `drafts`; the manifest scenario names its four sections rather than counting them).

### 9. The meals editing layout

Built per request in `src/content/editor-layout.ts`, next to the recipes layout:

- A `list` of meals (item "Meal", summary `{name}`): `name` text, `slug` from `name`, `story` multiline text, `photo` upload with `alt` text, `category` select (with "None: hidden from browsing"), `alsoIn` multiselect of categories, a `details` group (`serves`, `totalMinutes`, `handsOnMinutes` optional numbers and a `cost` select whose first option `""` is "Work it out from the dishes", each hinted "blank: worked out from the dishes"), `gamePlan` strings.
- `slots`: a `list` (item "Slot", summary `{name}`) of `name` text and `id` slug from `name`, holding `options`: a `list` (item "Option", summary `{recipe}`) of a `recipe` select (every recipe by name, first option "Pick a recipe"), a `default` checkbox, a multiline optional `note` ("In this meal"), `skip` (Decision 3), `add` (a list mirroring a recipe's ingredient lines without `levels`), and `pairsWith` / `clashesWith` multiselects of every recipe.
- Field errors come back at the paths the admin already maps, like `meals.0.slots.2.options.0.skip.0.ingredient`.

### 10. Fixtures

Add to `src/content/seed/`: restaurant mash (Richness, with Fat-ass butter lines), seared mixed veg (with an `olive-oil` line), dijon-worcestershire pan sauce, soy-butter pan sauce, gochujang glaze (Heat), and Steak night: main = pan-seared steak (fixed); starch = restaurant mash* · plain steamed rice; veg = seared mixed veg* (skips `olive-oil`, adds drippings, dijon, worcestershire, with the note); sauce = dijon-worcestershire pan sauce* · soy-butter pan sauce · gochujang glaze; rice pairs with soy-butter and gochujang; mash clashes with gochujang; a four-step game plan; the bougie category. Steak and mash share Richness and the glaze brings Heat, so the fixtures exercise shared toggles, a toggle appearing, merging butter, a dish without a time, pairings, a clash and every adjustment.

### 11. Testing

- **Vitest:** meal schema acceptance and rejection (every rejecting scenario in `meal-content`); `checkContent` in both directions, including restores; `resolvePlate` (defaults, valid picks, unknown and duplicate picks); pairing order, nudges and clashes in both directions; the toggle set and kept levels; `dishLines` (skip at a level where the line is hidden, adds scaled); the shopping list (same unit summed, ranges, mixed units, no quantity, order); `mealDetails` (each rule, blanks, owner values); the meals layout's choices against fixtures; every fixture meal passes the schema and `checkContent`; every plate of every fixture meal at every level combination shows at least one line per dish.
- **Playwright + axe:** default plate, swap, build, nudge, clash warning, shared Richness, Heat appearing, adjustments, shopping list, servings, shared address and bad values, no-JavaScript page, not-found; "Part of" links (including the `?with=` one); meals in browsing; axe on Steak night at default and on a rice plate at Fat-ass; a signed save of Steak night's story through the API shows on the next load.

## Risks / Trade-offs

- [The skip dropdown lists every ingredient of every recipe] → Sorted by recipe with "Recipe: item" labels, so type-ahead finds the dish; wrong-recipe picks are flagged on save. A dependent-choices contract addition is the fix if it gets painful (Decision 3).
- [Owners can't remove an ingredient without first editing every meal that skips it] → Intended: the refusal names the meals, and the alternative is a broken page. Rewording keeps the id, so only real removals hit this.
- [Every meal page and recipe page now depends on the meals section] → One more cached getter per page, and one tag invalidated on meals saves. Recipe saves already invalidate everything that reads recipes.
- [The meal view gets every option's full recipe] → A meal has a handful of options, each a few KB; well within a page payload. Revisit only if meals get dozens of options.
- [Worked-out time is a rough rule] → It's labelled like any detail and the owner overrides with real knowledge; `mealDetails` is one function if the rule changes.
- [Shopping list doesn't merge differently worded items] → Safer than merging wrong things; the owner can word shared ingredients the same.
- [Pairing labels and nudges could crowd small screens] → Layout is the prototype's job; the specs only require that paired options come first, are labelled, and nothing is blocked.

## Migration Plan

1. **Ship on fixtures:** with `add-recipe-site` applied, land the schema, checks, layout, pages and fixtures; tests and previews run on fixtures.
2. **Create the section in production:** `pnpm db:seed --init meals` creates the `meals` section as `[]` only if it doesn't exist, and never touches the other sections (seeding fixture meals into production would point at fixture recipes the owner may have edited). Until then, the `meals` getter treats a missing section as an empty list, so the release can go out before the init.
3. **Release and verify:** the admin shows a fifth section with no admin change; the owner creates Steak night, sees it in the bougie category, on its page, and as "Part of" on steak; then tries to remove the veg's olive oil and sees it refused.
4. **Rollback:** revert the release. The `meals` row stays in the database unused, and the previous release answers it as an unknown section. Recipes saved meanwhile are untouched by meals, so nothing needs restoring.

## Open Questions

- **Optional slots** ("no sauce tonight"). Additive later: a slot-level "can be left out" checkbox and a `none` pick in the address.
- **Level-tagged added lines,** for an adjustment that only applies at Fat-ass. Additive: an optional `levels` multiselect on added lines using the same matching.
- **Same recipe twice in a meal.** Refused for now; would need option ids and change the address format.
- **Meals before recipes in a category.** A guess at what reads best; easy to flip after seeing it with real content.
- **Time and cost rules** (Decision 7) and the default meal serves as the smallest dish's. The owner can override per meal now; the rules can change in one function.
- **Showing which dishes use each shopping list item.** Useful for split shopping, not required; the prototype can try it.
- **Pairing direction.** This design makes pairings symmetric, so the nudge and the "goes with" labels can show in either slot (the "Pairing seen from the other side" scenario). The prototype assumes pairings only flow from earlier slots to later ones (starch decides sauce), which is what decides where the nudge appears. Symmetric is a superset; the owner decides whether the earlier slot should also be re-ranked by a later pick.
- **Timing notes in the game plan.** The brief says options can add swap-specific timing in their note. Here the note shows only with its dish. The prototype gives a note an optional game-plan step (`plan`) and slots it under that step ("start this 25 min before the steak"). Additive if wanted: an optional `planStep` number on the option.
- **Shopping list shape.** The prototype groups by aisle, puts staples (salt, oil) in a "probably already have" line, and merges tsp/tbsp/cup into one figure. This design has none of these: there's no aisle or staple field on ingredient lines, and merging units is conversion, which the brief's defaults rule out. Each would be an additive field or rule.
- **Added lines that aren't bought.** "Steak drippings, from the pan" comes from another dish; the prototype leaves it off the shopping list, but this design lists every added line (with no amount). An optional "not bought" checkbox on added lines would fix it.
- **Which layout ships.** The prototype recommends Swap, with Build's re-ranked step and a pairing marker on Swap's collapsed row; Build is the recommendation only if meals grow many interdependent slots. If the owner drops Build, its requirement goes (Decision 5).
