# home-page Specification

## Purpose

The first thing a reader sees: a question, a search box, a few dishes, and a short account of what the site is for, with a way into everything else.

## Requirements

### Requirement: The idle home page is two screens

The home page without a query SHALL show a first screen with the headline, one line about the site with a "why this exists" link, the search box and "browse by vibe", and a second screen, at least as tall as the window, with the owner's story, example asks and a "back to top" control.

#### Scenario: Going to the story and back

- **WHEN** a reader follows "why this exists", then "back to top"
- **THEN** the story fills the window, and then the first screen does

#### Scenario: Example ask

- **WHEN** a reader picks an example ask in the story
- **THEN** its answer is shown from the top of the page, without scroll snapping or the home page's motion

#### Scenario: Coming back

- **WHEN** a reader clears an answer, or returns from a dish page
- **THEN** the idle page works as on first load, with an empty box

### Requirement: Scrolling snaps between the two screens

On the idle home page, a wheel or touch scroll SHALL settle on one of the two screens. All content SHALL remain reachable: where either screen is taller than the window there SHALL be no snapping. Search, browse and dish pages SHALL scroll normally. With reduced motion there SHALL be no snapping or animated scrolling.

#### Scenario: Small scroll

- **WHEN** a reader scrolls down a little from the first screen
- **THEN** the page settles on the story

#### Scenario: Long story

- **WHEN** the story is taller than a small phone's window
- **THEN** every part of it can be scrolled to

#### Scenario: Keyboard

- **WHEN** a keyboard user follows "why this exists"
- **THEN** focus moves to the story, and "back to top" returns focus to the top

### Requirement: A hint says there is more

The first screen SHALL show a small "scroll for the story" link that goes away once the reader has scrolled. It MAY be left out on a window too short to hold it clear of the dishes.

#### Scenario: Scrolled

- **WHEN** a reader scrolls
- **THEN** the hint is no longer shown

### Requirement: Today's picks float around the search

The first screen SHALL show up to eight recipes' photos, each linking to its dish page, moving slowly in one evenly spaced loop, captioned "top picks". The picks and their order SHALL follow the date in the site's timezone, so readers see the same ones on a given day; after midnight the new day's SHALL appear within about an hour. They SHALL be taken only from recipes listed in a category, without repeats. Dishes SHALL NOT cover the headline, the box or the controls, before or after scripts run, except while the arrival intro (`home-intro`, in `add-home-intro`) plays on a wide window, when the dishes pass behind them.

#### Scenario: Next day

- **WHEN** the page is opened more than an hour after midnight
- **THEN** it shows that day's picks or order

#### Scenario: Fewer than eight recipes

- **WHEN** only five recipes are listed
- **THEN** five are shown once each, evenly spaced

#### Scenario: Narrow window

- **WHEN** the home page is opened on a phone
- **THEN** the loop is a circle below the search, and the dish at its top is named in the middle with its time and cost

#### Scenario: Without JavaScript

- **WHEN** scripts are off
- **THEN** the dishes stand in place as links, clear of the text, with no pause control

### Requirement: The motion can be stopped

The loop SHALL ease to a stop while a pointer or keyboard focus is on a dish, SHALL have a pause control, SHALL be turnable by dragging without opening a dish, and SHALL not move with reduced motion. A vertical swipe that starts on the loop SHALL scroll the page. With reduced motion, a wide window SHALL show every dish's name and a narrow one the top dish's; every dish link SHALL have its name for assistive technology in both.

#### Scenario: Dragging

- **WHEN** a reader drags the loop and lets go over a dish
- **THEN** the loop has turned and no dish page opens

#### Scenario: Swiping up on a phone

- **WHEN** a reader swipes up starting on a dish
- **THEN** the page scrolls towards the story

#### Scenario: Reduced motion

- **WHEN** reduced motion is set
- **THEN** the dishes stand still, and nothing covers the caption or the hint

### Requirement: Browsing by vibe

"browse by vibe" SHALL open a sheet headed "what's the vibe?" with one tile per listed category, in the owner's order, and one for all recipes, each with a photo no other tile uses where possible, its name, its count of everything listed there and its blurb ("every vibe at once." for all recipes). The sheet SHALL close with Escape, its close control or a tap outside. Without JavaScript the control SHALL lead to `/recipes`.

#### Scenario: Picking a vibe

- **WHEN** a reader picks "bougie"
- **THEN** that category's page opens

#### Scenario: All recipes

- **WHEN** a reader picks "all recipes"
- **THEN** `/recipes` shows every listed recipe grouped by category

### Requirement: All recipes have a page

`/recipes` SHALL have the heading "all recipes", list everything listed in a category grouped as the home gallery was, show the category chips with "all recipes" current, have its own title, description and link preview, be indexable, and work without JavaScript. Links that promise everything SHALL lead there.

#### Scenario: Not found

- **WHEN** a reader follows "see all recipes" on the not-found page
- **THEN** `/recipes` opens

### Requirement: The box has keyboard shortcuts

On the home page, `/` SHALL focus the box when the reader isn't typing elsewhere, and Escape in the box SHALL clear it.

#### Scenario: Slash

- **WHEN** a reader presses `/` with nothing focused
- **THEN** the box is focused and stays empty

### Requirement: The box shows example asks

The empty, unfocused box SHALL run once through the owner's example asks as its placeholder and settle on the first one. It SHALL stop when focused, and stay still with reduced motion. Its accessible name SHALL NOT change.

#### Scenario: Focused while cycling

- **WHEN** a reader focuses the box while the placeholder is changing
- **THEN** the placeholder stops changing

### Requirement: Matches show while typing

Once a reader has typed two or more characters, on the idle page or an answer, the page SHALL show matching recipes and announce their count, updating with each change, without sending the text anywhere. The word still being typed SHALL match the start of a word in a recipe's name, category or ingredients. Clearing the box SHALL bring back the idle page.

#### Scenario: Part of a word

- **WHEN** a reader has typed "mush"
- **THEN** recipes with mushrooms appear, and no network request carries the text

#### Scenario: Nothing yet

- **WHEN** nothing matches what has been typed
- **THEN** the page says so and invites the reader to keep typing or submit

### Requirement: The answer names its filters in a sentence

After a submitted request, the answer SHALL show its line as before, then a sentence naming each filter in use as a dotted word, each a link that removes that filter and names it, then the pick shown large and the other results. The pick SHALL show the same details as before, including the meal and estimate marks and the version label. With no filters there SHALL be no such sentence. Removing a filter SHALL NOT ask the AI again, SHALL keep keyboard focus and SHALL announce the new count.

#### Scenario: Dropping a word

- **WHEN** a reader taps "under 30 min" in the sentence
- **THEN** the answer updates without that filter

#### Scenario: Focus after dropping

- **WHEN** a keyboard reader drops a filter
- **THEN** focus moves to the filter that took its place, to the one before it if it was last, or to the search box if none are left

#### Scenario: Last filter

- **WHEN** a reader removes the only filter of a request with no other words
- **THEN** the idle home page returns at `/`

### Requirement: The words are the owner's content

The headline, the line under it, the story and the example asks SHALL come from the site's content and be editable from the admin panel. Content saved before these existed SHALL remain valid and show the seeded words. Each seeded ask SHALL return at least one result from the seeded recipes with AI search off.

#### Scenario: Editing the story

- **WHEN** the owner saves a changed story
- **THEN** the next load of the home page shows it without a deploy

### Requirement: The home page stays accessible

The idle page, the open sheet, results while typing and the answer SHALL have no automatically detectable accessibility violations and no sideways scrolling from 320 pixels wide, in light and dark.

#### Scenario: Automated check

- **WHEN** an accessibility checker runs on each of those states
- **THEN** it reports no violations
