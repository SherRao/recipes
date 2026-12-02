# Spec Delta

## ADDED Requirements

### Requirement: Meals are listed in their categories alongside recipes

A meal SHALL be listed on its main and extra categories' pages, and once on the home page under its main category, after the category's header and before its recipes, in the order of the meals section. A category with meals but no recipes SHALL get a chip, and a header on the home page if it is a meal's main category. A meal with no category SHALL NOT be listed.

#### Scenario: Steak night under the bougie category

- **WHEN** Steak night's main category is the bougie one
- **THEN** the bougie category's page and its section on the home page list Steak night before the category's recipes

#### Scenario: Category with only a meal

- **WHEN** a category is a meal's main category and has no recipes
- **THEN** the home page shows that category's chip, and its header followed by the meal

#### Scenario: Meal with no category

- **WHEN** a meal has no category
- **THEN** it isn't listed on the home page or any category page, and its own page still works

### Requirement: Meal cards are marked as meals

A meal's card SHALL show the meal's own photo, cropped around its focal point, its name, its main category and a visible marker that it's a meal, SHALL name the dishes on its default plate, SHALL show the details a recipe card shows, worked out for the default plate at default levels, and SHALL link to the meal's dish page.

#### Scenario: Steak night card

- **WHEN** a reader sees Steak night's card on the bougie category page
- **THEN** the card shows Steak night's photo, is marked as a meal, names pan-seared steak, restaurant mash, seared mixed veg and dijon-worcestershire pan sauce, shows the default plate's worked-out time and cost, and links to `/meals/steak-night`
