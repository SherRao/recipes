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

Where a meal field picks from other content, the manifest SHALL list the choices as stored when it's requested: categories by name, recipes by name for options and pairings, and every recipe's ingredients as `<recipe slug>/<ingredient id>` values labelled with the recipe's name and the ingredient's item, for skips.

#### Scenario: Skipping the veg's olive oil

- **WHEN** the owner adds a skip to Steak night's veg option in the panel
- **THEN** the choices include "Seared mixed veg: olive oil", stored as `seared-mixed-veg/olive-oil`

#### Scenario: New recipe becomes pickable

- **WHEN** the owner saves a new recipe and then opens the meals editor
- **THEN** the new recipe is offered as an option, as a pairing, and its ingredients are offered as skips

### Requirement: Meal references are checked on save

A signed save or restore of the meals section SHALL be rejected with each faulty field flagged by path when a meal points at a recipe, ingredient, category or option that isn't valid for it. A signed save or restore of the recipes or categories section that would break a meal SHALL be refused with a message naming the meal.

#### Scenario: Skip offered for another recipe

- **WHEN** a signed save of the meals section has Steak night's veg skip `pan-seared-steak/butter`
- **THEN** the save is rejected with that skip's field flagged and the meals are unchanged

#### Scenario: Recipes save removes a skipped ingredient

- **WHEN** a signed save of the recipes section removes the veg's `olive-oil` line while Steak night skips it
- **THEN** the save is refused, the message names Steak night, and the recipes are unchanged
