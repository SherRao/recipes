# Spec Delta

## Purpose

Lets readers find recipes the way the owner sorts them: by the owner's vibe categories, from the home page and one page per category, with recipes that exist only to be used elsewhere kept out of the way.

## ADDED Requirements

### Requirement: Home page lists the categories in the owner's voice

The home page SHALL show the site's intro from the content store, then every category that has at least one recipe, in the owner's order, each with its name, its blurb and its recipes, and a link to its category page.

#### Scenario: Opening the home page

- **WHEN** a reader opens `/`
- **THEN** they see the intro, then "Foods that are super bougie and annoying to make, but low key impress as fuck." with its blurb and recipes, followed by the other categories in the owner's order

#### Scenario: Empty category

- **WHEN** a category exists but nothing is listed in it
- **THEN** the home page doesn't show that category

### Requirement: Each category has its own page

Each category SHALL have a page at `/categories/<slug>` showing its name, its blurb and every recipe in it. A category with no recipes SHALL still have a page that says so. A slug that isn't a category SHALL be answered as not found.

#### Scenario: Opening a category

- **WHEN** a reader opens the page of "Salads and stuff that doesn't involve any actual cooking cooking."
- **THEN** they see its name, its blurb and each salad in it, each linking to its recipe

#### Scenario: Unknown category

- **WHEN** a reader opens `/categories/does-not-exist`
- **THEN** they get the site's not-found page

### Requirement: A category lists its main and extra recipes

A category SHALL list every recipe that has it as its main or an extra category, once each, in the order of the recipes section.

#### Scenario: Steak in two categories

- **WHEN** steak's main category is the bougie one and it's also in the large-group one
- **THEN** steak is listed on both categories' pages and under both on the home page

### Requirement: Recipe cards show the main category

Wherever a recipe is listed, its card SHALL show its name, its photo if it has one, its main category, and its total time and cost tier at its default levels when they aren't blank, and SHALL link to the recipe's page.

#### Scenario: Steak card under its extra category

- **WHEN** a reader sees steak's card on the large-group category page
- **THEN** the card names the bougie category as steak's category and links to `/recipes/pan-seared-steak`

#### Scenario: Recipe without a photo

- **WHEN** a recipe with no photo is listed
- **THEN** its card shows its name and category with no broken image

#### Scenario: Time and cost on a card

- **WHEN** steak's card is listed and steak takes 30 minutes at $$ by default
- **THEN** the card shows 30 min and $$, and a recipe with no time shows no time on its card

### Requirement: Uncategorized recipes are hidden from browsing

A recipe with no category SHALL NOT appear on the home page or any category page, and SHALL still have its own page.

#### Scenario: Plain steamed rice

- **WHEN** plain steamed rice has no category
- **THEN** it isn't listed on the home page or any category page, and `/recipes/plain-steamed-rice` still shows the recipe

### Requirement: Browsing pages have titles and link previews

The home page and each category page SHALL have a title, a description and Open Graph tags from the content store.

#### Scenario: Sharing a category

- **WHEN** a category page's URL is shared on a platform that reads Open Graph tags
- **THEN** the preview shows the category's name and blurb

### Requirement: Browsing pages are accessible

The home page and category pages SHALL have no automatically detectable accessibility violations, with one main heading per page and headings for each category.

#### Scenario: Automated accessibility check

- **WHEN** an automated accessibility checker runs on the home page and a category page
- **THEN** it reports no violations
