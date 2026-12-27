# Spec Delta

## Purpose

Defines what a meal is made of: its own photo of the plate, slots of interchangeable recipes with a default each and a spot on that photo, the adjustments a recipe gets when it's cooked as part of the meal, two-way pairings between dishes, the game plan with steps that follow the picks and the meal's details, and the rules that keep meals consistent with the recipes and categories they point at.

## ADDED Requirements

### Requirement: Meals are their own content section

Meals SHALL be kept in the content store as their own section, validated, versioned, restorable and read from fixtures exactly like the other sections, so adding or editing a meal never requires a code change.

#### Scenario: Adding a meal

- **WHEN** the owner adds a meal with a main category to the meals section and saves
- **THEN** it appears in that category on the site without any code change

#### Scenario: Running the tests without a database

- **WHEN** the tests run with the site reading fixtures
- **THEN** the fixtures include Steak night with its steak, mash, steamed rice, veg and sauce options, and every fixture meal passes the schema and the cross-section checks

### Requirement: A meal combines recipes without copying them

Each meal SHALL have a name, a unique slug, a story, its own photo and at least one slot. A meal SHALL refer to its dishes' recipes rather than holding their ingredients or steps, so a change to a recipe shows in every meal that uses it.

#### Scenario: Editing a recipe used by a meal

- **WHEN** the owner changes a step of the restaurant mash recipe
- **THEN** the mash in Steak night shows the changed step with no edit to the meal

#### Scenario: Meal with no slots

- **WHEN** a meal is saved with no slots
- **THEN** the save is rejected and the slots list is flagged

#### Scenario: Two meals with the same slug

- **WHEN** the meals section is saved with two meals whose slug is `steak-night`
- **THEN** the save is rejected and the second slug is flagged

### Requirement: A meal has its own photo of the plate

Each meal SHALL have one photo of the plate as the owner made it, with alt text, and MAY give it a focal point under the same rules as a recipe's photo. The meal's photo SHALL be its own, never put together from its dishes' photos.

#### Scenario: Meal with no photo

- **WHEN** a meal is saved with no photo
- **THEN** the save is rejected and the photo field is flagged

#### Scenario: Photo without alt text

- **WHEN** a meal is saved with a photo but no alt text
- **THEN** the save is rejected and the alt text field is flagged

#### Scenario: Focal point out of range

- **WHEN** Steak night's photo is saved with a focal point 101% down
- **THEN** the save is rejected and that number is flagged

### Requirement: A slot can have a spot on the meal's photo

Each slot MAY have a spot: where its dish sits on the meal's photo, set by clicking the meal's photo in the admin and stored as a point, how far across and how far down the photo, each a percentage from 0 to 100. A stored spot SHALL have both values. A slot with no spot SHALL have no spot on the photo.

#### Scenario: Steak night's spots

- **WHEN** the owner clicks Steak night's photo for each slot, at main 30% across and 66% down, starch 41% and 18%, veg 73% and 42%, and sauce 20% and 22%, and saves
- **THEN** the save is accepted and each slot stores its spot

#### Scenario: Spot out of range

- **WHEN** a slot is saved with a spot 140% across
- **THEN** the save is rejected and the across value is flagged

#### Scenario: Spot missing a coordinate

- **WHEN** a signed save sends a slot whose spot has an across value but no down value
- **THEN** the save is rejected and the missing down value is flagged

#### Scenario: Slot with no spot

- **WHEN** a meal's sauce slot is saved with no spot
- **THEN** the save is accepted

### Requirement: A slot can have a smaller inset

Each slot MAY be marked as having a small inset, for a sauce or anything else small on the plate. A meal saved without the mark SHALL be valid and use the full size.

#### Scenario: Steak night's sauce

- **WHEN** Steak night's sauce slot has "Small inset" ticked
- **THEN** the save is accepted and a swapped sauce shows as a smaller inset than a swapped starch

### Requirement: Spots too close for their insets get a warning

When two spots on one meal are so close on the meal's photo that the two slots' insets, at their own sizes with the gap the page keeps between them, couldn't both sit on their spots, the save SHALL be accepted with a warning at the later slot's spot naming the earlier slot. Distance SHALL be measured on the photo in its own proportions. Spots far enough apart SHALL get no warning.

#### Scenario: Starch and sauce close together

- **WHEN** Steak night is saved with its starch spot at 41% across and 18% down and its sauce spot at 20% and 22%, on its 3:2 photo
- **THEN** the save is accepted and live, with a warning at the sauce's spot saying it's close to the starch spot

#### Scenario: Spots far apart

- **WHEN** Steak night is saved with its main spot at 30% across and 66% down and its veg spot at 73% and 42%
- **THEN** there is no warning about those two spots

#### Scenario: A small inset needs less room

- **WHEN** a meal's starch and sauce spots are 22% of the photo's width apart and the sauce slot has a small inset
- **THEN** there is no warning, and the same spots with the sauce at full size get one

### Requirement: Recipes have a short name for sentences

A recipe MAY have a short name of at most 24 characters, like "rice" for plain steamed rice, used wherever a dish is named inside a meal's sentences: its title, its plate line, its nudges, its menu labels and its spot labels. A recipe with no short name SHALL be named there by its name in lowercase.

#### Scenario: Rice in a sentence

- **WHEN** plain steamed rice has the short name "rice" and is picked in Steak night
- **THEN** the title reads "Steak night with rice, normal, for 2."

#### Scenario: No short name

- **WHEN** seared mixed veg has no short name
- **THEN** meal sentences call it "seared mixed veg"

#### Scenario: Short name too long

- **WHEN** a recipe is saved with a short name of 30 characters
- **THEN** the save is rejected and the short name is flagged

### Requirement: A meal has a main category, extra categories, or none

A meal SHALL follow the same category rules as a recipe: at most one main category, any number of extra ones, all existing, extras only with a main one and never the main one again. A meal with no category is allowed.

#### Scenario: Steak night in the bougie category

- **WHEN** Steak night has the main category "Foods that are super bougie and annoying to make, but low key impress as fuck."
- **THEN** the save is accepted

#### Scenario: Unknown category

- **WHEN** a meal is saved with a main category that isn't in the categories section
- **THEN** the save is rejected and the meal's category field is flagged

### Requirement: Slots have one default and any number of alternatives

Each slot SHALL have a name, an id unique within its meal, and at least one option, and exactly one of its options SHALL be its default. A slot with a single option is fixed. Slots SHALL keep the order the owner gives them.

#### Scenario: Steak night's starch

- **WHEN** the starch slot has restaurant mash as its default and plain steamed rice as an alternative
- **THEN** the save is accepted

#### Scenario: Fixed main

- **WHEN** the main slot has pan-seared steak as its only option, marked as the default
- **THEN** the save is accepted and the slot is fixed

#### Scenario: Slot without a default

- **WHEN** a slot is saved with two options and neither marked as the default
- **THEN** the save is rejected and that slot's options are flagged

#### Scenario: Slot with two defaults

- **WHEN** a slot is saved with two options both marked as the default
- **THEN** the save is rejected and that slot's options are flagged

### Requirement: Every option is an existing recipe, once per meal

Each option SHALL refer to a recipe that exists, by its slug. A recipe SHALL appear at most once in a meal, across all its slots, so a recipe on its own identifies a dish in that meal.

#### Scenario: Option for a missing recipe

- **WHEN** a meal is saved with an option that refers to `truffle-fries` and no recipe has that slug
- **THEN** the save is rejected and that option's recipe is flagged

#### Scenario: Same recipe in two slots

- **WHEN** Steak night is saved with plain steamed rice in both the starch slot and the veg slot
- **THEN** the save is rejected and the second one is flagged

### Requirement: An option can carry a note for this meal

Each option MAY have a short note about cooking its recipe as part of this meal, such as sharing a pan or using what another dish leaves behind. The note SHALL be the only way a meal changes how a recipe is cooked: a meal SHALL NOT change, remove, reorder or add a recipe's steps. Timing that depends on what's picked belongs in the meal's game plan, as a step tagged with the option.

#### Scenario: Veg cooked in the steak pan

- **WHEN** Steak night's seared mixed veg option has the note "once the steak is resting, cook the veg in the same pan with the drippings, then deglaze with the dijon and worcestershire for a pan sauce"
- **THEN** the save is accepted and the note belongs to the veg in Steak night only

#### Scenario: Recipe opened on its own

- **WHEN** a reader opens seared mixed veg's own dish page
- **THEN** the Steak night note isn't shown there

### Requirement: An option can skip ingredients of its recipe

Each option MAY list ingredients of its own recipe to leave out in this meal, each named by the recipe's slug and the ingredient's id, with no duplicates. Skipping an ingredient of another recipe, or one that doesn't exist, SHALL be rejected. Rewording a skipped ingredient SHALL NOT affect the skip.

#### Scenario: Veg skips the olive oil

- **WHEN** Steak night's seared mixed veg option skips `seared-mixed-veg/olive-oil`
- **THEN** the save is accepted

#### Scenario: Skipping another recipe's ingredient

- **WHEN** the seared mixed veg option skips `pan-seared-steak/butter`
- **THEN** the save is rejected and that skip is flagged

#### Scenario: Skipping an ingredient that doesn't exist

- **WHEN** the seared mixed veg option skips `seared-mixed-veg/truffle-oil` and the recipe has no such ingredient
- **THEN** the save is rejected and that skip is flagged

#### Scenario: Rewording a skipped ingredient

- **WHEN** the owner rewords the veg's `olive-oil` line to "extra virgin olive oil" and keeps its id
- **THEN** the save is accepted and Steak night still skips it

### Requirement: An option can add ingredients

Each option MAY add ingredient lines for this meal: things bought for it. An added line SHALL follow the rules for a recipe's ingredient lines (item text, optional quantity, upper quantity, unit and note, positive quantities) and SHALL have an id unique among that option's added lines. Added lines SHALL NOT be tagged with scale levels. Something that comes from another dish, like the steak's drippings, is not an added line; it belongs in the option's note.

#### Scenario: Veg adds the pan sauce makings

- **WHEN** the seared mixed veg option adds "1 tsp dijon" and "1 tsp worcestershire", and its note says to cook the veg in the steak pan with the drippings
- **THEN** the save is accepted

#### Scenario: Added line with zero quantity

- **WHEN** an added line is saved with a quantity of 0
- **THEN** the save is rejected and that quantity is flagged

### Requirement: Options can pair with options in other slots

Each option MAY name recipes it pairs best with. Each SHALL be an option in a different slot of the same meal. A pairing SHALL be written once, on either option, and SHALL hold both ways, whatever the order of their slots. It SHALL only ever be a suggestion.

#### Scenario: Rice pairs with soy-butter sauce and gochujang glaze

- **WHEN** the steamed rice option pairs with soy-butter pan sauce and gochujang glaze, both options in the sauce slot
- **THEN** the save is accepted, and soy-butter pan sauce and gochujang glaze each pair with steamed rice without listing it themselves

#### Scenario: Pairing within the same slot

- **WHEN** the steamed rice option pairs with restaurant mash, which is in the same slot
- **THEN** the save is rejected and that pairing is flagged

#### Scenario: Pairing with a recipe not in the meal

- **WHEN** the steamed rice option pairs with mapo tofu, which isn't an option in Steak night
- **THEN** the save is rejected and that pairing is flagged

### Requirement: Options can be marked as not really working together

Each option MAY name options in other slots of the same meal that don't really work with it, under the same rules as pairings: written once, on either option, and holding both ways. An option SHALL NOT both pair and clash with the same option, whichever side either is written on. A clash SHALL only ever be a warning.

#### Scenario: Mash with gochujang glaze

- **WHEN** the restaurant mash option is marked as not really working with gochujang glaze
- **THEN** the save is accepted, and gochujang glaze doesn't really work with restaurant mash either

#### Scenario: Pairs and clashes at once

- **WHEN** the steamed rice option both pairs and clashes with gochujang glaze
- **THEN** the save is rejected and the clash is flagged

### Requirement: A meal can have a game plan

A meal MAY have a game plan: an ordered list of short steps, in the owner's words, for cooking the dishes together. Each step MAY be tagged with options of the meal's slots. A step with no tags SHALL always be shown; a tagged step SHALL be shown when, for every slot it's tagged for, that slot's pick is one of its tagged options. Tags SHALL name only options of that meal, each at most once. Steps SHALL be stored and shown as written, never generated from the dishes' steps.

#### Scenario: Steak night's game plan

- **WHEN** Steak night has the game plan "start the mash" tagged with restaurant mash, "start the rice, 25 min before the steak" tagged with plain steamed rice, then "sear the steak", "veg goes in the steak pan while it rests" and "sauce last, plate it all" untagged
- **THEN** the save is accepted and the five steps keep their order

#### Scenario: Steps for the plate

- **WHEN** Steak night's starch is restaurant mash
- **THEN** its game plan is "start the mash", "sear the steak", "veg goes in the steak pan while it rests" and "sauce last, plate it all", and the rice step isn't part of it

#### Scenario: Step tagged with a recipe not in the meal

- **WHEN** a Steak night game plan step is tagged with mapo tofu, which isn't an option in Steak night
- **THEN** the save is rejected and that step's tags are flagged

### Requirement: Meal time, cost and serves are worked out from its dishes

For a given plate and levels, a meal's serves SHALL be the smallest among its dishes, its total time the sum of theirs, its hands-on time the sum of theirs, and its cost tier the highest among them, after each dish's level overrides. A detail SHALL be blank when any dish has it blank.

#### Scenario: Steak night by default

- **WHEN** steak serves 2 and takes 30 minutes with 20 hands-on at $$, mash serves 4 and takes 45 minutes with 15 hands-on at $, the veg serves 2 and takes 15 minutes all hands-on at $, and the sauce serves 2 and takes 10 minutes all hands-on at $
- **THEN** Steak night serves 2, takes 100 minutes total with 60 hands-on, and costs $$

#### Scenario: Fat-ass steak night

- **WHEN** Richness is Fat-ass and steak's Fat-ass level overrides its cost to $$$
- **THEN** Steak night costs $$$

#### Scenario: A dish with no time

- **WHEN** plain steamed rice has no total time and is picked as the starch
- **THEN** Steak night's total time is blank

#### Scenario: Fat-ass times

- **WHEN** Richness is Fat-ass, steak's Fat-ass level overrides its times to 45 minutes with 30 hands-on, and the other dishes are as by default
- **THEN** Steak night takes 115 minutes total with 70 hands-on

### Requirement: A meal travels well only if every dish does

For a given plate, a meal SHALL travel well only when every dish travels well, and SHALL hold for the shortest time any dish holds. Either SHALL be blank when any dish leaves it blank.

#### Scenario: One dish doesn't travel

- **WHEN** every dish of a meal travels well except the steak
- **THEN** the meal doesn't travel well

### Requirement: The owner's details win over worked-out ones

The owner MAY set a meal's serves, total time, hands-on time and cost tier. A value the owner sets SHALL be used for every plate and level instead of the worked-out one. Total time and hands-on time SHALL be set together or both left blank. Serves SHALL be a positive whole number, and hands-on time SHALL NOT exceed total time.

#### Scenario: Owner sets the times

- **WHEN** the owner sets Steak night to 50 minutes total and 40 hands-on, because the mash boils while the steak sears
- **THEN** Steak night shows 50 minutes total and 40 hands-on whatever is picked

#### Scenario: Only one time set

- **WHEN** a meal is saved with a total time of 50 minutes and no hands-on time
- **THEN** the save is rejected and the hands-on time is flagged

#### Scenario: Only hands-on set

- **WHEN** a meal is saved with 40 minutes hands-on and no total time
- **THEN** the save is rejected and the total time is flagged

#### Scenario: Hands-on longer than total

- **WHEN** a meal is saved with 60 minutes hands-on and 50 minutes total
- **THEN** the save is rejected and the hands-on time is flagged

### Requirement: Recipes and ingredients a meal uses can't be removed

Saving or restoring the recipes section SHALL be refused if it removes a recipe a meal uses or changes its slug, or removes or changes the id of an ingredient a meal skips. The refusal SHALL name the meals involved. Saving a meal that points at a recipe or ingredient that doesn't exist SHALL be rejected with the field flagged.

#### Scenario: Removing the veg's olive oil

- **WHEN** the owner removes the `olive-oil` line from seared mixed veg while Steak night skips it
- **THEN** the save is refused, the message names Steak night, and the recipes are unchanged

#### Scenario: Changing steamed rice's slug

- **WHEN** the owner changes plain steamed rice's slug while Steak night offers it as a starch
- **THEN** the save is refused and the message names Steak night

#### Scenario: Removing an ingredient no meal skips

- **WHEN** the owner removes a seared mixed veg ingredient that no meal skips
- **THEN** the save is accepted

#### Scenario: Restoring recipes from before the veg existed

- **WHEN** the owner restores a recipes revision that has no seared mixed veg recipe while Steak night uses it
- **THEN** the restore is refused and the current content is unchanged

### Requirement: Categories a meal uses can't be removed

Saving or restoring the categories section SHALL be refused if it removes a category that a meal has as its main or an extra category, and the refusal SHALL name the meals that use it.

#### Scenario: Removing the bougie category

- **WHEN** the owner removes the bougie category while Steak night has it as its main category
- **THEN** the save is refused and the message names Steak night
