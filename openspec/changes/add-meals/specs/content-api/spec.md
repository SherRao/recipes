# Spec Delta

## ADDED Requirements

### Requirement: The meals section is edited through the API

The manifest SHALL offer a meals section with its title, description and editing layout, after the site, categories, scales and recipes sections. The meals section SHALL be read, saved, listed and restored through the same endpoints, statuses, version checks and cache invalidation as the other sections, on contract version 1.

#### Scenario: Panel loads the site

- **WHEN** the admin panel requests the manifest with a valid signature
- **THEN** it receives the meals section after the site, categories, scales and recipes sections, and the contract version is still 1

#### Scenario: Meal saved through the API

- **WHEN** a signed save changes Steak night's story and succeeds
- **THEN** the next load of `/meals/steak-night` shows the new story

### Requirement: The meals editor lists choices from current content

Where a meal field picks from other content, the manifest SHALL list the choices as stored when it's requested: categories by name, recipes by name for options, pairings, clashes and game-plan step tags, and every recipe's ingredients as `<recipe slug>/<ingredient id>` values labelled with the recipe's name and the ingredient's item, for skips.

#### Scenario: Skipping the veg's olive oil

- **WHEN** the owner adds a skip to Steak night's veg option in the panel
- **THEN** the choices include "Seared mixed veg: olive oil", stored as `seared-mixed-veg/olive-oil`

#### Scenario: New recipe becomes pickable

- **WHEN** the owner saves a new recipe and then opens the meals editor
- **THEN** the new recipe is offered as an option, as a pairing and as a game-plan step tag, and its ingredients are offered as skips

### Requirement: Spots and the meal's focal point are clicked on its photo

The meals layout SHALL describe the meal photo's focal point and each slot's spot as `point` fields whose image is the meal's own photo, so the owner places them by clicking the photo.

#### Scenario: Placing the mash's spot

- **WHEN** the owner opens Steak night's starch slot in the panel
- **THEN** its spot field shows Steak night's photo, and clicking the mash on it sets the spot

### Requirement: Close spots are warned about, not refused

A signed save or restore of the meals section that puts two spots of a meal too close for their insets SHALL be accepted, and its response SHALL carry a warning at the later slot's spot.

#### Scenario: Saving Steak night's spots

- **WHEN** a signed save of the meals section has Steak night's starch spot at 41% across and 18% down and its sauce spot at 20% and 22%
- **THEN** the save is accepted, the next load of `/meals/steak-night` uses the new spots, and the response warns at the sauce slot's spot

### Requirement: Meal slot and time fields are edited in the panel

The meals layout SHALL offer a "Small inset" checkbox on each slot. A signed save of a meal with only one of total time and hands-on time SHALL be rejected with the blank one flagged.

#### Scenario: One time through the API

- **WHEN** a signed save of the meals section gives Steak night a total time and no hands-on time
- **THEN** the save is rejected, `meals.0.details.handsOnMinutes` is flagged and the meals are unchanged

### Requirement: Meal references are checked on save

A signed save or restore of the meals section SHALL be rejected with each faulty field flagged by path when a meal points at a recipe, ingredient, category or option that isn't valid for it. A signed save or restore of the recipes or categories section that would break a meal SHALL be refused with a message naming the meal.

#### Scenario: Skip offered for another recipe

- **WHEN** a signed save of the meals section has Steak night's veg skip `pan-seared-steak/butter`
- **THEN** the save is rejected with that skip's field flagged and the meals are unchanged

#### Scenario: Recipes save removes a skipped ingredient

- **WHEN** a signed save of the recipes section removes the veg's `olive-oil` line while Steak night skips it
- **THEN** the save is refused, the message names Steak night, and the recipes are unchanged
