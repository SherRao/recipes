# Spec Delta

## Purpose

The one page type for anything the owner cooks, called the dish page. This change covers a dish page for a single recipe; `add-meals` adds what a meal's dish page does on top. The page title is a sentence that names the version on screen ("Mapo tofu, fat-ass and unhinged, for 4.") and doubles as its controls. Under it are the photo, the story, the details, and exactly the ingredients and steps for that version, scaled to the number of people being fed.

## ADDED Requirements

### Requirement: Every recipe has a dish page

Each recipe SHALL have a dish page at `/recipes/<slug>`, whether or not it has a category. A slug that isn't a recipe SHALL be answered as not found.

#### Scenario: Opening steak

- **WHEN** a reader opens `/recipes/pan-seared-steak`
- **THEN** they see the dish page for pan-seared steak

#### Scenario: Unknown recipe

- **WHEN** a reader opens `/recipes/does-not-exist`
- **THEN** they get the site's not-found page

### Requirement: The page shows the whole recipe

The page SHALL show the recipe's photo with its alt text, its story, its details, its ingredient lines and its numbered step lines, and SHALL link to its main category if it has one. Wherever the photo is cropped, the crop SHALL keep the photo's focal point in view.

#### Scenario: Reading steak

- **WHEN** a reader opens steak
- **THEN** they see its photo, its story, its time and cost, its ingredients, its numbered steps, and a link to the bougie category

#### Scenario: Recipe with no category

- **WHEN** a reader opens plain steamed rice
- **THEN** the page shows the recipe with no category link

#### Scenario: Crop follows the focal point

- **WHEN** mapo tofu's photo has its focal point at 42% across and 46% down, and the page shows it in a crop narrower than the photo
- **THEN** the crop is placed so that point stays in view

### Requirement: The photo has no controls on a single recipe

On a recipe's dish page, the photo SHALL be shown as it is, with no spots, labels or other controls on it.

#### Scenario: Mapo tofu's photo

- **WHEN** a reader opens mapo tofu
- **THEN** its photo is shown with nothing tappable on it

### Requirement: Blank details are left out

A detail the owner left blank SHALL NOT be shown, and the page SHALL NOT show a made-up value for it. Each detail SHALL be shown once: total time and cost in the line above the title, and hands-on time, travelling well and how long it holds in a details line that is left out when all of those are blank.

#### Scenario: Each fact once

- **WHEN** a reader opens steak, which takes 30 minutes, 20 of them hands-on, at $$
- **THEN** 30 min and $$ are shown above the title, and the details line says only 20 min hands-on

#### Scenario: Rice with no time

- **WHEN** plain steamed rice has no total time
- **THEN** its page shows no time

#### Scenario: Travels well

- **WHEN** a recipe travels well and holds for 3 hours
- **THEN** its page says it travels well and holds for 3 hours

### Requirement: The title is a sentence naming the version

The page's main heading SHALL be one sentence made of the recipe's name, the name of the chosen level of each scale the recipe uses, in the recipe's scale order, and the number of servings, like "Mapo tofu, fat-ass and unhinged, for 4." A recipe with no scales SHALL read like "Plain steamed rice, for 2." The page SHALL open at every scale's default level and the recipe's own servings.

#### Scenario: Mapo tofu at its defaults

- **WHEN** a reader opens mapo tofu, which uses Richness and Heat and serves 2
- **THEN** the title reads "Mapo tofu, normal and mild, for 2."

#### Scenario: No scales

- **WHEN** a reader opens plain steamed rice, which serves 2
- **THEN** the title reads "Plain steamed rice, for 2." and every line is listed

### Requirement: The words in the title are the controls

Each level word and the servings number in the title SHALL be a control that opens a menu. Picking from a menu SHALL change the page without reloading it and SHALL rewrite the title.

#### Scenario: Turning up the heat

- **WHEN** a reader opens the "mild" word on mapo tofu and picks Unhinged
- **THEN** the title reads "Mapo tofu, normal and unhinged, for 2." and the lines change to the Unhinged version

### Requirement: Menus offer levels with their notes, and servings

A level word's menu SHALL list every level of that scale in order, mark the chosen one, and show this recipe's note for each level that has one. The servings menu SHALL offer every whole number from 1 up to four times the recipe's servings. On a phone a menu SHALL open as a bottom sheet that can also be dismissed by dragging it down, which changes nothing and returns focus to the word.

#### Scenario: Notes in the level menu

- **WHEN** a reader opens the "normal" word on steak
- **THEN** the menu lists Healthy, Normal and Fat-ass in that order, Normal is marked, and Fat-ass shows steak's Fat-ass note

#### Scenario: Servings range

- **WHEN** a reader opens the servings word on steak, which serves 2
- **THEN** the menu offers 1 to 8

#### Scenario: Dragging the sheet away

- **WHEN** a reader on a phone opens the "normal" word on steak and drags the sheet down, or flicks it
- **THEN** the sheet closes, the title still reads "normal", and focus is back on the word; a short, slow drag lets the sheet spring back instead

### Requirement: The title is the only set of controls

The controls SHALL look like words in the sentence, marked only by an underline, and SHALL NOT be drawn as buttons, pills or toggles. The page SHALL NOT offer a second set of level or servings controls outside the title and its bar.

#### Scenario: Looking for toggles

- **WHEN** a reader opens steak
- **THEN** the only way to change Richness or servings is the title's "normal" and "2" words, or the same words in the bar

### Requirement: Levels show only the matching lines

When the reader picks a level, the page SHALL show only the ingredient and step lines that match the chosen level on every scale they're tagged for. Step numbers SHALL follow the lines shown.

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

For each scale, the page SHALL show the note for the chosen level, if the recipe has one, as plain text with the ingredients. The details SHALL follow the chosen levels' time and cost overrides.

#### Scenario: Fat-ass note and cost

- **WHEN** a reader sets steak's Richness to Fat-ass
- **THEN** the Fat-ass note is shown with the ingredients and the cost changes from $$ to $$$

#### Scenario: Level with no note

- **WHEN** a reader sets steak's Richness to Normal and steak has no note for Normal
- **THEN** no note is shown for Richness

### Requirement: Servings multiply quantities

Every quantity, including both ends of a range, SHALL be multiplied by the chosen servings divided by the recipe's servings. Lines without a quantity SHALL be unchanged.

#### Scenario: Doubling steak

- **WHEN** steak serves 2 and the reader picks 4 from the servings word
- **THEN** the title ends "for 4.", "2 tbsp oil" reads "4 tbsp oil", "salt, to taste" is unchanged, the ingredients say they're scaled from 2 and the method says cook times stay the same

#### Scenario: At the recipe's own servings

- **WHEN** steak is shown for 2, its own servings
- **THEN** nothing under the Ingredients and Method headings repeats the servings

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

### Requirement: The title follows the reader as a bar

When the title has scrolled out of view, the page SHALL show a slim bar with the same sentence and the same controls, at the top of the screen on wide screens and at the bottom on narrow screens, within thumb reach. The bar SHALL go away when the title is back in view. A change made from the bar SHALL change the title and the page exactly as from the title.

#### Scenario: Changing the heat mid-recipe on a phone

- **WHEN** a reader on a phone has scrolled mapo tofu to its steps and picks Spicy from the bar at the bottom of the screen
- **THEN** the steps change to the Spicy version, the bar and the title both say "spicy", and the reader stays at the steps

#### Scenario: Back at the top

- **WHEN** the reader scrolls back up until the title is in view
- **THEN** the bar is hidden

### Requirement: The chosen version can be shared

The page's address SHALL reflect the chosen levels and servings, and opening that address SHALL show the same version. Unknown or invalid values in the address SHALL fall back to the defaults.

#### Scenario: Sharing fat-ass steak for four

- **WHEN** a reader sets steak to Fat-ass and 4 servings and shares the address
- **THEN** someone opening it sees steak at Fat-ass for 4 servings, and the title reads "Pan-seared steak, fat-ass, for 4."

#### Scenario: Bad value in the address

- **WHEN** someone opens steak with an unknown Richness level in the address
- **THEN** steak shows at Normal

### Requirement: The recipe works without JavaScript

Without JavaScript, the page SHALL show the recipe at every scale's default level and the recipe's own servings, with the title as a plain sentence and every line that matches the defaults.

#### Scenario: Scripts blocked

- **WHEN** a reader opens mapo tofu with JavaScript off
- **THEN** they see "Mapo tofu, normal and mild, for 2." and the Normal and Mild version, with its ingredients and numbered steps

### Requirement: Title words work by keyboard and screen reader

The title SHALL read as one sentence to screen readers. Each word that is a control SHALL be a menu button named by its word, usable with a keyboard alone, and closing its menu SHALL return focus to the word at once. A closing menu MAY animate out, but SHALL be unreachable by keyboard and screen readers from the moment it closes. The bar SHALL be unreachable while it's hidden. Changes to the lines shown SHALL be announced to screen readers.

#### Scenario: Keyboard only

- **WHEN** a reader moves to the "normal" word on steak with the keyboard, opens it and picks Fat-ass
- **THEN** the lines change, focus returns to the word, now "fat-ass", and a screen reader hears that the recipe now shows the Fat-ass version

#### Scenario: Escape

- **WHEN** a keyboard user opens the servings menu and presses Escape
- **THEN** the menu closes, nothing changes, and focus is back on the servings word

### Requirement: Dish pages have no detectable accessibility violations

The page SHALL have no automatically detectable accessibility violations, with menus closed or open and with the bar showing.

#### Scenario: Automated accessibility check

- **WHEN** an automated accessibility checker runs on steak at its default, at Fat-ass with a menu open, and scrolled with the bar showing
- **THEN** it reports no violations

### Requirement: Dish pages have titles and link previews

Each recipe's dish page SHALL have the recipe's name as its document title, a description taken from the start of its story, and Open Graph tags that use its photo.

#### Scenario: Sharing steak

- **WHEN** steak's URL is shared on a platform that reads Open Graph tags
- **THEN** the preview shows "Pan-seared steak", the start of its story and its photo
