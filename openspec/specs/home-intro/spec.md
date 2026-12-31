# home-intro Specification

## Purpose

The entrance a reader sees when they first arrive at the home page: today's dishes gathering in the middle and fanning out to their places.

## Requirements

### Requirement: The dishes gather and fan out

On arrival, today's photos SHALL stack in the middle of the loop, each appearing once it has loaded and one after another even when all are ready, then move out to their places in the loop. The loop SHALL NOT turn until they have arrived, and SHALL start from where they stopped without a jump. The movement SHALL NOT make the page scroll sideways. No spinner or progress bar SHALL be shown.

#### Scenario: First arrival

- **WHEN** a reader opens `/` for the first time in a tab
- **THEN** the photos stack in the middle, fan out, and the loop starts turning

#### Scenario: Nothing to show

- **WHEN** there are no picks
- **THEN** the page appears with no intro

### Requirement: The words make way on wide screens

On a wide window, everything but the dishes SHALL be hidden while they stack and SHALL fade in as they fan out, with the dishes passing behind the text. On a narrow window the text and controls SHALL stay visible and usable throughout, and the dishes SHALL NOT cover them. The one exception is the dish name in the middle of the circle, where the stack sits: it SHALL be hidden while they stack and fade in as they fan out.

#### Scenario: Desktop

- **WHEN** the intro plays on a wide window
- **THEN** the headline and box appear as the dishes move outwards

#### Scenario: Phone

- **WHEN** the intro plays on a phone
- **THEN** the headline and box are there from the start, the dishes fan out into the circle below, and the name in its middle fades in

### Requirement: The intro is short

With the photos and scripts ready, the intro SHALL take about 1.3 seconds from when the stack appears. The dishes SHALL start to fan out no later than 2.5 seconds after the page began loading, whether or not every photo has arrived. If the page isn't able to run the intro by then, it SHALL show normally. Nothing SHALL stay hidden because a photo or a script failed.

#### Scenario: Slow photo

- **WHEN** one photo hasn't arrived after 2.5 seconds
- **THEN** the dishes fan out and that one shows its placeholder until it loads

#### Scenario: Scripts fail to load

- **WHEN** the page's script files can't be fetched
- **THEN** the whole page is visible within 2.5 seconds

### Requirement: A reader can get past it

A press, key or scroll SHALL end the intro at once, leaving the page as if it had finished. On a wide window, a press that ends the intro SHALL NOT open or activate anything, whether the dishes are stacking or fanning out. On a narrow one it SHALL work on the text and controls as usual, and SHALL NOT open a dish. A key SHALL still do what it normally does.

#### Scenario: Click during the intro

- **WHEN** a reader clicks while the photos are stacking or fanning out on a wide window
- **THEN** the finished page shows and nothing opens

#### Scenario: Tap a control on a phone

- **WHEN** a reader taps "browse by vibe" during the intro on a phone
- **THEN** the intro ends and the sheet opens

#### Scenario: Slash during the intro

- **WHEN** a reader presses `/`
- **THEN** the finished page shows with the box focused

### Requirement: It plays once, on the plain home page

The intro SHALL play only on a full load of `/` with no query or fragment, and at most once in a browser tab. It SHALL NOT play when the reader arrives from another page of the site, or if the browser can't remember that it played.

#### Scenario: Back from a dish

- **WHEN** a reader opens a dish and comes back
- **THEN** the home page shows with no intro

#### Scenario: Search link

- **WHEN** a reader opens `/?q=cheap`
- **THEN** the answer shows with no intro

#### Scenario: Reload

- **WHEN** a reader reloads after the intro has played
- **THEN** it doesn't play again

### Requirement: The intro is optional

With reduced motion or without JavaScript there SHALL be no intro, and the page SHALL look as it does without one from the first paint. The intro SHALL NOT remove anything from what assistive technology can read.

#### Scenario: Reduced motion

- **WHEN** reduced motion is set
- **THEN** the page appears at once with the dishes in place
