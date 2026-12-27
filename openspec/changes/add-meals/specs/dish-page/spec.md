# Spec Delta

## ADDED Requirements

### Requirement: Every meal has a dish page

Each meal SHALL have a dish page at `/meals/<slug>`, whether or not it has a category: the same page type as a recipe's, with its sentence title, word menus, bar, photo, story and details, plus the plate. A slug that isn't a meal SHALL be answered as not found.

#### Scenario: Opening Steak night

- **WHEN** a reader opens `/meals/steak-night`
- **THEN** they see Steak night's dish page

#### Scenario: Unknown meal

- **WHEN** a reader opens `/meals/does-not-exist`
- **THEN** they get the site's not-found page

### Requirement: The page opens on the default plate

The page SHALL show the meal's photo with its alt text, its story, its details, a link to its main category if it has one, and its game plan, and SHALL start with every slot set to its default option.

#### Scenario: Opening Steak night

- **WHEN** a reader opens Steak night
- **THEN** the plate is pan-seared steak, restaurant mash, seared mixed veg and dijon-worcestershire pan sauce, and the photo, story, details and game plan are shown

### Requirement: The meal's title names only what changed

A meal's title SHALL be one sentence made of the meal's name, then "with" and the short names of the dishes that differ from the default plate, in slot order, then the chosen level of each scale used on the plate, then the servings, like "Steak night with rice and soy-butter sauce, fat-ass, for 4." A dish on its default pick SHALL NOT be named in the title. Each named dish SHALL be a control that opens its slot's menu.

#### Scenario: Default plate

- **WHEN** a reader opens Steak night, which serves 2
- **THEN** the title reads "Steak night, normal, for 2."

#### Scenario: Rice plate, fat-ass, for four

- **WHEN** the reader picks steamed rice and soy-butter pan sauce, sets Richness to Fat-ass and picks 4 servings
- **THEN** the title reads "Steak night with rice and soy-butter sauce, fat-ass, for 4."

### Requirement: A plate line lists every dish

Under the title, the page SHALL show one quiet line listing every dish on the current plate by its short name, in slot order, like "On the plate: steak, rice, seared veg and soy-butter sauce." Each dish in a slot with alternatives SHALL be a control that opens its slot's menu.

#### Scenario: Swapping the default mash from the plate line

- **WHEN** a reader on Steak night's default plate opens "mash" in the plate line and picks steamed rice
- **THEN** the plate line reads "On the plate: steak, rice, seared veg and dijon sauce." and the title becomes "Steak night with rice, normal, for 2."

### Requirement: Readers can swap any slot

The reader SHALL be able to change the pick of any slot that has alternatives, in any order, from the slot's menu, without reloading the page and without changing the picks in other slots. A fixed slot SHALL offer no choice of dish.

#### Scenario: Rice instead of mash

- **WHEN** a reader swaps Steak night's starch to plain steamed rice
- **THEN** the plate shows steamed rice in place of mash, and the steak, veg and sauce stay as they were

#### Scenario: Fixed main

- **WHEN** a reader looks at Steak night's main slot
- **THEN** pan-seared steak is on the plate with no menu of other dishes

#### Scenario: Swapping from the bar

- **WHEN** a reader has scrolled to the shopping list and opens "rice" in the bar
- **THEN** the starch menu opens there, and picking restaurant mash changes the plate without moving the scroll position

### Requirement: Slot menus put paired options first

A slot's menu SHALL list the options that pair with a pick in another slot first, each labelled with the pick it goes with, then the rest in the owner's order. An option that clashes with a current pick SHALL be labelled softly as not really working with it. Every option SHALL stay pickable. Pairings and clashes SHALL work in both directions, whichever option they're written on, so the pick in any slot re-orders and labels the menus of every other slot, earlier or later.

#### Scenario: Sauces for rice

- **WHEN** the starch is steamed rice and the reader opens the sauce menu
- **THEN** soy-butter pan sauce and gochujang glaze are listed first, each labelled "goes with rice", followed by dijon-worcestershire pan sauce, which can still be picked

#### Scenario: Pairing seen from the other side

- **WHEN** the sauce is gochujang glaze and the reader opens the starch menu
- **THEN** steamed rice is listed first and labelled as going with gochujang glaze, and restaurant mash is labelled "doesn't really work with gochujang glaze"

#### Scenario: Clash seen from the other side

- **WHEN** the clash between restaurant mash and gochujang glaze is written on the mash, the starch is restaurant mash, and the reader opens the sauce menu
- **THEN** gochujang glaze is labelled "doesn't really work with mash" and can still be picked

### Requirement: The nudge is one quiet sentence

When another slot's pick has pairings into a slot and that slot's pick isn't one of them, the page SHALL show one plain sentence naming the other pick and the options it pairs with there, each a one-tap pick, such as "Going with rice? Try soy-butter sauce or gochujang glaze for the sauce instead." It SHALL show at most one, for the first such slot in slot order, and SHALL NOT be boxed or change any pick by itself.

#### Scenario: Rice with the dijon sauce

- **WHEN** the starch is steamed rice and the sauce is still dijon-worcestershire pan sauce
- **THEN** the page says "Going with rice? Try soy-butter sauce or gochujang glaze for the sauce instead.", and the dijon sauce stays picked until the reader taps one of them or changes it

#### Scenario: Gochujang glaze with the mash

- **WHEN** the sauce is gochujang glaze, which pairs with steamed rice, and the starch is still restaurant mash
- **THEN** the page says "Going with gochujang glaze? Try rice for the starch instead.", and the mash stays picked

### Requirement: Clashing picks get a soft line

When two picks on the plate are marked as not really working together, the page SHALL show one short plain-text line naming both, such as "mash doesn't really work with gochujang glaze". It SHALL NOT prevent the plate, hide either option or change any pick.

#### Scenario: Mash with gochujang glaze

- **WHEN** a reader picks gochujang glaze while the starch is restaurant mash
- **THEN** the page says mash doesn't really work with gochujang glaze, and both stay on the plate

### Requirement: The title names one level per scale on the plate

The title SHALL name one level word for each scale used by at least one dish on the current plate, once each, in the order of the scales section, starting at the scale's default. The level words SHALL follow the plate as picks change, and a level the reader chose SHALL be kept if its word goes away and comes back.

#### Scenario: Gochujang glaze brings in Heat

- **WHEN** Steak night's default plate uses only Richness, and the reader picks gochujang glaze, which uses Heat
- **THEN** the title gains "mild" after "normal", like "Steak night with gochujang glaze, normal and mild, for 2."

#### Scenario: Plate with no scales

- **WHEN** every dish on a meal's plate uses no scales
- **THEN** the title names no levels

### Requirement: A shared scale sets every dish that uses it

Choosing a level SHALL apply it to every dish on the plate that uses that scale at once. A dish that doesn't use the scale SHALL be unaffected, and each dish SHALL show the lines, notes and overrides for its chosen levels exactly as on its own dish page.

#### Scenario: Fat-ass steak night

- **WHEN** steak and restaurant mash both use Richness and the reader sets Richness to Fat-ass
- **THEN** steak shows the bone-in ribeye and butter baste lines, mash shows its Fat-ass lines, both show their Fat-ass notes, and the veg is unchanged

### Requirement: The meal's photo is the plate

The page SHALL show the meal's own photo with one spot for each slot that has a spot position, placed at that position on the photo. A spot of a slot with alternatives SHALL open that slot's menu. A spot of a fixed slot SHALL open the menu of the first scale its dish uses, and SHALL NOT be a control if its dish uses no scales. A slot with no spot position SHALL have no spot, and stays changeable from the title and the plate line.

#### Scenario: Tapping the mash

- **WHEN** a reader taps the spot on the mash in Steak night's photo
- **THEN** the starch menu opens, listing restaurant mash and plain steamed rice

#### Scenario: Tapping the steak

- **WHEN** a reader taps the spot on the steak, which is fixed and uses Richness
- **THEN** the Richness menu opens

### Requirement: A swapped dish shows as an inset on its spot

When a slot's pick differs from its default, its spot SHALL show the picked recipe's photo as a round inset, cropped around that photo's focal point, smaller for a slot with a small inset. Spots of default picks SHALL leave the meal's photo as it is. Swapping back to the default SHALL remove the inset. Changing a level SHALL NOT change any photo.

#### Scenario: Rice on the photo

- **WHEN** a reader swaps Steak night's starch to plain steamed rice
- **THEN** a round inset of steamed rice's photo appears on the mash's spot, and the rest of the meal's photo is unchanged

#### Scenario: Back to mash

- **WHEN** the reader swaps the starch back to restaurant mash
- **THEN** the inset is gone and the meal's photo shows as it is

#### Scenario: Fat-ass doesn't change the picture

- **WHEN** the reader sets Richness to Fat-ass
- **THEN** the photo and any insets stay as they were

#### Scenario: Sauce inset is smaller

- **WHEN** a reader swaps Steak night's starch to steamed rice and its sauce to gochujang glaze
- **THEN** the glaze inset is smaller than the rice inset

### Requirement: Insets never cover each other

When two insets on the photo would overlap, the page SHALL move the later slot's inset aside to the nearest place where it overlaps no other inset and stays inside the photo, with a thin line back to its spot, which stays marked. A moved inset SHALL open its slot's menu like its spot. With reduced motion, insets SHALL appear in place without moving.

#### Scenario: Rice and gochujang glaze

- **WHEN** a reader swaps Steak night's starch to steamed rice and its sauce to gochujang glaze, whose spots are close together
- **THEN** the rice inset sits on the starch spot, the glaze inset sits beside it without overlapping, with a thin line back to the sauce spot

#### Scenario: Reduced motion

- **WHEN** a reader who prefers reduced motion swaps the sauce to gochujang glaze while rice is on the plate
- **THEN** the glaze inset appears beside the rice inset with its line, without gliding there

### Requirement: Inset placement is the same everywhere

Where insets sit SHALL depend only on which dishes are swapped, their spots and the photo's proportions, so the same plate looks the same however it was reached and, relative to the photo, at every screen width.

#### Scenario: Same picture in either order

- **WHEN** one reader swaps the sauce and then the starch, and another opens the address of the same plate
- **THEN** both see the insets in the same places

#### Scenario: On a phone

- **WHEN** a reader on a 390-pixel-wide screen swaps to steamed rice and gochujang glaze
- **THEN** the insets don't overlap, sit in the same places relative to the photo as on a wide screen, and tapping the moved glaze inset opens the sauce menu

### Requirement: Dishes are stacked with their recipes adjusted for the meal

The page SHALL show each dish on the plate in slot order with its slot's name, its recipe's name linking to that recipe's dish page at the chosen levels, its ingredient lines and its numbered step lines for the chosen levels, with the meal's adjustments applied. Steps SHALL be shown exactly as in the recipe.

#### Scenario: Veg in Steak night

- **WHEN** a reader looks at the veg on Steak night's default plate
- **THEN** they see "Veg", "Seared mixed veg" linking to its dish page, its ingredients with the adjustments, and its steps as written in the recipe

### Requirement: Skipped ingredients are struck through

An ingredient the meal skips SHALL stay in the dish's list, struck through and marked as skipped for the meal in a way screen readers announce, and SHALL be left out of the shopping list. An ingredient not shown at the chosen levels SHALL stay hidden whether skipped or not.

#### Scenario: Olive oil skipped

- **WHEN** a reader looks at the veg on Steak night
- **THEN** the olive oil line is struck through and announced as skipped in Steak night, and olive oil isn't in the shopping list for the veg

### Requirement: Added ingredients are marked

Ingredients the meal adds to a dish SHALL be listed with that dish's ingredients, after its own lines, marked as added for the meal in a way screen readers announce, at every level, and SHALL be included in the shopping list.

#### Scenario: Dijon and worcestershire added

- **WHEN** a reader looks at the veg on Steak night
- **THEN** "1 tsp dijon mustard" and "1 tsp worcestershire sauce" are listed after the veg's own ingredients, each marked as added for Steak night and in the shopping list, and the steak drippings are only in the veg's note

### Requirement: The meal's note is shown with its dish

When the picked option has a note, the page SHALL show it with that dish as plain text, introduced with the meal's name, such as "In Steak night: …".

#### Scenario: Veg note

- **WHEN** a reader looks at the veg on Steak night
- **THEN** they see "In Steak night: once the steak is resting, cook the veg in the same pan with the drippings, then deglaze with the dijon and worcestershire for a pan sauce"

#### Scenario: Option with no note

- **WHEN** the picked option has no note
- **THEN** no "In Steak night" note is shown for that dish

### Requirement: One servings word for the whole meal

The title's servings word SHALL offer a whole number from 1 up to four times the meal's serves, starting at the meal's serves. Each dish's quantities, including its added lines, SHALL be multiplied by the chosen servings divided by that dish's own serves.

#### Scenario: Steak night for four

- **WHEN** Steak night serves 2, steak serves 2 with 2 tbsp oil, mash serves 4 with 900 g potatoes, and the reader picks 4 servings
- **THEN** steak shows 4 tbsp oil and mash shows 900 g potatoes

#### Scenario: Steak night for two

- **WHEN** the reader keeps Steak night at 2 servings
- **THEN** mash, which serves 4, shows 450 g of its 900 g potatoes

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

### Requirement: The game plan follows the plate

When the meal has a game plan, the page SHALL show, as written and in the owner's order, its untagged steps and the tagged steps whose options are on the current plate, numbered in the order shown. The steps SHALL change as picks change. When no step is shown, there SHALL be no game plan section.

#### Scenario: Steak night's game plan

- **WHEN** a reader opens Steak night
- **THEN** they see four game plan steps numbered 1 to 4, starting with "start the mash", and no rice step

#### Scenario: Swapping to rice

- **WHEN** the reader swaps the starch to steamed rice
- **THEN** "start the rice, 25 min before the steak" takes the mash step's place as step 1, and the other steps are unchanged

### Requirement: Details follow the plate

The page SHALL show the meal's details for the current plate and levels, using the owner's values where set and worked-out values otherwise, and SHALL leave out any detail that is blank.

#### Scenario: Swapping in a dish with no time

- **WHEN** the reader swaps mash for steamed rice, which has no total time, and the owner hasn't set Steak night's time
- **THEN** the meal's total time is no longer shown

#### Scenario: Times added up

- **WHEN** a reader opens Steak night and the owner hasn't set its times
- **THEN** it shows 1 hr 40 min total and 1 hr hands-on

#### Scenario: Fat-ass cost

- **WHEN** the reader sets Richness to Fat-ass and steak's cost goes to $$$
- **THEN** Steak night's cost shows $$$

### Requirement: The chosen plate can be shared

The page's address SHALL reflect every pick that differs from the default, the chosen levels and the servings, and opening that address SHALL show the same plate, title and insets. Unknown or invalid values in the address SHALL fall back to the defaults.

#### Scenario: Sharing a fat-ass rice plate for four

- **WHEN** a reader picks steamed rice and gochujang glaze, sets Richness to Fat-ass and 4 servings, and shares the address
- **THEN** someone opening it sees that plate at Fat-ass for 4 servings, with rice and gochujang glaze as insets on the photo

#### Scenario: Recipe that isn't an option

- **WHEN** someone opens Steak night with an address that picks mapo tofu
- **THEN** mapo tofu is ignored and the default plate is shown

### Requirement: The meal works without JavaScript

Without JavaScript, the page SHALL show the default plate at every scale's default level and the meal's serves, with the meal's photo and no spots, each dish's adjusted recipe, the shopping list and the game plan, and SHALL list each slot's alternatives as links to their recipes' dish pages.

#### Scenario: Scripts blocked

- **WHEN** a reader opens Steak night with JavaScript off
- **THEN** they see "Steak night, normal, for 2.", the photo, steak, mash, veg and dijon sauce at Normal for 2, the skipped and added veg lines, the shopping list, and links to the steamed rice, soy-butter and gochujang recipes

### Requirement: A pick never loses the reader's place

After a pick, focus SHALL return to the control that opened the menu. When the pick removes that control (a title or bar dish word going back to its default, or a nudge's pick), focus SHALL move to that slot's word in the plate line, or to the bar's first control when the pick was made from the bar, without scrolling.

#### Scenario: Back to the default from the title

- **WHEN** a keyboard reader on a rice plate opens "rice" in the title and picks restaurant mash
- **THEN** "rice" leaves the title and focus is on "mash" in the plate line

### Requirement: Meal controls work by keyboard and screen reader

Every dish word in the title and the plate line, and every spot on the photo that is a control, SHALL be a menu button usable with a keyboard alone. A spot's name SHALL say which slot and dish it is and whether the dish is in the photo or shown on top of it. Changes to the plate, levels and servings SHALL be announced to screen readers.

#### Scenario: Keyboard only

- **WHEN** a reader moves to the mash's spot with the keyboard, opens it and picks steamed rice
- **THEN** the plate changes, focus returns to the spot, and a screen reader hears that the starch is now steamed rice, shown on top of the photo

### Requirement: Meal pages have no detectable accessibility violations

A meal's dish page SHALL have no automatically detectable accessibility violations, with menus closed or open, with insets on the photo, and with the bar showing.

#### Scenario: Automated accessibility check

- **WHEN** an automated accessibility checker runs on Steak night's default plate and on a rice plate at Fat-ass with the starch menu open
- **THEN** it reports no violations

### Requirement: Meal pages have titles and link previews

Each meal's dish page SHALL have the meal's name as its document title, a description taken from the start of its story, and Open Graph tags that use its photo.

#### Scenario: Sharing Steak night

- **WHEN** Steak night's URL is shared on a platform that reads Open Graph tags
- **THEN** the preview shows "Steak night", the start of its story and its photo

### Requirement: A recipe's dish page links to the meals it's part of

A recipe's dish page SHALL list every meal that offers the recipe in any slot, as default or alternative, in the order of the meals section, on a quiet "Part of" line under its story, each linking to that meal's dish page with this recipe picked. A recipe in no meal SHALL show no "Part of" list.

#### Scenario: Steak is part of Steak night

- **WHEN** a reader opens pan-seared steak
- **THEN** the page says "Part of: Steak night", linking to `/meals/steak-night`

#### Scenario: Alternative opens the meal with it picked

- **WHEN** a reader opens plain steamed rice, an alternative starch in Steak night, and follows its "Part of" link
- **THEN** Steak night opens with steamed rice as the starch

#### Scenario: Recipe in no meal

- **WHEN** a reader opens mapo tofu and no meal uses it
- **THEN** no "Part of" list is shown

### Requirement: "Part of" links follow meal edits

After the meals section is saved or restored, the next load of any recipe's dish page SHALL show "Part of" links that match the saved meals, without a build or deploy.

#### Scenario: Adding rice to a new meal

- **WHEN** the owner saves a new meal that offers plain steamed rice
- **THEN** the next load of `/recipes/plain-steamed-rice` lists that meal under "Part of"
