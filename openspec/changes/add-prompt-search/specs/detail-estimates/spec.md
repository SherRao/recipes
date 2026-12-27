# Spec Delta

## Purpose

Fills the details the owner left blank (time, cost, whether a dish travels) with AI estimates made from the recipe's own text, always marked as estimates and always second to the owner's values, so search and pages have something useful to show without the owner filling in every number.

## ADDED Requirements

### Requirement: Blank recipe details are estimated after a save

After a save or restore of the recipes section succeeds, the site SHALL estimate, for each recipe whose estimates are missing or out of date, every blank detail among total time, hands-on time, cost tier, travels well and hours it holds, from the recipe's text. The save's response SHALL NOT wait for this.

#### Scenario: Saving a recipe with no time

- **WHEN** the owner saves plain steamed rice with no total time
- **THEN** the save answers at once, and shortly after, rice has an estimated total time

#### Scenario: Owner filled everything

- **WHEN** a recipe has every estimable detail filled in by the owner
- **THEN** no estimate is requested for it

### Requirement: Estimates are made from the recipe text only

An estimate SHALL be made from the recipe's name, story, servings, ingredients and steps at its default levels, and the details the owner did fill in. Nothing else SHALL be sent. An estimate SHALL be checked before it's kept: values out of range, a hands-on time above the total, or hours held for a dish that doesn't travel SHALL be dropped.

#### Scenario: Inconsistent estimate

- **WHEN** an estimate for a recipe with an owner total time of 20 minutes gives 35 minutes hands-on
- **THEN** the hands-on estimate is dropped and that detail stays blank

### Requirement: Estimates are stored apart from content

Estimates SHALL be stored outside the content sections, so making or replacing them SHALL NOT create a revision, change a section's version, or appear in a section's history.

#### Scenario: Estimate arrives during editing

- **WHEN** an estimate is stored while the owner has the recipes editor open
- **THEN** the owner's next save of recipes isn't refused as stale

### Requirement: Estimates follow the recipe they were made for

Each estimate SHALL be tied to a fingerprint of what it was made from. When a recipe's text or owner-entered details change (other than by confirming one of its estimates), its old estimates SHALL stop being shown and new ones SHALL be made. Estimates for removed recipes SHALL NOT be shown.

#### Scenario: Recipe rewritten

- **WHEN** the owner changes mapo tofu's steps and saves
- **THEN** its old estimates are no longer shown, and new ones are made from the new steps

#### Scenario: Confirming one of several

- **WHEN** rice has estimated total time and cost and the owner confirms only the time
- **THEN** the cost stays shown as the same estimate, and no new estimate is requested for it

#### Scenario: Unrelated edit

- **WHEN** the owner changes only mapo tofu's photo
- **THEN** its estimates are kept and no new estimate is requested

### Requirement: A failed estimate leaves the detail blank

If an estimate can't be made (the AI is off, fails, times out, refuses, gives an unusable answer, or the daily estimate budget is reached), the detail SHALL stay blank, and the site SHALL try again on a later save, a limited number of times per version of the recipe.

#### Scenario: AI unavailable during a save

- **WHEN** the owner saves a recipe with a blank cost while the AI is failing
- **THEN** the save succeeds, the recipe's cost stays blank, and the estimate is attempted again after a later save

### Requirement: Owner values always win

An owner-entered detail, including a level override, SHALL always be used instead of an estimate. An estimate SHALL only fill a detail that has no owner value at the levels being shown.

#### Scenario: Owner fills in an estimated detail

- **WHEN** steak's total time was estimated at ~40 min and the owner then sets it to 30 minutes
- **THEN** steak shows 30 min, not marked as an estimate, everywhere

#### Scenario: Level override over an estimate

- **WHEN** steak's base cost is an estimate of ~$$ and the owner set its Fat-ass cost to $$$
- **THEN** steak shows ~$$ at Healthy and Normal, and $$$ unmarked at Fat-ass

### Requirement: Meal details use their dishes' estimates

Where a meal's detail is worked out from its dishes and a dish's detail is blank but estimated, the estimate SHALL be used, and the meal's resulting detail SHALL be marked as an estimate. Owner-set meal values SHALL win. Meals SHALL NOT be sent to the AI.

#### Scenario: Steak night with estimated rice

- **WHEN** plain steamed rice has an estimated total time of ~25 min and is picked as Steak night's starch
- **THEN** Steak night's total time is worked out using it and shown as an estimate

### Requirement: Estimates are always marked as estimates

Wherever a detail is shown (dish pages, recipe and meal cards, and the answer's pick and results), an estimated value SHALL be marked visibly, like "~45 min" or "~$$", and for screen readers as estimated, and the page SHALL explain the mark. An estimate SHALL never be shown as the owner's value.

#### Scenario: Estimated time on a dish page

- **WHEN** a reader opens plain steamed rice and its total time is an estimate of 25 minutes
- **THEN** the page shows "~25 min", a screen reader hears "about 25 minutes, estimated", and the page explains what "~" means

#### Scenario: Estimated cost on a card

- **WHEN** a recipe card is shown for a recipe whose cost tier is an estimate of $$
- **THEN** the card shows "~$$"

### Requirement: New estimates go live without a deploy

After the run that follows a save or confirmation stores estimates, the next load of every page and search that shows those details SHALL show them, without a build or deploy. Estimates stored by the one-off backfill script MAY first appear with the next deployment.

#### Scenario: Estimate lands

- **WHEN** an estimate for rice's total time is stored
- **THEN** the next load of `/recipes/plain-steamed-rice` and of search results for rice show "~25 min"

### Requirement: The admin panel lists estimates

The manifest SHALL offer an "Estimated details" flag and a generated estimates section listing every current estimate with the recipe's name, the detail and the value, each marked as still an estimate, so the admin panel's flag list shows them all without any admin change.

#### Scenario: Owner reviews estimates

- **WHEN** the owner opens the "Estimated details" flag in the admin panel
- **THEN** every current estimate is listed, like "Plain steamed rice: total time ~25 min", each linking to its entry in the estimates section

### Requirement: Confirming an estimate makes it the owner's value

Saving the estimates section with an entry no longer marked as an estimate SHALL copy that value into the recipe's details as an owner value, through a normal checked and versioned save of the recipes section. Other edits to the estimates section SHALL be ignored, and a save based on an old list SHALL be refused as a conflict.

#### Scenario: Confirming rice's time

- **WHEN** the owner unticks "Still an estimate" on "Plain steamed rice: total time ~25 min" and saves
- **THEN** rice's total time is stored as 25 minutes in the recipes section, a recipes revision is recorded, and rice shows "25 min" unmarked

#### Scenario: Stale estimates list

- **WHEN** the owner saves the estimates section after the list changed since it was loaded
- **THEN** the save is refused as a conflict and nothing is copied

### Requirement: The estimates section has no history

The estimates section SHALL report no revisions, and restoring one SHALL be refused, because it's generated from the stored estimates rather than saved.

#### Scenario: History of estimates

- **WHEN** the admin panel lists the estimates section's revisions
- **THEN** the list is empty
