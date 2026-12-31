# Spec Delta

## Purpose

Lets the owner's separate admin panel read, save, restore and upload this site's content over a signed interface, on the same contract as the portfolio, while the site alone decides what content is valid and when it goes live.

## ADDED Requirements

### Requirement: Only signed requests are answered

Every content API request SHALL carry a signature over its method, path, query, timestamp and body, made with a secret the site holds. A request that is unsigned, has a wrong signature, or has a timestamp more than five minutes from the site's clock SHALL be rejected as unauthorized, and nothing SHALL be read or changed.

#### Scenario: Unsigned request

- **WHEN** a request reaches the content API with no signature
- **THEN** it is rejected as unauthorized and no content is returned

#### Scenario: Body changed after signing

- **WHEN** a signed save request arrives whose body differs from the one that was signed
- **THEN** it is rejected as unauthorized and the stored content is unchanged

#### Scenario: Old request replayed

- **WHEN** a correctly signed request arrives more than five minutes after its timestamp
- **THEN** it is rejected as unauthorized

#### Scenario: Secret rotation

- **WHEN** the site is configured with both a current and a next secret, and a request is signed with either
- **THEN** the request is accepted

### Requirement: The site speaks contract version 1

The API SHALL follow contract version 1 as defined by the `@sherrao/admin-contract` package, including the `multiselect` and `point` field kinds and save warnings, and SHALL report version 1 in its manifest. The site SHALL depend on an exact version of that package and SHALL NOT keep its own copy of the contract.

#### Scenario: Panel checks the version

- **WHEN** the admin panel reads the manifest
- **THEN** the manifest reports contract version 1

#### Scenario: Contract package drifts

- **WHEN** the installed contract package differs from the shared known-answer signature, or the site's declared version of it is not exact
- **THEN** the site's unit tests fail

### Requirement: Manifest describes how the site is edited

The API SHALL serve a manifest with the contract version, the site's name and public origin, the site, categories, scales and recipes sections with their titles, descriptions and editing layouts, the photo upload kind with its accepted types and size limit, the flags the panel can list (none yet), and whether saving and uploads are available on this deployment.

#### Scenario: Panel loads the site

- **WHEN** the admin panel requests the manifest with a valid signature
- **THEN** it receives the site, categories, scales and recipes sections with the layouts needed to render their editors, and the contract version

#### Scenario: Read-only deployment

- **WHEN** the manifest is requested from a deployment that can't save (fixture content on Vercel)
- **THEN** the manifest says saving is off and gives the reason

### Requirement: Choices in the editing layout come from current content

Where a field picks from other content (a recipe's main and extra categories, the scales it uses, the levels a line is tagged with, the level a note or override is for), the manifest SHALL list the choices as they are stored when it's requested, labelled with their current names.

#### Scenario: New category becomes pickable

- **WHEN** the owner saves a new category and then opens the recipes editor
- **THEN** the new category is offered as a main and an extra category

#### Scenario: Levels labelled by scale

- **WHEN** the panel shows the tags for a mapo tofu line
- **THEN** each choice names its scale and level, like "Richness: Fat-ass" and "Heat: Unhinged"

### Requirement: Multi-value fields use the multiselect kind

The manifest SHALL describe a field that holds several values from a fixed list as a `multiselect` field with a key, a label, an optional hint and its options (each a string value and a label). The stored value SHALL be an array of chosen option values, with no duplicates, in the options' order, and an empty array when nothing is chosen.

#### Scenario: Tagging a steak line

- **WHEN** the owner ticks Normal and Fat-ass for steak's "2 tbsp oil" line and saves
- **THEN** the line is stored with the values for Richness Normal and Richness Fat-ass, in that order

#### Scenario: Clearing a line's tags

- **WHEN** the owner unticks every level on a line and saves
- **THEN** the line is stored with an empty list of tags and is shown at every level

#### Scenario: Duplicate or unknown value

- **WHEN** a signed save sends a line whose tags repeat a value or name a level that doesn't exist
- **THEN** the save is rejected with that line's tags flagged

### Requirement: Points on images use the point kind

The manifest SHALL describe a point on an image as a `point` field naming the field that holds the image. Its stored value SHALL be an across and a down percentage, each from 0 to 100, left out when no point is set, and the site SHALL reject any other shape with the field flagged. A photo's focal point SHALL be a `point` on that photo.

#### Scenario: Focal point in the recipes layout

- **WHEN** the admin panel reads the recipes section's layout
- **THEN** each recipe's photo group has a `point` field for the focal point whose image is that photo

#### Scenario: Clearing a focal point

- **WHEN** the owner clears mapo tofu's focal point in the panel and saves
- **THEN** the photo is stored with no focal point and its crops are centred

#### Scenario: Malformed point

- **WHEN** a signed save sends a focal point stored as a single number
- **THEN** the save is rejected with that focal point flagged and the stored content is unchanged

### Requirement: Accepted saves can carry warnings

A save or restore that the site accepts MAY return warnings, each a field path and a message about something the owner should look at. A warning SHALL NOT refuse, delay or change the save, and SHALL NOT be returned for a save that is refused.

#### Scenario: Save with nothing to warn about

- **WHEN** a signed save of steak's story succeeds
- **THEN** the response has the new version and no warnings

#### Scenario: Warning on an accepted save

- **WHEN** a signed save passes every check and the site has a warning about one of its fields
- **THEN** the save is accepted and live, and the response lists the warning with that field's path

### Requirement: Sections are read for editing from the store

Reading a section SHALL return the latest stored document, not a cached copy, with its version. A stored document that fails the schema SHALL still be returned, with its problems by field path. A section never saved SHALL be reported as missing.

#### Scenario: Section that fails its schema

- **WHEN** a stored section no longer passes its schema and is read through the API
- **THEN** its stored data is returned together with each failing field path and message

#### Scenario: Unknown section

- **WHEN** a section key that the site doesn't have, like `drafts`, is requested
- **THEN** the request is answered as not found

### Requirement: Saves are validated and versioned by the site

A save SHALL be accepted only if the whole section passes the site's schema and the save is based on the current version. A rejected save SHALL leave the stored content unchanged and return why, with invalid fields by path.

#### Scenario: Invalid save

- **WHEN** a signed save sends a recipe with no name
- **THEN** the save is rejected with the recipe's name field flagged, and the stored content is unchanged

#### Scenario: Stale save

- **WHEN** a signed save is based on a version older than the stored one
- **THEN** the save is refused as a conflict and the newer content is kept

### Requirement: Saves are checked against the other sections

A save or restore SHALL be accepted only if the resulting content is consistent across sections: every category, scale and level a recipe refers to exists, and no category, scale or level still in use is removed. A refusal SHALL flag the fields at fault and name the recipes involved.

#### Scenario: Recipe points at a missing level

- **WHEN** a signed save of the recipes section tags a steak line with a Richness level that isn't in the scales section
- **THEN** the save is rejected with that line's tags flagged

#### Scenario: Scales save removes a level in use

- **WHEN** a signed save of the scales section drops the Heat level "Unhinged" while mapo tofu has lines tagged Unhinged
- **THEN** the save is refused, the message names mapo tofu, and the scales are unchanged

### Requirement: Changes made through the API go live on the next page load

After a save or restore through the API succeeds, the next request for any public page or metadata that uses that section SHALL show the new content, without a build or deploy.

#### Scenario: Recipe story saved through the API

- **WHEN** a signed save changes steak's story and succeeds
- **THEN** the next load of `/recipes/pan-seared-steak` shows the new story

#### Scenario: Level renamed through the API

- **WHEN** a signed save renames the Richness level "Fat-ass" and succeeds
- **THEN** the next load of every dish page that uses Richness shows the new name

### Requirement: Revisions are listed and restored through the API

The API SHALL list a section's earlier versions newest first, a page at a time, together with the current content. Restoring a revision SHALL make it current, recorded as a new save. A revision that no longer passes the schema or the cross-section checks SHALL NOT be restored.

#### Scenario: Restoring a revision

- **WHEN** a signed request restores an earlier revision of the recipes section
- **THEN** the site shows that revision's recipes and the replaced version appears in the history

#### Scenario: Revision that refers to a removed category

- **WHEN** a signed request restores a recipes revision that puts a recipe in a category that has since been removed
- **THEN** the restore is refused and the current content is unchanged

### Requirement: Upload authorization is issued by the site

The site SHALL authorize an upload only for the photo upload kind, an accepted image type, a size within the kind's limit, and an unguessable storage path under the photos prefix. The file SHALL be stored in the site's own file store. A deployment that can't save SHALL refuse uploads.

#### Scenario: Photo upload authorized

- **WHEN** the panel asks to upload a WebP image as a photo under the photos prefix
- **THEN** the site returns a short-lived authorization limited to that path, type and size

#### Scenario: Disallowed upload

- **WHEN** the panel asks to upload an HTML file as a photo
- **THEN** the site refuses and nothing can be stored

#### Scenario: Uploaded photo is shown on the site

- **WHEN** a photo uploaded through an authorization from the site is saved as steak's photo
- **THEN** the steak page renders it through the site's own image optimizer

### Requirement: Deployments that can't save refuse writes

A deployment reading fixture content on Vercel SHALL refuse saves, restores and uploads as unavailable and change nothing. Running locally on fixtures, saves and uploads SHALL be kept in memory until the server restarts.

#### Scenario: Save on a fixture preview

- **WHEN** a signed save reaches a Vercel deployment that reads fixtures
- **THEN** it is refused as unavailable with the reason, and nothing changes

#### Scenario: Local editing on fixtures

- **WHEN** a signed save reaches a local server reading fixtures
- **THEN** the save is accepted and the site shows it until the server restarts
