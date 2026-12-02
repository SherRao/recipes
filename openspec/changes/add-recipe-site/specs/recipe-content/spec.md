# Spec Delta

## Purpose

Defines what recipes, categories, scales and the site's own copy are made of, the rules that keep them valid and consistent with each other, and how they're stored, versioned and read.

## ADDED Requirements

### Requirement: One validated content store

All site copy, categories, scales and recipes SHALL come from one content store, kept as four sections (site, categories, scales and recipes) and read through one shared schema, so changing content never requires editing a component or deploying code. Content that fails the schema SHALL never be shown.

#### Scenario: Adding a recipe

- **WHEN** a new recipe with a category is added to the content store
- **THEN** it appears in that category on the site without any code change

#### Scenario: Content store unreachable

- **WHEN** the content store can't be reached
- **THEN** the site keeps serving the last content it read successfully

### Requirement: Every save is versioned

Every save of a section SHALL record the section's previous content with a timestamp, and any recorded version SHALL be restorable as a new save.

#### Scenario: Undoing a recipe edit

- **WHEN** the owner restores the recipes section to the version before their last save
- **THEN** the site shows the earlier recipes and the undone version is still in the history

### Requirement: Fixture content needs no database

A full copy of the content SHALL ship with the code as fixtures. When the site is configured to read fixtures (the default), it SHALL read them instead of the database, so tests and CI need no database, and switching production back to fixtures is a working rollback.

#### Scenario: Running the tests without a database

- **WHEN** the unit and end-to-end tests run with no database configured
- **THEN** every page renders from the fixtures, including pan-seared steak, mapo tofu and plain steamed rice

### Requirement: A recipe is self-contained

Each recipe SHALL have a name, a slug, its story, one photo, ingredient lines, step lines and details. The photo SHALL have alt text. A recipe SHALL NOT depend on another recipe's content.

#### Scenario: Recipe with no photo

- **WHEN** a recipe is saved with no photo
- **THEN** the save is rejected and the photo field is flagged

#### Scenario: Photo without alt text

- **WHEN** a recipe is saved with a photo but no alt text
- **THEN** the save is rejected and the alt text field is flagged

#### Scenario: Recipe with no steps

- **WHEN** a recipe is saved with no ingredient lines or no step lines
- **THEN** the save is rejected and the empty list is flagged

### Requirement: A photo can have a focal point

A recipe's photo MAY have a focal point, the spot that should stay in view whenever the photo is cropped, set by clicking the photo in the admin and stored as a point: how far across and how far down the photo it is, each a percentage from 0 to 100. A stored point SHALL have both values. A photo with no focal point SHALL be treated as having it at the centre.

#### Scenario: Focal point for mapo tofu

- **WHEN** the owner clicks mapo tofu's photo 42% across and 46% down in the admin and saves
- **THEN** the save is accepted and the focal point is stored as 42 across and 46 down

#### Scenario: Focal point out of range

- **WHEN** a photo is saved with a focal point 120% across
- **THEN** the save is rejected and the across value is flagged

#### Scenario: Focal point missing a coordinate

- **WHEN** a signed save sends a photo whose focal point has an across value but no down value
- **THEN** the save is rejected and the missing down value is flagged

#### Scenario: No focal point

- **WHEN** plain steamed rice's photo has no focal point
- **THEN** the save is accepted and its crops are centred

### Requirement: Recipe slugs are unique

Each recipe's slug SHALL be unique, lowercase words joined by dashes, and SHALL be the recipe's address on the site. Renaming a recipe SHALL NOT change its slug.

#### Scenario: Two recipes with the same slug

- **WHEN** the recipes section is saved with two recipes whose slug is `pan-seared-steak`
- **THEN** the save is rejected and the second slug is flagged

#### Scenario: Renaming a recipe

- **WHEN** the owner renames "Pan-seared steak" to "Pan-seared steak, the good one"
- **THEN** its page stays at `/recipes/pan-seared-steak`

### Requirement: The owner's text is typeset when shown

Wherever the site shows text the owner typed (site copy, category names and blurbs, recipe names, stories, lines and notes, level and scale names), straight quotes SHALL be shown as curly quotes and apostrophes, three dots as an ellipsis, and a number SHALL stay on the same line as a unit after it. A quote mark right after a number SHALL stay straight, as feet or inches, unless it closes a quote. The stored content SHALL stay as the owner typed it.

#### Scenario: Apostrophes in a category name

- **WHEN** a category is named "Salads and stuff that doesn't involve any actual cooking cooking."
- **THEN** the site shows "doesn’t", and the content API still returns "doesn't"

#### Scenario: Measurements

- **WHEN** an ingredient's note reads `a 12" cast iron, or 1¼ inches thick`
- **THEN** the 12" keeps its straight mark and "1¼ inches" doesn't break across lines

### Requirement: Categories are the owner's own

Categories SHALL be defined by the owner, each with a name, a short label for its chip (at most 24 characters, like "bougie"), a unique slug and a blurb in the owner's voice, and SHALL be shown in the order the owner sets. Renaming a category SHALL NOT change its slug or which recipes are in it.

#### Scenario: Reordering categories

- **WHEN** the owner moves "Foods that low key are kind of mid, but like are comforting and slap." to the top and saves
- **THEN** the site lists that category first

#### Scenario: Chip label too long

- **WHEN** the owner saves a category whose short label is its whole name, "Foods that low key are kind of mid, but like are comforting and slap."
- **THEN** the save is rejected and the short label is flagged

#### Scenario: Renaming a category

- **WHEN** the owner rewords the name of the "Salads and stuff that doesn't involve any actual cooking cooking." category
- **THEN** the same recipes are still in it and its page keeps its address

### Requirement: A recipe has a main category, extra categories, or none

A recipe SHALL have at most one main category and any number of extra categories, all of which exist. The main category is the one shown on its cards and links. A recipe with extra categories SHALL have a main category, and its main category SHALL NOT also be listed as an extra one. A recipe with no category is allowed.

#### Scenario: Steak in two categories

- **WHEN** pan-seared steak has the main category "Foods that are super bougie and annoying to make, but low key impress as fuck." and the extra category "Foods that are really good to make for a large group of people, are kind of easy to make and impress as well and everyone loves them."
- **THEN** the save is accepted and steak belongs to both categories, with the bougie one as its main

#### Scenario: Plain steamed rice with no category

- **WHEN** plain steamed rice is saved with no main and no extra categories
- **THEN** the save is accepted

#### Scenario: Extra category without a main one

- **WHEN** a recipe is saved with an extra category but no main category
- **THEN** the save is rejected and the main category field is flagged

### Requirement: Scales are shared sets of ordered levels

A scale SHALL have a name, a unique id, and at least two levels in order, each with a name and an id unique within the scale. Exactly one level of each scale SHALL be its default. Scales SHALL be defined once and shared by every recipe. Because a scale's id is its key in page addresses, it SHALL NOT be one of the site's reserved address words, like `serves`.

#### Scenario: Defining Richness

- **WHEN** the owner saves a scale "Richness" with levels Healthy, Normal and Fat-ass, Normal marked as the default
- **THEN** the save is accepted and any recipe can use Richness

#### Scenario: Two defaults

- **WHEN** the owner saves the Heat scale with both Mild and Spicy marked as the default
- **THEN** the save is rejected and the Heat levels are flagged

#### Scenario: One level

- **WHEN** the owner saves a scale with a single level
- **THEN** the save is rejected and the levels list is flagged

#### Scenario: Scale id that's an address word

- **WHEN** the owner saves a scale whose id is `serves`
- **THEN** the save is rejected and the scale's id is flagged

### Requirement: A recipe opts into scales

A recipe SHALL list the scales it uses: none, one or several, each of which exists.

#### Scenario: Mapo tofu uses two scales

- **WHEN** mapo tofu is saved using Richness and Heat
- **THEN** the save is accepted and its page offers both

#### Scenario: Plain steamed rice uses none

- **WHEN** plain steamed rice is saved with no scales
- **THEN** the save is accepted and its lines are always shown

### Requirement: Lines are tagged with scale levels

Each ingredient line and step line SHALL be taggable with levels of the scales its recipe uses. A line with no tag for a scale belongs to every level of that scale. A line SHALL be shown when, for every scale it's tagged for, the chosen level is one of its tagged levels. Tags for a scale the recipe doesn't use, or for a level that doesn't exist, SHALL be rejected.

#### Scenario: Steak oil by richness

- **WHEN** steak has "1 tsp oil" tagged Healthy, "2 tbsp oil" tagged Normal and Fat-ass, and "salt" untagged
- **THEN** with Richness at Healthy the lines shown are "1 tsp oil" and "salt", and with Richness at Fat-ass they are "2 tbsp oil" and "salt"

#### Scenario: Mapo tofu line tagged on two scales

- **WHEN** a mapo tofu line is tagged Fat-ass on Richness and Spicy and Unhinged on Heat
- **THEN** it is shown only when Richness is Fat-ass and Heat is Spicy or Unhinged

#### Scenario: Tag for a scale the recipe doesn't use

- **WHEN** a steak line is tagged Unhinged on Heat but steak only uses Richness
- **THEN** the save is rejected and that line's tags are flagged

### Requirement: Renaming a level renames it everywhere

A level SHALL be identified by its id, not its name. Changing a level's name SHALL change it in every recipe that uses it, with no edit to those recipes.

#### Scenario: Renaming Fat-ass

- **WHEN** the owner renames the Richness level "Fat-ass" to "Unreasonable" and keeps its id
- **THEN** every dish page that uses Richness says "unreasonable" in its title and its Richness menu where it said "fat-ass", with the same lines as before

### Requirement: Content in use can't be removed

Saving the categories or scales section SHALL be refused if it removes a category, scale or level that a recipe still uses. The refusal SHALL name the recipes that use it. Changing a level's id counts as removing it.

#### Scenario: Removing a level still in use

- **WHEN** the owner removes the Richness level "Fat-ass" while steak has lines tagged Fat-ass
- **THEN** the save is refused, the message names pan-seared steak, and the scales are unchanged

#### Scenario: Removing a category still in use

- **WHEN** the owner removes the "instant food" category while a recipe has it as its main or extra category
- **THEN** the save is refused and the message names that recipe

#### Scenario: Removing an unused level

- **WHEN** the owner removes a Heat level that no recipe is tagged with or has notes or overrides for
- **THEN** the save is accepted

### Requirement: Ingredients have stable ids

Each ingredient line SHALL have an id that is unique within its recipe, made of lowercase words joined by dashes. Changing an ingredient's text, amount or position SHALL NOT change its id, so other content can refer to a specific ingredient of a specific recipe by recipe slug and ingredient id.

#### Scenario: Rewording an ingredient

- **WHEN** the owner changes steak's ingredient `olive-oil` from "olive oil" to "extra virgin olive oil"
- **THEN** its id is still `olive-oil`

#### Scenario: Duplicate ingredient id

- **WHEN** a recipe is saved with two ingredient lines whose id is `salt`
- **THEN** the save is rejected and the second id is flagged

### Requirement: Quantities are numbers in a unit as written

An ingredient line SHALL have its item text and MAY have a quantity, an upper quantity for ranges, a unit and a note. Quantities SHALL be positive numbers, and an upper quantity SHALL be greater than the quantity. Units SHALL be stored as the owner wrote them, in one unit system, with no conversion.

#### Scenario: Salt to taste

- **WHEN** an ingredient line "salt, to taste" has no quantity and no unit
- **THEN** the save is accepted

#### Scenario: Garlic range

- **WHEN** an ingredient line has quantity 2, upper quantity 3, unit "cloves" and item "garlic"
- **THEN** the save is accepted

#### Scenario: Zero quantity

- **WHEN** an ingredient line is saved with a quantity of 0
- **THEN** the save is rejected and the quantity is flagged

### Requirement: Recipe details are entered by the owner

Each recipe SHALL have how many it serves, as a positive whole number, and MAY have a total time and a hands-on time in minutes, a cost tier ($, $$ or $$$), whether it travels well, and how many hours it holds. Hands-on time SHALL NOT exceed total time. A detail left blank SHALL stay blank, never invented.

#### Scenario: Details for steak

- **WHEN** steak is saved serving 2, taking 30 minutes total with 20 hands-on, at cost $$
- **THEN** the save is accepted

#### Scenario: Hands-on longer than total

- **WHEN** a recipe is saved with 40 minutes hands-on and 30 minutes total
- **THEN** the save is rejected and the hands-on time is flagged

#### Scenario: Blank time

- **WHEN** plain steamed rice is saved with no total time
- **THEN** the save is accepted and no time is shown for it

### Requirement: Levels can override time and cost

A recipe SHALL be able to set a different total time, hands-on time or cost tier for a level of a scale it uses. When several chosen levels override the same detail, the override from the scale listed later in the recipe SHALL win.

#### Scenario: Fat-ass steak costs more

- **WHEN** steak's base cost is $$ and its Fat-ass level overrides the cost to $$$
- **THEN** steak's cost is $$$ at Fat-ass and $$ at Healthy and Normal

#### Scenario: Override for a scale the recipe doesn't use

- **WHEN** steak has a time override for a Heat level but only uses Richness
- **THEN** the save is rejected and the override is flagged

### Requirement: Levels can carry a note

A recipe SHALL be able to give each level of a scale it uses at most one short note.

#### Scenario: Fat-ass note on steak

- **WHEN** steak's Fat-ass level has the note "this is a bone-in ribeye basted in way too much garlic, thyme and rosemary butter. no regrets."
- **THEN** the save is accepted and the note belongs to steak at Fat-ass

#### Scenario: Two notes for one level

- **WHEN** a recipe is saved with two notes for Richness Healthy
- **THEN** the save is rejected and the second note is flagged
