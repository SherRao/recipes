# Spec Delta

## ADDED Requirements

### Requirement: A recipe page links to the meals it's part of

A recipe's page SHALL list every meal that offers the recipe in any slot, as default or alternative, in the order of the meals section, under "Part of", each linking to that meal's page with this recipe picked. A recipe in no meal SHALL show no "Part of" list.

#### Scenario: Steak is part of Steak night

- **WHEN** a reader opens pan-seared steak
- **THEN** the page says "Part of: Steak night", linking to `/meals/steak-night`

#### Scenario: Alternative opens the meal with it picked

- **WHEN** a reader opens plain steamed rice, an alternative starch in Steak night, and follows its "Part of" link
- **THEN** Steak night opens with steamed rice as the starch

#### Scenario: Recipe in no meal

- **WHEN** a reader opens mapo tofu and no meal uses it
- **THEN** no "Part of" list is shown

### Requirement: "Part of" links follow meal edits

After the meals section is saved or restored, the next load of any recipe page SHALL show "Part of" links that match the saved meals, without a build or deploy.

#### Scenario: Adding rice to a new meal

- **WHEN** the owner saves a new meal that offers plain steamed rice
- **THEN** the next load of `/recipes/plain-steamed-rice` lists that meal under "Part of"
