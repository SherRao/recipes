# Spec Delta

## Purpose

Shows one recipe the way the owner would explain it: its story and photo, then exactly the ingredients and steps for the version the reader picks on each scale, scaled to the number of people they're feeding.

## ADDED Requirements

### Requirement: Every recipe has a page

Each recipe SHALL have a page at `/recipes/<slug>`, whether or not it has a category. A slug that isn't a recipe SHALL be answered as not found.

#### Scenario: Opening steak

- **WHEN** a reader opens `/recipes/pan-seared-steak`
- **THEN** they see the pan-seared steak recipe

#### Scenario: Unknown recipe

- **WHEN** a reader opens `/recipes/does-not-exist`
- **THEN** they get the site's not-found page

### Requirement: The page shows the whole recipe

The page SHALL show the recipe's name, its story, its photo with alt text if it has one, its details, its ingredient lines and its numbered step lines, and SHALL link to its main category if it has one.

#### Scenario: Reading steak

- **WHEN** a reader opens steak
- **THEN** they see its name, its story, its photo, how many it serves, its time and cost, its ingredients, its numbered steps, and a link to the bougie category

#### Scenario: Recipe with no category

- **WHEN** a reader opens plain steamed rice
- **THEN** the page shows the recipe with no category link

### Requirement: Blank details are left out

A detail the owner left blank SHALL NOT be shown, and the page SHALL NOT show a made-up value for it.

#### Scenario: Rice with no time

- **WHEN** plain steamed rice has no total time
- **THEN** its page shows no time

#### Scenario: Travels well

- **WHEN** a recipe travels well and holds for 3 hours
- **THEN** its page says it travels well and holds for 3 hours

### Requirement: One toggle per scale, starting at the default

The page SHALL show one toggle for each scale the recipe uses, in the recipe's order, offering every level of that scale in order and starting at the scale's default level. A recipe with no scales SHALL show no toggles.

#### Scenario: Mapo tofu toggles

- **WHEN** a reader opens mapo tofu, which uses Richness and Heat
- **THEN** they see a Richness toggle set to Normal and a Heat toggle set to Mild

#### Scenario: No scales

- **WHEN** a reader opens plain steamed rice
- **THEN** no toggles are shown and every line is listed

### Requirement: Toggles show only the matching lines

When the reader picks a level, the page SHALL show only the ingredient and step lines that match the chosen level on every scale they're tagged for, without reloading the page. Step numbers SHALL follow the lines shown.

#### Scenario: Steak at Healthy

- **WHEN** a reader sets steak's Richness to Healthy
- **THEN** the ingredients show sirloin and 1 tsp of oil, the steps show a basic sear, and no butter baste appears

#### Scenario: Steak at Fat-ass

- **WHEN** a reader sets steak's Richness to Fat-ass
- **THEN** the ingredients show a bone-in ribeye, oil, butter, garlic, thyme and rosemary, and the steps include searing in oil and basting in the infused butter

#### Scenario: Mapo tofu on two scales

- **WHEN** a reader sets mapo tofu to Richness Healthy and Heat Unhinged
- **THEN** only lines that match Healthy for Richness and Unhinged for Heat (or aren't tagged for them) are shown, and the steps are numbered from 1 without gaps

### Requirement: The chosen level's note and details are shown

For each scale, the page SHALL show the note for the chosen level if the recipe has one. The details SHALL follow the chosen levels' time and cost overrides.

#### Scenario: Fat-ass note and cost

- **WHEN** a reader sets steak's Richness to Fat-ass
- **THEN** the Fat-ass note is shown and the cost changes from $$ to $$$

#### Scenario: Level with no note

- **WHEN** a reader sets steak's Richness to Normal and steak has no note for Normal
- **THEN** no note is shown for Richness

### Requirement: Servings scaler multiplies quantities

The page SHALL let the reader choose how many servings to make, a whole number from 1 up to four times the recipe's servings, starting at the recipe's servings. Every quantity, including both ends of a range, SHALL be multiplied by the chosen servings divided by the recipe's servings. Lines without a quantity SHALL be unchanged.

#### Scenario: Doubling steak

- **WHEN** steak serves 2 and the reader picks 4 servings
- **THEN** "2 tbsp oil" reads "4 tbsp oil" and "salt, to taste" is unchanged

#### Scenario: Scaling a range

- **WHEN** a recipe calls for 2 to 3 cloves of garlic for 2 servings and the reader picks 4
- **THEN** the line reads 4 to 6 cloves of garlic

### Requirement: Quantities read like a recipe

Quantities SHALL be shown as whole numbers or common fractions (halves, thirds, quarters, eighths) when they're within a small tolerance of one, and otherwise rounded to at most two decimals, in the unit as written. The page SHALL NOT convert between unit systems.

#### Scenario: Halving

- **WHEN** a recipe calls for 1 cup for 2 servings and the reader picks 1 serving
- **THEN** the line reads "½ cup"

#### Scenario: No conversion

- **WHEN** a recipe lists 400 g of tofu
- **THEN** the page shows grams and offers no conversion to ounces

### Requirement: The chosen version can be shared

The page's address SHALL reflect the chosen levels and servings, and opening that address SHALL show the same version. Unknown or invalid values in the address SHALL fall back to the defaults.

#### Scenario: Sharing fat-ass steak for four

- **WHEN** a reader sets steak to Fat-ass and 4 servings and shares the address
- **THEN** someone opening it sees steak at Fat-ass for 4 servings

#### Scenario: Bad value in the address

- **WHEN** someone opens steak with an unknown Richness level in the address
- **THEN** steak shows at Normal

### Requirement: The recipe works without JavaScript

Without JavaScript, the page SHALL show the recipe at every scale's default level and the recipe's own servings, with every line that matches the defaults.

#### Scenario: Scripts blocked

- **WHEN** a reader opens mapo tofu with JavaScript off
- **THEN** they see the Normal and Mild version, with its ingredients and numbered steps

### Requirement: Recipe controls are accessible

Each scale toggle SHALL be a labelled group of choices and the servings scaler SHALL be a labelled control, all usable with a keyboard alone. Changes to the lines shown SHALL be announced to screen readers. The page SHALL have no automatically detectable accessibility violations.

#### Scenario: Keyboard only

- **WHEN** a reader moves to the Richness toggle with the keyboard and picks Fat-ass
- **THEN** the lines change and a screen reader hears that the recipe now shows the Fat-ass version

#### Scenario: Automated accessibility check

- **WHEN** an automated accessibility checker runs on steak at its default and at Fat-ass
- **THEN** it reports no violations

### Requirement: Recipe pages have titles and link previews

Each recipe page SHALL have the recipe's name as its title, a description taken from the start of its story, and Open Graph tags that use its photo when it has one.

#### Scenario: Sharing steak

- **WHEN** steak's URL is shared on a platform that reads Open Graph tags
- **THEN** the preview shows "Pan-seared steak", the start of its story and its photo
