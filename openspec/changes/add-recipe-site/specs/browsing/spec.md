# Spec Delta

## Purpose

Lets readers find recipes the way the owner sorts them: a photo gallery on the home page, grouped by the owner's vibe categories, with a row of category chips that narrows the gallery to one category. Recipes that exist only to be used elsewhere stay out of the way.

## ADDED Requirements

### Requirement: Home page is a photo gallery grouped by category

The home page SHALL show the site's intro from the content store, then a row of category chips, then a grid of recipe cards. In the grid, every category that has at least one recipe SHALL appear in the owner's order as a category tile (its name and blurb) followed by the cards of its recipes.

#### Scenario: Opening the home page

- **WHEN** a reader opens `/`
- **THEN** they see the intro, the category chips, then the tile "Foods that are super bougie and annoying to make, but low key impress as fuck." with its blurb followed by its recipes' cards, then the other categories in the owner's order

#### Scenario: Empty category

- **WHEN** a category exists but nothing is listed in it
- **THEN** the home page shows neither a chip nor a tile for it

### Requirement: Category chips narrow the gallery

The chip row SHALL hold one chip for everything and one chip per category that has at least one recipe, in the owner's order, each labelled with the category's short label. Picking a category's chip SHALL show the gallery with only that category's tile and recipes, at the category's address `/categories/<slug>`, with that chip marked as the current one. Picking the chip for everything SHALL return to `/`.

#### Scenario: Picking the bougie chip

- **WHEN** a reader on the home page picks the "bougie" chip
- **THEN** the address becomes `/categories/bougie`, the grid shows only the bougie tile and its recipes, and the "bougie" chip is marked as current

#### Scenario: Back to everything

- **WHEN** the reader then picks the chip for everything
- **THEN** the address is `/` and every category is in the grid again

### Requirement: Each category has its own address

Each category SHALL have a page at `/categories/<slug>`: the home page's gallery narrowed to that category, with the category's name as the page's heading and its blurb. A category with no recipes SHALL still have a page that says so. A slug that isn't a category SHALL be answered as not found.

#### Scenario: Opening a category directly

- **WHEN** a reader opens the address of "Salads and stuff that doesn't involve any actual cooking cooking."
- **THEN** they see its name, its blurb and each salad in it, each linking to its dish page, and the chip row with that category's chip current

#### Scenario: Unknown category

- **WHEN** a reader opens `/categories/does-not-exist`
- **THEN** they get the site's not-found page

### Requirement: A category lists its main and extra recipes

A category SHALL list every recipe that has it as its main or an extra category, once each, in the order of the recipes section.

#### Scenario: Steak in two categories

- **WHEN** steak's main category is the bougie one and it's also in the large-group one
- **THEN** steak is listed under both categories in the home page's grid and on both categories' pages

### Requirement: Recipe cards lead with the photo

Wherever a recipe is listed, its card SHALL show its photo, cropped around its focal point, its name, its main category, and its total time and cost tier at its default levels when they aren't blank, and SHALL link to the recipe's dish page.

#### Scenario: Steak card under its extra category

- **WHEN** a reader sees steak's card under the large-group category
- **THEN** the card shows steak's photo, names the bougie category as steak's category and links to `/recipes/pan-seared-steak`

#### Scenario: Time and cost on a card

- **WHEN** steak's card is listed and steak takes 30 minutes at $$ by default
- **THEN** the card shows 30 min and $$, and a recipe with no time shows no time on its card

### Requirement: Uncategorized recipes are hidden from browsing

A recipe with no category SHALL NOT appear on the home page or any category page, and SHALL still have its own dish page.

#### Scenario: Plain steamed rice

- **WHEN** plain steamed rice has no category
- **THEN** it isn't listed on the home page or any category page, and `/recipes/plain-steamed-rice` still shows the recipe

### Requirement: Browsing works without JavaScript

The home page, the chips and the category pages SHALL work without JavaScript, the chips being plain links between `/` and the category addresses.

#### Scenario: Scripts blocked

- **WHEN** a reader with JavaScript off picks the "bougie" chip
- **THEN** `/categories/bougie` opens with only the bougie recipes

### Requirement: Browsing pages have titles and link previews

The home page and each category page SHALL have a title, a description and Open Graph tags from the content store.

#### Scenario: Sharing a category

- **WHEN** a category page's URL is shared on a platform that reads Open Graph tags
- **THEN** the preview shows the category's name and blurb

### Requirement: Browsing pages are accessible

The home page and category pages SHALL have no automatically detectable accessibility violations, with one main heading per page and a heading for each category tile. The chip row SHALL be a labelled navigation, and the current chip SHALL be announced as the current page.

#### Scenario: Automated accessibility check

- **WHEN** an automated accessibility checker runs on the home page and a category page
- **THEN** it reports no violations

#### Scenario: Current chip

- **WHEN** a screen reader user reaches the "bougie" chip on `/categories/bougie`
- **THEN** they hear that it's the current page
