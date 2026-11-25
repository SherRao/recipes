# Spec Delta

## Purpose

Shows one meal the way the owner would cook it: a plate of dishes the reader can keep as suggested or change slot by slot, with every dish's recipe adjusted for the meal, one set of scale toggles and servings for the whole plate, a combined shopping list and the owner's game plan.

## ADDED Requirements

### Requirement: Every meal has a page

Each meal SHALL have a page at `/meals/<slug>`, whether or not it has a category. A slug that isn't a meal SHALL be answered as not found.

#### Scenario: Opening Steak night

- **WHEN** a reader opens `/meals/steak-night`
- **THEN** they see the Steak night meal

#### Scenario: Unknown meal

- **WHEN** a reader opens `/meals/does-not-exist`
- **THEN** they get the site's not-found page

### Requirement: The page opens on the default plate

The page SHALL show the meal's name, story, photo with alt text if it has one, details, a link to its main category if it has one, and its game plan, and SHALL start with every slot set to its default option.

#### Scenario: Opening Steak night

- **WHEN** a reader opens Steak night
- **THEN** the plate is pan-seared steak, restaurant mash, seared mixed veg and dijon-worcestershire pan sauce, and the story, details and game plan are shown

### Requirement: Readers can swap any slot

The reader SHALL be able to change the pick of any slot that has alternatives, in any order, without reloading the page and without changing the picks in other slots. A fixed slot SHALL offer no choice.

#### Scenario: Rice instead of mash

- **WHEN** a reader swaps Steak night's starch to plain steamed rice
- **THEN** the plate shows steamed rice in place of mash, and the steak, veg and sauce stay as they were

#### Scenario: Fixed main

- **WHEN** a reader looks at Steak night's main slot
- **THEN** it shows pan-seared steak with nothing to swap

### Requirement: Readers can build the plate slot by slot

The reader SHALL be able to build the plate by going through the slots in the meal's order and choosing one option in each, seeing suggestions based on the picks so far. Building SHALL end on the same plate, page and address as swapping to the same picks.

#### Scenario: Building a rice plate

- **WHEN** a reader builds Steak night, keeps the steak, picks steamed rice, keeps the veg, and reaches the sauce slot
- **THEN** soy-butter pan sauce and gochujang glaze are suggested first as going with rice, and after picking one the plate and address match swapping to the same picks

### Requirement: Paired options are suggested first

When a pick on the plate pairs with options in another slot, that slot SHALL list those options first, each labelled with the pick it goes with, and then the rest in the owner's order. Every option SHALL stay pickable. Pairings SHALL work in both directions.

#### Scenario: Sauces for rice

- **WHEN** the starch is steamed rice
- **THEN** the sauce slot lists soy-butter pan sauce and gochujang glaze first, each labelled "goes with rice" or similar, followed by dijon-worcestershire pan sauce, which can still be picked

#### Scenario: Pairing seen from the other side

- **WHEN** the sauce is gochujang glaze and the reader looks at the starch slot
- **THEN** steamed rice is listed first and labelled as going with gochujang glaze

### Requirement: The page nudges toward better pairings

When a slot's current pick doesn't pair with a pick in another slot that has pairings into this slot, the page SHALL show a nudge naming that pick and the options that go with it, such as "Going with rice? Try these instead". The nudge SHALL NOT change any pick by itself.

#### Scenario: Rice with the dijon sauce

- **WHEN** the starch is steamed rice and the sauce is still dijon-worcestershire pan sauce
- **THEN** the sauce slot shows a nudge to try soy-butter pan sauce or gochujang glaze, and the dijon sauce stays picked until the reader changes it

### Requirement: Clashing picks get a soft warning

When two picks on the plate are marked as not really working together, the page SHALL show a short warning naming both. It SHALL NOT prevent the plate, hide either option or change any pick.

#### Scenario: Mash with gochujang glaze

- **WHEN** a reader picks gochujang glaze while the starch is restaurant mash
- **THEN** the page warns that mash and gochujang glaze don't really work together, and both stay on the plate

### Requirement: One toggle per scale on the plate

The page SHALL show one toggle for each scale used by at least one dish on the current plate, once each, in the order of the scales section, starting at the scale's default. Toggles SHALL follow the plate as picks change, and a level the reader chose SHALL be kept if its toggle goes away and comes back.

#### Scenario: Gochujang glaze brings in Heat

- **WHEN** Steak night's default plate uses only Richness, and the reader picks gochujang glaze, which uses Heat
- **THEN** a Heat toggle set to Mild appears after the Richness toggle

#### Scenario: Plate with no scales

- **WHEN** every dish on a meal's plate uses no scales
- **THEN** no toggles are shown

### Requirement: A shared scale sets every dish that uses it

Choosing a level SHALL apply it to every dish on the plate that uses that scale at once. A dish that doesn't use the scale SHALL be unaffected, and each dish SHALL show the lines, notes and overrides for its chosen levels exactly as on its own page.

#### Scenario: Fat-ass steak night

- **WHEN** steak and restaurant mash both use Richness and the reader sets Richness to Fat-ass
- **THEN** steak shows the bone-in ribeye and butter baste lines, mash shows its Fat-ass lines, both show their Fat-ass notes, and the veg is unchanged

### Requirement: Each dish shows its recipe adjusted for the meal

The page SHALL show each dish on the plate in slot order with its slot's name, its recipe's name linking to that recipe's page at the chosen levels, its ingredient lines and its numbered step lines for the chosen levels, with the meal's adjustments applied. Steps SHALL be shown exactly as in the recipe.

#### Scenario: Veg in Steak night

- **WHEN** a reader looks at the veg on Steak night's default plate
- **THEN** they see "Veg", "Seared mixed veg" linking to its recipe, its ingredients with the adjustments, and its steps as written in the recipe

### Requirement: Skipped ingredients are struck through

An ingredient the meal skips SHALL stay in the dish's list, struck through and marked as skipped for the meal in a way screen readers announce, and SHALL be left out of the shopping list. An ingredient not shown at the chosen levels SHALL stay hidden whether skipped or not.

#### Scenario: Olive oil skipped

- **WHEN** a reader looks at the veg on Steak night
- **THEN** the olive oil line is struck through and announced as skipped in Steak night, and olive oil isn't in the shopping list for the veg

### Requirement: Added ingredients are marked

Ingredients the meal adds to a dish SHALL be listed with that dish's ingredients, after its own lines, marked as added for the meal in a way screen readers announce, at every level, and SHALL be included in the shopping list.

#### Scenario: Drippings, dijon and worcestershire added

- **WHEN** a reader looks at the veg on Steak night
- **THEN** "steak drippings, from the pan", "1 tsp dijon" and "1 tsp worcestershire" are listed after the veg's own ingredients, each marked as added for Steak night

### Requirement: The meal's note is shown with its dish

When the picked option has a note, the page SHALL show it with that dish, introduced with the meal's name, such as "In Steak night: …".

#### Scenario: Veg note

- **WHEN** a reader looks at the veg on Steak night
- **THEN** they see "In Steak night: once the steak is resting, cook the veg in the same pan with the drippings, then deglaze with the dijon and worcestershire for a pan sauce"

#### Scenario: Option with no note

- **WHEN** the picked option has no note
- **THEN** no "In Steak night" note is shown for that dish

### Requirement: One servings scaler for the whole meal

The page SHALL offer one servings scaler, a whole number from 1 up to four times the meal's serves, starting at the meal's serves. Each dish's quantities, including its added lines, SHALL be multiplied by the chosen servings divided by that dish's own serves.

#### Scenario: Steak night for four

- **WHEN** Steak night serves 2, steak serves 2 with 2 tbsp oil, mash serves 4 with 1 kg potatoes, and the reader picks 4 servings
- **THEN** steak shows 4 tbsp oil and mash shows 1 kg potatoes

#### Scenario: Steak night for two

- **WHEN** the reader keeps Steak night at 2 servings
- **THEN** mash, which serves 4, shows 500 g of its 1 kg potatoes

### Requirement: The page has a combined shopping list

The page SHALL list what to buy for the whole plate: every ingredient line shown across the dishes, after levels, skips and additions, at the chosen servings. Lines with the same item SHALL be listed once, with quantities in the same unit added up and different units listed side by side.

#### Scenario: Butter across steak and mash

- **WHEN** Richness is Fat-ass, steak shows 4 tbsp butter and mash shows 3 tbsp butter at the chosen servings
- **THEN** the shopping list has one butter entry reading 7 tbsp

#### Scenario: Same item in different units

- **WHEN** one dish shows 2 tbsp butter and another shows 100 g butter
- **THEN** the shopping list has one butter entry with both 2 tbsp and 100 g

#### Scenario: Salt to taste in two dishes

- **WHEN** two dishes each list salt with no quantity
- **THEN** the shopping list lists salt once, with no amount

#### Scenario: List follows the plate

- **WHEN** the reader swaps mash for steamed rice
- **THEN** the shopping list drops the potatoes and adds the rice

### Requirement: The game plan is shown as written

When the meal has a game plan, the page SHALL show its steps numbered, in the owner's order, whatever is picked. A meal without one SHALL show no game plan section.

#### Scenario: Steak night's game plan

- **WHEN** a reader opens Steak night
- **THEN** they see its four game plan steps, numbered, in order

### Requirement: Details follow the plate

The page SHALL show the meal's details for the current plate and levels, using the owner's values where set and worked-out values otherwise, and SHALL leave out any detail that is blank.

#### Scenario: Swapping in a dish with no time

- **WHEN** the reader swaps mash for steamed rice, which has no total time, and the owner hasn't set Steak night's time
- **THEN** the meal's total time is no longer shown

#### Scenario: Fat-ass cost

- **WHEN** the reader sets Richness to Fat-ass and steak's cost goes to $$$
- **THEN** Steak night's cost shows $$$

### Requirement: The chosen plate can be shared

The page's address SHALL reflect every pick that differs from the default, the chosen levels and the servings, and opening that address SHALL show the same plate. Unknown or invalid values in the address SHALL fall back to the defaults.

#### Scenario: Sharing a fat-ass rice plate for four

- **WHEN** a reader picks steamed rice and gochujang glaze, sets Richness to Fat-ass and 4 servings, and shares the address
- **THEN** someone opening it sees that plate at Fat-ass for 4 servings

#### Scenario: Recipe that isn't an option

- **WHEN** someone opens Steak night with an address that picks mapo tofu
- **THEN** mapo tofu is ignored and the default plate is shown

### Requirement: The meal works without JavaScript

Without JavaScript, the page SHALL show the default plate at every scale's default level and the meal's serves, with each dish's adjusted recipe, the shopping list and the game plan, and SHALL list each slot's alternatives as links to their recipe pages.

#### Scenario: Scripts blocked

- **WHEN** a reader opens Steak night with JavaScript off
- **THEN** they see steak, mash, veg and dijon sauce at Normal for 2, the skipped and added veg lines, the shopping list, and links to the steamed rice, soy-butter and gochujang recipes

### Requirement: Meal controls are accessible

Each slot's choices, each scale toggle and the servings scaler SHALL be labelled controls usable with a keyboard alone. Changes to the plate, levels and servings SHALL be announced to screen readers. The page SHALL have no automatically detectable accessibility violations.

#### Scenario: Keyboard only

- **WHEN** a reader moves to the starch slot with the keyboard and picks steamed rice
- **THEN** the plate changes and a screen reader hears that the starch is now steamed rice

#### Scenario: Automated accessibility check

- **WHEN** an automated accessibility checker runs on Steak night's default plate and on a rice plate at Fat-ass
- **THEN** it reports no violations

### Requirement: Meal pages have titles and link previews

Each meal page SHALL have the meal's name as its title, a description taken from the start of its story, and Open Graph tags that use its photo when it has one.

#### Scenario: Sharing Steak night

- **WHEN** Steak night's URL is shared on a platform that reads Open Graph tags
- **THEN** the preview shows "Steak night", the start of its story and its photo
