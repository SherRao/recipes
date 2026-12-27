# Design

## Context

See proposal.md for the motivation. These are the facts that shape the approach:

- **`add-recipe-site` comes first.** It defines four sections (`site`, `categories`, `scales`, `recipes`) stored one JSON document each with revisions, one pure `checkContent` run on the content as it would be after every save, restore and seed, inside one transaction behind a shared advisory lock, and cached getters tagged `content:<key>`. Its design already reserves a fifth section `meals`, the URL `/meals/<slug>`, and the meal-to-ingredient reference `{ recipe slug, ingredient id }` (its Decisions 1, 4 and 9).
- **Ingredient lines have stable ids; steps don't.** Ids are unique per recipe and never regenerated. Level tags are `scale:level` tokens like `richness:fat-ass`.
- **Contract v1, plus `add-recipe-site`'s additions.** Layout fields are `text`, `slug`, `number`, `checkbox`, `select` (one value, options listed in the manifest, no `optional`), `group`, `list`, `strings`, `placeholder`, `upload`, `variant`, and the new `multiselect` and `point` (a point on an image, set by clicking it, stored as `{ x, y }` percentages, whose image can be on an enclosing object). A successful save can return warnings with field paths, which the admin shows without refusing the save (`add-recipe-site` Decision 6). The manifest is generated per request and per section, so choices can come from current content but can't depend on another field of the item being edited.
- **The admin renders list items expanded.** `SherRao/admin`'s `lists.tsx` renders every item's fields in a fieldset; nothing is collapsed. A field inside a deeply nested list is rendered once per item.
- **`add-recipe-site` builds the dish page** (its Decision 10): one page type for recipes and meals, whose title is a sentence that doubles as its controls (each word a menu button), a slim bar that repeats the title when it scrolls away, and round 3's noise cuts. Every recipe has a required photo with an optional focal point (its Decision 11). The grouped gallery lives at `/recipes` and the category pages; the home page is `redesign-home-page`'s search-first page with "browse by vibe" and "top picks". Dish pages are prerendered; the client view reads `location.search` after hydration and writes it back with `history.replaceState`, since server `searchParams` would make the page dynamic.
- **The meal UI is decided.** Over four prototype rounds the owner picked one dish page for both (round 3's Headline → bar), real photos over drawn plate art, and in round 4 the **Hotspots** variant of `prototypes/dish-plate/`: the meal's own photo is the plate, with a tappable spot per slot and the swapped dish's photo as a round inset on its spot. That prototype, with Steak night's photo and spots, is the UI reference. Its README's "Data and Admin cost" table is where the per-meal spot fields come from. Earlier meal prototypes (`prototypes/meal/`, Swap, Build, Plate, Menu) were deleted; they're in git history before commit `eb4e3b7`.
- **Groups 1 to 5 are built.** `src/content/` holds the schema, checks, fixtures, meal logic (`meals.ts`, `spots.ts`, `plate-photo.ts`, `photo-size.ts`) and the editing layout. The dish page is `src/components/dish/`: `DishView.tsx` (client, for one recipe, with its line lists inline), `TitleSentence.tsx`, `WordMenu.tsx`, `PhotoCrop.tsx` and `browser.ts` (`useSearch`, `replaceSearch`, `useHydrated`). Cache Components is on.
- **`add-prompt-search` is written in parallel** and will filter meals by their details. It only needs the worked-out details of a meal's default plate (Decision 7).

## Goals / Non-Goals

**Goals:**

- Meals reuse recipes by reference, and nothing a meal points at can disappear underneath it.
- No contract change beyond `add-recipe-site`'s one rollout, and no admin change: meals are edited with the fields the admin renders after that rollout.
- A meal's dish page stays prerendered and cached until a save, like a recipe's, and every derived thing (plate, title, level words, adjustments, shopping list, details) is one pure function the page and the tests share.
- No second page: meals add a plate to the dish page from `add-recipe-site`.
- One shareable address per plate.

**Non-Goals:**

- A merged cooking timeline built from the dishes' steps. The owner writes the game plan.
- Rewriting a recipe's steps per meal, or per-level adjustments (Open Questions). Timing that depends on the picks goes in the game plan (Decision 2).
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
    photo: { src: string; alt: string; focus?: { x: number; y: number } }; // required: the plate as the owner made it
    category: string; // main category slug, "" for none
    alsoIn: string[]; // extra category slugs (multiselect)
    details: {
        // owner values; blank = worked out (Decision 7)
        serves?: number;
        totalMinutes?: number;
        handsOnMinutes?: number;
        cost?: 1 | 2 | 3;
    };
    gamePlan: {
        text: string; // "start the rice, 25 min before the steak"
        when: string[]; // recipe slugs of this meal's options; [] = always shown (multiselect)
    }[]; // in order; [] for none
    slots: {
        id: string; // "starch": unique in the meal
        name: string; // "Starch"
        spot?: { x: number; y: number }; // a `point` on the meal's photo, % across and down, 0–100; left out for no spot
        smallInset?: boolean; // a smaller inset for this slot's swapped dish, like a sauce; left out = full size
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
            pairsWith: string[]; // recipe slugs of options in other slots (multiselect); holds both ways
            clashesWith: string[]; // same rules, the soft "doesn't really work"; holds both ways
        }[];
    }[];
};
```

- **An option is identified by its recipe slug within the meal.** The schema refuses the same recipe twice in one meal, so pairings, the address and "Part of" links can all name just a recipe slug. A meal with rice in two slots is not a real case; if one turns up, options would need their own ids (Open Questions).
- **The default is a checkbox on each option**, exactly one per slot, like a scale's default level. A `select` of the slot's own options isn't possible because the manifest can't compute choices from the item being edited (`add-recipe-site` Decision 3).
- **Category fields, story and slug are the recipe's,** with the same schema pieces reused, so the meal and recipe editors behave the same. **The photo uses the recipe's photo schema too**, focal point included, but it's the meal's own picture of the plate, never assembled from its dishes' photos (Decision 11).
- **Spots live on slots,** because a spot is where a slot's dish sits on this meal's photo. It's a `point` field whose image is the meal's photo (`image: "photo.src"`, found on the enclosing meal), so the owner places it by clicking the dish on the photo in the admin. A slot with no spot has no hotspot and is still changeable from the title and the plate line, so a meal can be published before its spots are placed.
- **Recipes gain `short?: string`** (at most 24 characters, like "rice"), used wherever a meal names a dish inside a sentence (title, plate line, nudge, menu labels, spot labels); blank means the name in lowercase. It's on the recipe, not the option, so "rice" is written once for every meal. It's this change's only addition to the recipes section, and it's optional, so stored recipes stay valid.
- **The game plan is a list of steps tagged with options,** the way a recipe's lines are tagged with levels. A step's `when` lists recipe slugs of this meal's options. Matching groups the tags by slot (each recipe is in exactly one slot): a step is shown when, for every slot it's tagged for, that slot's pick is one of its tags; an untagged step is always shown. Steps are numbered in the order shown. So Steak night has "start the mash" tagged with the mash and "start the rice, 25 min before the steak" tagged with the rice, and only the one for the starch on the plate appears. One pure function, `planSteps(meal, plate)`, is used by the page and the tests.
    - **Why:** swap-specific timing (start the rice 25 minutes before the steak) belongs in the order of the whole meal, which only the game plan has; a note under the dish says it out of sequence. The owner writes each variant step once, in place.
    - **Alternative: a `planStep` number on an option, putting its note under that game-plan step** (what the prototypes did). Rejected: step numbers shift when steps are added, and the note would say timing in two places.
    - **Validation:** tags are option recipes of this meal, with no duplicates (the zod schema, flagged at `meals.<m>.gamePlan.<g>.when`).
- **Added lines are things you buy.** An option's `add` lines are ingredients bought for this meal (dijon and worcestershire for the veg's pan sauce). What comes out of another dish, like the steak's drippings, isn't an ingredient and isn't added: it's said in the option's note ("cook the veg in the steak pan with the drippings"). So every added line goes on the shopping list, with no "not bought" flag. The `add` list's hint says so.
- **Added lines aren't level-tagged.** The brief's adjustments are level-independent, and tags on added lines would need a second matching rule for the meal's level words. Tags can be added later as an optional `levels` field without reshaping anything (Open Questions).
- **A recipe's steps get nothing.** The only per-meal change to how a dish is cooked is the note, and timing across dishes is the game plan's. Step positions are fragile and steps have no ids (`add-recipe-site` Decision 4).

### 3. Skips are `recipe/ingredient` tokens, edited as a list of selects

A skip is stored as `{ ingredient: "seared-mixed-veg/olive-oil" }`: the recipe slug and the ingredient id joined by `/`, which can't appear in either (both are lowercase words and dashes), next to `:` already used by level tokens.

- **Choices come from current content.** The manifest lists every ingredient of every recipe, sorted by recipe name then ingredient order, labelled "Seared mixed veg: olive oil", with a first option `""` labelled "Pick an ingredient". The site can't narrow the list to the option's own recipe, because choices can't depend on another field of the item (the manifest is per section). So the field's hint says "Only ingredients of this dish's recipe count", and the save is the check: a skip whose recipe part isn't the option's recipe, or whose ingredient doesn't exist, is flagged at `meals.<m>.slots.<s>.options.<o>.skip.<k>.ingredient`.
- **Why a list of selects and not a `multiselect`.** A `multiselect` renders one checkbox per option, and with every ingredient of every recipe that's hundreds of checkboxes, rendered expanded for every option of every slot of every meal (the admin doesn't collapse list items). At 50 recipes of about 12 lines, Steak night's 7 options alone would render over 4,000 checkboxes. A `select` is one control per skip, keyboard type-ahead finds "Seared…", and options rarely skip more than two lines. The stored shape gets a wrapper object, which is the cost.
- **Pairings, clashes and game-plan tags do use `multiselect`**, with every recipe as an option (labelled by name): tens of checkboxes, not hundreds, usually several values each, and a plain `string[]` stored. The same "options of this meal" rule (for pairings and clashes, in other slots) is enforced on save.
- **Alternatives:**
    - A contract addition for dependent choices (options filtered by a sibling field's value). The right editor, but a contract change in three repos for one field. Revisit if the skip list gets painful.
    - `strings` of free-text tokens. No choices at all; typos found only on save.
    - Matching skips by ingredient text. Breaks on the first rewording, which is why ids exist.

### 4. Cross-section checks grow a meals pass

`checkContent({ site, categories, scales, recipes, meals })` gains checks in both directions, in the same transaction and lock as today:

- **From meals:** every category exists; every option's recipe exists; every skip's recipe is its option's recipe and its ingredient exists there. Errors are flagged at the meal's field paths.
- **Into meals:** a recipes save or restore that removes a recipe a meal uses, changes its slug, or removes or changes the id of a skipped ingredient is refused, with a message naming the meals ("seared-mixed-veg/olive-oil is still skipped by Steak night") and a field error on the recipe's `ingredients` list or slug. A categories save that removes a category a meal uses is refused the same way.
- **Within one meal** (the zod schema, no other section needed): slot ids unique, one default per slot, a recipe once per meal, pairings and clashes only to options in other slots, never both, game-plan tags only to options of this meal with no duplicates, no duplicate skips, added-line ids unique, quantity rules, hands-on not above total, total and hands-on set together or not at all, spots and the photo's focal point as valid points.
- **Scales aren't involved.** Meals never name a level, so a scales save needs no meals check; a meal's dish page takes its level words from the dishes.
- **Lenient reads**, as for recipes: if stored content is somehow inconsistent, the page drops options whose recipe is missing, slots left with no options, skips of unknown ingredients, and game-plan steps whose tags name only dropped options, rather than failing.
- **Warnings, not checks:** `warnContent` (`add-recipe-site` Decision 6c) gains the spot-distance warning (Decision 11). It never refuses a save.

### 5. The plate, the address and the dish page

- **One pure `resolvePlate(meal, picks)`** returns the picked recipe per slot: an address pick wins if its recipe is an option in some slot of this meal; otherwise the default. If two picks land in one slot, the first wins.
- **The address** is `/meals/steak-night?with=steamed-rice,gochujang-glaze&richness=fat-ass&serves=4`. `with` lists only picks that differ from the default, so the default plate has a bare address. Because a recipe appears once per meal, each slug says which slot it's for. Scale keys and `serves` are the recipe's dish page's, so the same level words work on both. `with` is one of `add-recipe-site`'s reserved address words, so no scale can be called `with`. Unknown values are ignored.
    - **Alternative: one parameter per slot** (`?starch=steamed-rice`, what the prototypes use). Reads well but slot ids would share a namespace with scale ids, needing a cross-section rule between meals and scales.
- **The title** (`mealTitleParts`, next to `add-recipe-site`'s `titleParts`, which it reuses for the levels and servings): the meal's name, then "with" and the short names of the picks that differ from the default, in slot order, joined "a and b" or "a, b and c", then the level words for the plate's scales (Decision 6), then "for N." So the default plate is "Steak night, normal, for 2." and the owner's example is "Steak night with rice and soy-butter sauce, fat-ass, for 4." Naming only changed dishes is round 3's cut that took the default title from four lines to one. Each named dish is a menu button for its slot.
- **The plate line**, one quiet line under the title: "On the plate: steak, rice, seared veg and soy-butter sauce." Every dish, in slot order, by short name; each dish in a slot with alternatives opens the same slot menu as its title word, which is how a default dish (not in the title) is changed without the photo.
- **Swapping is the only mode.** Every way in (a title word, a plate-line word, a spot on the photo, the bar) opens the one slot menu, and every one drives the same `picks` state, so they can't disagree about the plate or the address. The separate swap and build modes of the first meal prototypes are dropped: the owner never picked Build, and slot menus with paired options first give its benefit (suggestions based on the other picks on the plate) in place.
- **Rendering** follows recipes' dish pages (`add-recipe-site` Decision 7): the server page reads `meals`, `recipes`, `categories` and `scales`, and passes the client dish view the meal, every recipe any of its options uses (all options, not only defaults, so swaps need no fetch, including their photos and focal points) and their scales. The first render is the default plate at default levels and the meal's serves, so the prerendered HTML is the no-JavaScript page; after hydration it applies `location.search` and keeps it in sync with `history.replaceState`. `generateStaticParams` lists meal slugs with the reserved `_` fallback.
- **Sharing the dish components.** `DishView` is written for one recipe, so extract what both pages need (the word button, the menus' wiring, the bar, the line lists) rather than copying it. Read and write the address with `browser.ts`'s `useSearch` and `replaceSearch`. `TitleSentence` and `wordKey` take only level and servings parts today and need the `dish` kind.
- **Menu keys.** Slot ids and scale ids are separate namespaces that can collide (a scale could be called `sauce`), and `serves` is a menu key too, so a slot menu's key and element id are prefixed (like `slot:sauce`).
- **Focus after a pick.** A pick can remove the control that opened the menu: a title or bar dish word returning to its default leaves the sentence, and the nudge changes or goes. Words are keyed by slot or scale, not by position in the sentence. When the invoker is gone after the pick, focus moves (without scrolling) to that slot's word in the plate line, or, from the bar, to the bar's first control. A spot and a plate-line word stay, and keep focus.
- **Only the reader's picks animate.** Applying a shared address after hydration shows its insets in place.
- **Added lines and recipe lines have separate id spaces** (a meal can add `dijon` to a recipe that has a `dijon` line), so list keys include which kind a line is.
- **No JavaScript:** the title is a plain sentence, the photo has no spots, and each slot lists its alternatives as plain links to their recipes' dish pages, since the address is only read in the browser.
- **Layout** is the dish page's (`add-recipe-site` Decision 10): the muted line, title, plate line, nudge; the photo beside them on wide screens and under them on phones; then the story, details, the game plan (its steps for the current picks), the stacked dishes and the shopping list, all in the flow with no panels. As on a recipe's page, the muted line holds the main category's link, total time and cost, and the details line holds hands-on time, travelling well and how long it holds. When the title scrolls away the bar carries the meal's sentence, including its dish words.
- **Dish order** is slot order. Each dish shows its slot name, its recipe's name linking to `/recipes/<slug>` with the current levels for the scales it uses, its level notes, ingredients and steps. Its story and photo stay on its own dish page, so the meal page doesn't read as five blog posts stacked. Dishes are separated by space and a hairline, not tiles; "In Steak night:" is plain text.
- **Accessibility:** every dish word, spot and level word is the dish page's menu button. Skipped lines use `<del>` plus visually hidden "skipped in Steak night"; added lines `<ins>` plus "added for Steak night"; a polite live region announces plate, level and servings changes.

### 6. Pairings, nudges, clashes and level words

- **Pairings and clashes are two-way (the owner's call).** `pairsWith` is stored on one side, and `pairedWith(a)` is every option `a` lists plus every option that lists `a`; `clashesWith` and `clashedWith(a)` work the same way. The owner writes a pairing once ("rice ↔ soy-butter pan sauce"), on whichever option it occurs to them, and it recommends in both directions. Slot order plays no part: every slot's pick re-ranks every other slot's menu, so picking gochujang glaze puts rice first in the starch menu just as picking rice puts the glaze first in the sauce menu.
    - **Why:** a meal has no fixed cooking order for choices; readers start from whichever dish they care about, and a one-way rule (earlier slots steer later ones, as the first meal prototype assumed) would make a pairing invisible from one side.
- **Order in a slot menu:** options paired with any current pick in another slot come first, in the owner's order, each labelled with the pick(s) it goes with ("goes with rice"); then the rest, in the owner's order. An option that clashes with a current pick in another slot carries a soft muted label ("doesn't really work with mash"). Nothing is hidden or disabled.
- **Nudge:** a slot qualifies when another slot's pick has pairings into it and its own pick isn't one of them. For the first qualifying slot in slot order (so the page shows at most one nudge, the same for the same plate however it was reached), one plain sentence under the plate line names the other pick and the options it pairs with in this slot: "Going with rice? Try soy-butter sauce or gochujang glaze for the sauce instead." or, the other way round, "Going with gochujang glaze? Try rice for the starch instead.", the suggested options as one-tap picks inside the sentence. No box and no chips (round 3 cut the boxed nudge as "a second hero"). One small accent dot marks the word and the spot the nudge is about. It never changes a pick by itself. Focus after a one-tap pick follows Decision 5.
- **Clash line:** for each pair of current picks marked as clashing, whichever side it was written on, one short muted line naming both. Never a block.
- **Level words:** the scales used by the dishes on the current plate, deduplicated, ordered by the scales section (a recipe's dish page uses the recipe's order, but a plate has no single recipe to take an order from). The chosen level per scale lives in state keyed by scale id, so it survives the word disappearing on a swap and coming back. A level applies to every dish using that scale; matching, notes and overrides are change 1's `lineShown`, `levelNotes` and `resolveDetails`, unchanged. Each level menu shows, under each level, the notes of the plate's dishes for it, each led by the dish's short name when more than one dish has one.

### 7. Adjustments, servings, shopping list and details

- **`dishLines(recipe, option, levels, ratio)`** returns the shown lines (via `lineShown`), each marked skipped if its id is skipped, followed by the added lines, all quantities multiplied by `ratio`. Skipped lines stay in the dish's list and are dropped from the shopping list.
- **Servings:** the title's servings word, from 1 to four times the meal's serves. A dish's ratio is the chosen servings divided by its recipe's own serves, through change 1's `scaleQuantity` and `formatQuantity`.
- **Shopping list:** over every dish's non-skipped lines, group by item text normalized (trimmed, lowercased, spaces collapsed), then within an item by unit as written (lowercased, `""` for none). Quantities in one unit are added, ranges adding their low and high ends separately (a fixed amount adds to both). An item with several units shows them side by side ("2 tbsp + 100 g"). Lines with no quantity add no amount; an item with no amounts at all shows its name only. Entries keep the order of first appearance (slot order, then line order). Notes like "patted dry" are left off.
    - **Why item text, not ingredient ids:** ids are per recipe and fixed at creation, so they can say `oil` in one recipe and `olive-oil` in another for the same line text, while the reader merges what they read. A wording mismatch ("olive oil" and "extra virgin olive oil") leaves two entries, which is safe; merging different things is not.
- **Details, `mealDetails(meal, plate, chosen, dishes)`:** each dish's details after its level overrides, then serves = the smallest, total = the sum, hands-on = the sum (the owner's call: add everything), cost = the highest tier, travels well = all do, holds = the shortest. Any dish blank makes that detail blank, so total and hands-on can be blank independently. Owner values replace the worked-out ones for every plate. The owner's total and hands-on are a pair, both set or both blank (the schema refuses one alone, flagging the blank one), so an owner time is never shown beside a worked-out one. Recipes are unchanged: they keep their own total and hands-on fields.
    - **Alternatives for time:** the longer of the longest dish and the hands-on sum (the earlier rule here), which allows for dishes waiting in parallel, or asking for hands-on and hands-off times and totalling them. The owner chose plain sums on the existing total and hands-on fields. A sum overstates a meal where the mash boils while the steak sears; the owner sets both times when it matters.
    - **Alternative for owner times:** allowing one alone and capping or hiding the other. Rejected: it needs a rule for which value gives way, and the pair needs none.
    - **Alternative for cost:** adding tiers (three $ dishes make $$$) has no real meaning on a three-step scale; highest tier is predictable. The owner overrides.
- **Search reads the default plate.** `add-prompt-search` gets a meal's details as `mealDetails(meal, defaultPlate(meal), chosen, dishes)` for each level combination it tries; cards and link previews use the default levels. It passes each dish's effective details (owner value, else a current estimate), so "blank" here means blank after estimates, and a meal value worked out from an estimate is marked as one.

### 8. "Part of" and browsing

- **"Part of":** recipes' dish pages also read `meals`; a recipe lists every meal with an option for it, in meals-section order, linking to `/meals/<slug>`, plus `?with=<recipe>` when it isn't that slot's default. Uncategorized meals are listed too, since the link is the way to reach them. It's one quiet line under the story, as in the prototype; the server page works it out and passes it to the dish view. Because a recipe's dish page composes the cached `meals` getter, a meals save's `revalidateTag('content:meals', { expire: 0 })` refreshes those pages with no extra wiring.
- **Browsing:** `/recipes` and the category pages read `meals` too. In each category, meals come right after its header and before its recipes (they're the bigger thing to cook and there are few of them), in meals-section order; on `/recipes` each meal shows once, under its main category, like recipes. A category gets a chip if it has a recipe or a meal, and a header on `/recipes` if it is the main category of one; a category with only a meal lists it instead of saying it's empty. The meal card is the recipe card with the meal's own photo, a "meal" marker and the default plate's dish names, its time and cost from `mealDetails` at the meal's default levels (not `{}`, which would skip a default level's override); cards stay one component with a `kind`.
- **Home page:** `redesign-home-page`'s "browse by vibe" sheet counts "everything listed", so its tiles count meals, a meal-only category gets a tile, and a tile may use a meal's photo. "Top picks" and the results while typing stay recipes only (`todaysPicks` uses `gallery()`, so it must not start returning meals). Meals are searchable once `add-prompt-search` 6.1 indexes them.
- **Delta handling:** these extend `browsing`, `dish-page` and `content-api`, which only exist in `add-recipe-site` so far, so they're written as ADDED requirements. Everything a meal's dish page does on top of a recipe's, and the "Part of" links, are ADDED requirements in `dish-page`; there's no separate meal page capability. Change 1's scenarios are worded so they stay true with meals (an "Empty category" is one with nothing listed; the unknown-section example is `drafts`; the manifest scenario names its four sections rather than counting them).

### 9. The meals editing layout

Built per request in `src/content/editor-layout.ts`, next to the recipes layout:

- A `list` of meals (item "Meal", summary `{name}`): `name` text, `slug` from `name`, `story` multiline text, a "Photo" `group` exactly like a recipe's (`upload`, `alt` text and the `point` field `focus`; `add-recipe-site` Decision 11), hinted "the plate as you make it", `category` select (with "None: hidden from browsing"), `alsoIn` multiselect of categories, a `details` group (`serves` optional number hinted "blank: worked out from the dishes"; `totalMinutes` and `handsOnMinutes` optional numbers hinted "Minutes. Set both times or neither. blank: added up from the dishes"; and a `cost` select whose first option `""` is "Work it out from the dishes"), and `gamePlan`: a `list` (item "Step", summary `{text}`) of `text` and a `when` multiselect of every recipe by name, hinted "show this step only when one of these is picked; none ticked: always shown".
- `slots`: a `list` (item "Slot", summary `{name}`) of `name` text, `id` slug from `name`, a `point` field `spot` labelled "Spot on the photo" with `image: "photo.src"` (the meal's photo, found on the enclosing meal; hinted "click where this dish sits on the meal's photo; blank: no spot"), a `smallInset` checkbox labelled "Small inset" (hinted "for a sauce or anything small on the plate: its swapped photo shows smaller"), and `options`: a `list` (item "Option", summary `{recipe}`) of a `recipe` select (every recipe by name, first option "Pick a recipe"), a `default` checkbox, a multiline optional `note` ("In this meal"), `skip` (Decision 3), `add` (a list mirroring a recipe's ingredient lines without `levels`, hinted "things you buy for this meal, like dijon; pan drippings go in the note"), and `pairsWith` / `clashesWith` multiselects of every recipe.
- Field errors and warnings come back at the paths the admin already maps, like `meals.0.slots.2.options.0.skip.0.ingredient`, `meals.0.slots.1.spot.x` or `meals.0.gamePlan.1.when`.
- **The recipes layout gains one field,** `short` text after `name`, hinted "how a meal says it in a sentence, like rice; blank: the name".
- **No contract change of its own.** Every new field is a kind v1 has or one `add-recipe-site`'s rollout adds (`multiselect`, `point`), and the spot warning uses its save warnings. The focal point and spots are clicked on the photo, not typed as numbers (the owner's call).

### 10. Fixtures

Add to `src/content/seed/`: restaurant mash (Richness, with Fat-ass butter lines), seared mixed veg (with an `olive-oil` line), dijon-worcestershire pan sauce, soy-butter pan sauce, gochujang glaze (Heat), and Steak night: main = pan-seared steak (fixed); starch = restaurant mash* · plain steamed rice; veg = seared mixed veg* (skips `olive-oil`, adds dijon and worcestershire, with the note that cooks it in the steak pan with the drippings); sauce = dijon-worcestershire pan sauce* · soy-butter pan sauce · gochujang glaze; rice pairs with soy-butter and gochujang (written on the rice); mash clashes with gochujang (written on the mash); a five-step game plan: "start the mash" (tagged with the mash), "start the rice, 25 min before the steak" (tagged with the rice), "sear the steak", "veg goes in the steak pan while it rests", "sauce last, plate it all"; the bougie category. Steak and mash share Richness and the glaze brings Heat, so the fixtures exercise a shared level word, a level word appearing, merging butter, a dish without a time, pairings and a clash seen from both sides, tagged game-plan steps and every adjustment.

- **Photos:** every new fixture recipe gets its stand-in from `prototypes/dish-plate/assets/photos/` (mash, seared veg, dijon sauce, soy-butter sauce, gochujang glaze) with focal points as in the prototype, copied to `public/fixtures/` with their credits, and Steak night gets `steak-night.webp` (1600×1067) as its photo with the prototype's spots (main 30/66, starch 41/18, veg 73/42, sauce 20/22). The sauce slot has `smallInset` ticked. The starch and sauce spots are about 21% of the width apart, under the 21.5% their two insets need, so the fixtures exercise the spot warning and inset nudging (Decision 11). Short names: "steak", "mash", "rice", "seared veg", "dijon sauce", "soy-butter sauce", "gochujang glaze".

### 11. The meal's photo is the plate: hotspots and insets

The owner's direction in round 4: "I 100% want a real picture with each dish, but I also want the plate UI where you can pick different components by clicking things on a plate." Of the four ways `prototypes/dish-plate/` tried, the owner picked **Hotspots**.

- **The picture is the meal's own photo**, the plate as the owner made it, shown on the dish page uncropped at its own aspect ratio, so a spot's percentages land where the owner measured them. Its pixel size, as displayed (after EXIF orientation, which `next/image` applies), comes from `photoSize(src)`, which reads the image header; that gives `next/image` its width and height with no layout shift. With Cache Components, the page calls it only through a `'use cache'` function: an async file read or `fetch` outside one is uncached data that breaks prerendering, and awaiting a promise created outside the cache scope hangs the build. A size that can't be read isn't cached for good; the photo then shows at its natural ratio and insets are placed as for 3:2. Cards and the bar's thumbnail crop it by its focal point like any photo.
- **Spots.** One `button` per slot with a spot, absolutely placed at `left: x%; top: y%` over the photo: a quiet white ring, its label ("mash") hidden until hover, focus or open (and always shown under an inset, as in the prototype), and the accent dot when the nudge is about it. A spot opens its slot's menu, anchored to it (a bottom sheet on phones). A fixed slot's spot opens the first scale its dish uses (the steak opens Richness), and is a plain marker, not a control, when the dish uses none. Its accessible name is "Mash, starch: Restaurant mash (in the photo). Change", or "(not in the photo, shown on top)" once swapped; a fixed slot's spot that opens a scale says so ("Steak, main: Pan-seared steak. Change richness"). One quiet line under the photo ("Tap a spot on the photo to swap that dish.") goes away after the first swap.
- **Insets.** When a slot's pick isn't its default, a round inset of the picked recipe's photo sits on that slot's spot, cropped by `object-position` at its focal point. An inset is 23% of the photo's width across, or 18% in a slot with `smallInset` ticked (both the prototype's sizes; it sized sauces by a slot role, which Hotspots doesn't store, so the owner ticks a box instead). `plateSpots` gives each spot its diameter and the page passes it to `placeInsets`. Sizes are fractions of the photo's width, so insets keep their proportions at every screen width. A default pick shows the photo untouched, and swapping back removes the inset. The swap is the hero moment: the inset scales from 0.9 and un-blurs into place over 260 ms with a strong ease-out (a 160 ms crossfade with reduced motion), animating only transform, opacity and filter.
- **Levels never change a picture.** There's one photo per recipe and one per meal, not one per level, so Fat-ass steak night looks like Normal steak night. The title says what changed.
- **A single recipe** shows its photo with no spots (`add-recipe-site`).
- **Overlapping insets: warned in the admin, nudged apart on the page (the owner's call, both).**
    - **Distance.** Spots are compared on the photo itself: across in percent of the photo's width, down converted to the same unit through the photo's proportions (from `photoSize`; 3:2 if the size can't be read). Steak night's starch (41/18) and sauce (20/22) on its 1600×1067 photo are about 21% of the width apart.
    - **(A) The admin warns.** `warnContent` returns a warning for each pair of spots on one meal closer than the page needs to leave both insets in place: the two slots' radii plus the 1% gap, the same test `placeInsets` uses (24% of the width for two full insets, 21.5% for one small, 19% for two small). It's flagged at the later slot's `spot`: "Close to the starch spot: if both are swapped, the page moves this inset aside." The save goes through either way: overlap is handled on the page, the warning just tells the owner where it will happen, and a spot that's close on purpose stays where they put it.
    - **(B) The page nudges.** `placeInsets(spots, aspect)`, pure, places the current insets in units of the photo's width, so the result is the same at every screen width. Insets are placed in slot order; each starts centred on its spot, moved inward just enough to sit wholly inside the photo. Two insets overlap when their centres are closer than the sum of their radii plus a gap of 1% of the width. An inset that would overlap one already placed is moved to the first free candidate: at distances of ¼, ½, ¾ … up to 2 of its diameters from its spot, and at each distance 12 directions 30° apart, starting with the direction pointing away from the centre of the first placed inset it overlaps (straight down if they share a centre) and alternating clockwise and counter-clockwise from there. A candidate is free when the inset sits wholly inside the photo and overlaps nothing placed. If no candidate is free, the one with the least total overlap wins, the earlier on ties. Placement depends only on which slots are swapped, their spots and the photo's proportions, so the same plate looks the same however it was reached, including from a shared address.
    - **The leader line.** An inset placed more than a quarter of its diameter from its spot gets a thin line (1 px, white with the ring's shadow) from its spot to the inset's edge, and the spot's ring stays visible as a small dot. The moved inset is part of its spot's button, so tapping the inset or the dot opens the slot's menu, and the spot's accessible name doesn't change.
    - **Motion.** When a swap moves another inset, that inset glides to its new place over 220 ms with the same ease-out, animating only transform; with reduced motion it appears in place with the existing crossfade.
    - **Alternatives:** one size for every inset (rejected by the owner, who wants sauces smaller); shrinking insets as more are shown (small insets stop reading as food on a phone); a row of small photos under the picture past two swaps (a second picture and a second control surface, which round 4 rejected in Photo first); warning only, or nudging only (the owner wants the heads-up and a page that never overlaps).
- **Admin and data cost** (the prototype README's table): an `upload` and alt text per recipe and per meal, an optional focal point per photo, and an optional spot per slot of every meal, each a click on the photo (`point`, `add-recipe-site` Decision 6b). The schema checks the points on save. Spots have to be re-clicked when the meal's photo is re-shot.
- **Known limit, recorded rather than solved:** **the photo stops being true after a swap.** Insets say what's different, but the plate under them is still the default plate. With three or four swaps, nudged insets cover more of it.
- **Alternatives (the other round 4 variants):**
    - **Round plate**, the prototype's recommendation: a plate assembled from each dish's cropped photo, placed by a `role` per slot (main, side, sauce). No spots to place and it scales to any slot count, but it reads as a collage of photo stickers, and the owner's own photo of the plate becomes secondary.
    - **Tray**: compartments with the photos mostly whole. Forgiving of phone photos, but a grid of thumbnails more than a plate.
    - **Photo first**: the owner's photo until the first swap, then the assembled plate, with a second row of dish controls under it. Two pictures and two control surfaces.
    - **A drawn plate that redraws** (rounds 1 and 2): dropped in round 3, because it needs art per recipe per level.

### 12. Testing

- **Vitest:** meal schema acceptance and rejection (every rejecting scenario in `meal-content`, including photo, spots, game-plan tags and short names); the spot warning (Steak night's starch and sauce warned, far-apart spots not, a missing photo size read as 3:2, the threshold for full and small insets); `placeInsets` (no overlap, slot order kept, inside the photo, the leader threshold, the same result whatever order the swaps were made in); `planSteps` (untagged always, tagged by pick, numbering); `checkContent` in both directions, including restores; `resolvePlate` (defaults, valid picks, unknown and duplicate picks); `mealTitleParts` (default plate, the owner's example, Heat appearing, short names and their fallback); pairing order, clash labels, nudges and clash lines in both directions (the later slot re-ranking the earlier one, a pairing or clash written on either side); the level-word set and kept levels; which spots are controls and which show insets; `dishLines` (skip at a level where the line is hidden, adds scaled); the shopping list (same unit summed, ranges, mixed units, no quantity, order); `mealDetails` (each rule, sums, blanks, owner values, one owner time alone refused); the meals layout's choices against fixtures; every fixture meal passes the schema and `checkContent`; every plate of every fixture meal at every level combination shows at least one line per dish.
- **Playwright + axe:** the default plate and its title; swapping from a title word, a plate-line word, a spot and the bar; menu order and labels; the nudge sentence; the clash line; shared Richness and Heat appearing in the title; insets appearing on a swap and going on swap back, and not changing with levels; the rice and gochujang insets nudged apart with a leader line, at 1440×900 and 390×844, and placed without gliding under reduced motion; the game plan following the starch; adjustments, shopping list, servings, shared address with insets and bad values, no-JavaScript page, not-found; "Part of" links (including the `?with=` one); meals on `/recipes`, category pages and the vibe sheet; focus after a pick removes its word; keyboard-only spot menus; axe on Steak night at default and on a rice plate at Fat-ass with a menu open and the bar showing, at 1440×900 and 390×844; a signed save of Steak night's story through the API shows on the next load.

## Risks / Trade-offs

- [The skip dropdown lists every ingredient of every recipe] → Sorted by recipe with "Recipe: item" labels, so type-ahead finds the dish; wrong-recipe picks are flagged on save. A dependent-choices contract addition is the fix if it gets painful (Decision 3).
- [Owners can't remove an ingredient without first editing every meal that skips it] → Intended: the refusal names the meals, and the alternative is a broken page. Rewording keeps the id, so only real removals hit this.
- [Every meal's and recipe's dish page now depends on the meals section] → One more cached getter per page, and one tag invalidated on meals saves. Recipe saves already invalidate everything that reads recipes.
- [The meal view gets every option's full recipe] → A meal has a handful of options, each a few KB; well within a page payload. Revisit only if meals get dozens of options.
- [Worked-out total time is the dishes' totals added up, more than a meal takes when dishes wait in parallel] → Accepted by the owner; they set both times on a meal where it matters, and `mealDetails` is one function if the rule changes.
- [Shopping list doesn't merge differently worded items] → Safer than merging wrong things; the owner can word shared ingredients the same.
- [Insets crowd the photo after several swaps] → Overlap is prevented (nudged apart, with a leader line) and close spots are warned about in the admin (Decision 11); crowding with three or four swaps is the known cost of Hotspots, accepted by the owner. Defaults (the common case) show the photo untouched; the title and plate line always say exactly what's on the plate.
- [A nudged inset sits away from its dish] → The leader line ties it to its spot, the dot stays on the dish, and the earliest slot always keeps its place.
- [Spots drift when the meal's photo is re-shot] → The owner re-clicks each slot's spot on the new photo; a slot without a spot still works from the title.
- [The page fetches each meal photo's header once to size it] → Cached forever per immutable upload path; one tiny read per photo, ever.
- [Pairing labels and nudges could crowd small screens] → Settled in the prototypes: labels live inside the menus, and the nudge is one plain sentence with no box.

## Migration Plan

1. **Ship on fixtures:** with `add-recipe-site` applied, land the schema, checks, layout, pages and fixtures; tests and previews run on fixtures.
2. **Create the section in production:** `pnpm db:seed --init meals` creates the `meals` section as `[]` only if it doesn't exist, and never touches the other sections (seeding fixture meals into production would point at fixture recipes the owner may have edited). Until then, the `meals` getter treats a missing section as an empty list, so the release can go out before the init.
3. **Release and verify:** the admin shows a fifth section with no admin change; the owner creates Steak night with its photo, clicks each slot's spot on it, sees the closeness warning for the starch and sauce, sees it in the bougie category, on its dish page with the spots on the right dishes, and as "Part of" on steak; then tries to remove the veg's olive oil and sees it refused.
4. **Rollback:** revert the release. The `meals` row stays in the database unused, and the previous release answers it as an unknown section. Recipes saved meanwhile are untouched by meals, so nothing needs restoring.

## Open Questions

Still open:

- **Shopping list shape.** The first meal prototype grouped by aisle, put staples in a "probably already have" line, and merged tsp/tbsp/cup. This design has none of these (no aisle or staple field, and merging units is conversion). Each would be an additive field or rule.
- **Optional slots** ("no sauce tonight"). Additive later: a slot-level "can be left out" checkbox and a `none` pick in the address.
- **Level-tagged added lines,** for an adjustment that only applies at Fat-ass. Additive: an optional `levels` multiselect on added lines using the same matching.
- **Same recipe twice in a meal.** Refused for now; would need option ids and change the address format.
- **Meals before recipes in a category.** A guess at what reads best; easy to flip after seeing it with real content.
- **Cost rule** (Decision 7) and the default meal serves as the smallest dish's. The owner can override per meal now; the rules can change in one function.

Resolved in the prototype rounds:

- **Which layout ships:** no separate meal page. A meal is a dish page (Decision 5) whose title names only the changed dishes, with the plate line, slot menus and the bar. Swap and Build as separate modes are dropped, so there's no build requirement.
- **The plate:** the meal's own photo with hotspots and insets (Decision 11). The drawn plate is gone.
- **The nudge and clash warning:** one plain sentence and one muted line, no box (Decision 6).
- **Showing which dishes use each shopping list item:** no. Round 3 cut the source lines, since the stacked dishes already show where things go.

Resolved by the owner:

- **Overlapping insets:** both a warning in the admin when two spots are so close that an inset would be moved, and insets nudged apart on the page with a leader line (Decision 11).
- **Inset size:** a "small inset" checkbox per slot (Decisions 9 and 11).
- **Meal times:** total and hands-on for both recipes and meals; a meal's are its dishes' added up, and the owner sets both or neither (Decision 7).
- **Meals in "browse by vibe":** counted (Decision 8).
- **Entering spots and focal points:** a click on the photo in the admin, through `add-recipe-site`'s `point` kind (Decisions 2 and 9).
- **Pairing direction:** two-way, for pairings and clashes alike; any slot's pick re-ranks the others (Decision 6).
- **Swap-specific timing:** game-plan steps tagged with options (Decision 2), not a note attached to a step.
- **Added lines that aren't bought:** there are none. Steak drippings aren't an ingredient; they're in the veg's note, and added lines are only what's bought (Decision 2).
