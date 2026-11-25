# Spec Delta

## Purpose

Lets readers ask for food in their own words, like "bougie recipes that i can make in 30 mins", and get the owner's recipes and meals that fit, with the request shown as filters they can adjust, share and trust, at a cost the owner controls.

## ADDED Requirements

### Requirement: One search box takes requests in plain words

Every page SHALL have a labelled search box that accepts a request of up to 200 characters in plain words and opens the search page with the results. The search page SHALL show the request in the box.

#### Scenario: Searching from a recipe page

- **WHEN** a reader on `/recipes/mapo-tofu` types "bougie recipes that i can make in 30 mins" into the search box and submits
- **THEN** the search page opens with that request in the box and the matching results below it

#### Scenario: Request that is too long

- **WHEN** a reader submits a request longer than 200 characters
- **THEN** only the first 200 characters are used

### Requirement: Requests are turned into filters

The site SHALL turn a request into filters drawn from a fixed set: kind (recipe or meal), categories, maximum total time, maximum hands-on time, a cost tier range, ingredients to include, ingredients to exclude, serves at least N, travels well for at least N hours, scale levels, and keywords. The AI SHALL only produce filters; it SHALL NOT choose, order or invent results.

#### Scenario: Bougie in 30 minutes

- **WHEN** a reader searches "bougie recipes that i can make in 30 mins"
- **THEN** the filters include the bougie category and a maximum total time of 30 minutes

#### Scenario: Cheap and fancy instant ramen

- **WHEN** a reader searches "recipes with instant ramen that are cheap AND fancy"
- **THEN** the filters include instant ramen as an ingredient, the lowest cost tier, and the category for instant food made bougie

#### Scenario: Potluck that survives a drive

- **WHEN** a reader searches "potluck dish i can make in less than 6 hrs and will last a 2hr drive"
- **THEN** the filters include a maximum total time of 360 minutes and travels well for at least 2 hours

#### Scenario: Expensive and quick

- **WHEN** a reader searches "super expensive steak dinner quick"
- **THEN** the filters include the $$$ cost tier, a maximum total time of 30 minutes for "quick", and steak as a keyword

### Requirement: Filters only name things the site has

Categories and scale levels in the filters SHALL be ones that exist in the content when the request is made. Anything else the AI returns SHALL be dropped, and numbers outside sensible bounds SHALL be dropped, before any filtering happens.

#### Scenario: Category that doesn't exist

- **WHEN** the AI's answer names a category slug that isn't in the categories section
- **THEN** that category is dropped and the other filters are still applied

#### Scenario: New category is understood

- **WHEN** the owner saves a new category and a reader then searches using words from its name
- **THEN** the new category can appear in the filters without any code change

### Requirement: Results are filtered and ranked by the site's own code

Results SHALL be every recipe and meal that passes every filter, ranked by a fixed rule, so the same filters on the same content always give the same results in the same order. Recipes and meals with no category SHALL be included. Results SHALL include both kinds unless a kind filter is set.

#### Scenario: Same filters twice

- **WHEN** two readers open the same search address on unchanged content
- **THEN** they see the same results in the same order

#### Scenario: Uncategorized recipe is findable

- **WHEN** a reader searches "steamed rice"
- **THEN** plain steamed rice is in the results even though it has no category

#### Scenario: Meals in results

- **WHEN** a reader searches "steak" with no kind filter
- **THEN** both pan-seared steak and Steak night are in the results, and Steak night is marked as a meal

### Requirement: Each filter has a fixed meaning

Time filters SHALL pass when the entry's time is at or below the limit; cost when its tier is in the range; serves when it serves at least N as written; travels when it travels well and holds at least N hours; includes when a shown ingredient matches every included term; excludes when no shown ingredient matches; categories when any one matches; keywords when each matches a name, category or ingredient.

#### Scenario: Excluded ingredient

- **WHEN** a reader's filters exclude mushrooms and a recipe lists mushrooms at every level
- **THEN** that recipe isn't in the results

#### Scenario: Unknown detail doesn't match

- **WHEN** a filter sets a maximum total time and a recipe has no total time, owner-entered or estimated
- **THEN** that recipe isn't in the results for that filter

#### Scenario: Estimated detail matches

- **WHEN** a filter sets a maximum total time of 30 minutes and a recipe's only total time is an estimate of 25 minutes
- **THEN** the recipe is in the results and its time is shown as an estimate

### Requirement: Scale levels are part of matching

A level filter SHALL match only entries that use that level's scale, evaluated at that level. For scales not named, an entry SHALL match if any combination of its levels passes every filter, using that combination's lines and its time and cost overrides. The result SHALL link to the matching version.

#### Scenario: Fat-ass request

- **WHEN** a reader searches "fat-ass steak"
- **THEN** pan-seared steak is in the results, labelled as its Fat-ass version, and links to steak with Richness set to Fat-ass

#### Scenario: Expensive steak via its level

- **WHEN** steak costs $$ by default and $$$ at Fat-ass, and a reader's filters ask for $$$
- **THEN** steak is in the results and links to its Fat-ass version

#### Scenario: Excluding butter

- **WHEN** a reader's filters exclude butter, and steak uses butter only at Fat-ass
- **THEN** steak is in the results at its default version

#### Scenario: Level for a scale the recipe doesn't use

- **WHEN** a reader searches "healthy" and plain steamed rice uses no scales
- **THEN** plain steamed rice isn't in the results for the Healthy filter

### Requirement: Meals are matched as their default plate

A meal SHALL be matched on its default plate, using the ingredients its dishes show with the meal's adjustments and the details worked out for that plate and the chosen levels, and SHALL link to the meal at those levels.

#### Scenario: Steak night with butter excluded

- **WHEN** a reader's filters exclude butter and Steak night's default plate uses butter at every level
- **THEN** Steak night isn't in the results

### Requirement: Filters are shown as chips

Each filter in use SHALL be shown as a chip with a plain-words label, like "under 30 min", "$ only", "with instant ramen", "Richness: Fat-ass" or "meals only". Each chip SHALL be removable, and time, serves, hours and cost chips SHALL be editable, without asking the AI again.

#### Scenario: Removing a chip

- **WHEN** a reader removes the "under 30 min" chip
- **THEN** the results update to the remaining filters with no new AI request

#### Scenario: Editing a time chip

- **WHEN** a reader changes the "under 30 min" chip to 45 minutes
- **THEN** the chip reads "under 45 min" and the results update with no new AI request

### Requirement: Searches can be shared

The search page's address SHALL hold the request and every filter. Scale levels SHALL be written in the address the same way as on recipe and meal pages, and no other key SHALL reuse a recipe or meal page's address word with a different meaning. Opening an address that holds filters SHALL show the same filters and results without asking the AI. An address with only a request SHALL be interpreted as a new search. Invalid filter values in an address SHALL be ignored.

#### Scenario: Sharing a search

- **WHEN** a reader shares the address of a search with chips "bougie" and "under 30 min"
- **THEN** someone opening it sees the same chips and results, and no AI request is made

#### Scenario: Level written like a recipe page

- **WHEN** a search has the "Richness: Fat-ass" chip
- **THEN** its address carries `richness=fat-ass`, the same as the address of steak's Fat-ass version

#### Scenario: Bad value in a shared address

- **WHEN** someone opens a search address with a cost range of "7"
- **THEN** that filter is ignored and the rest apply

### Requirement: No results suggests dropping one filter

When no entry passes every filter, the page SHALL say so and offer to drop the single filter whose removal brings back the most results, naming it and how many results it brings back. If no single removal helps, the page SHALL suggest a shorter request.

#### Scenario: Too strict

- **WHEN** a reader's filters are "bougie", "under 10 min" and "$ only" and nothing passes them all, but 3 entries pass without "under 10 min"
- **THEN** the page offers to drop "under 10 min" to see 3 results

### Requirement: Plain words skip the AI

A request of one or two words that all match a recipe or meal name, a category name, an ingredient or a scale level SHALL be answered with keyword search, without an AI request.

#### Scenario: One word

- **WHEN** a reader searches "ramen"
- **THEN** results come from keyword search and no AI request is made

### Requirement: Keyword search is the fallback

When the AI is turned off, not configured, slower than its time limit, failing, refuses, gives an unusable answer, or is over a limit, the site SHALL answer with keyword search over names, category names and ingredients, recognize level names, category names, cost words and times written as numbers. When the AI was expected but not used, the page SHALL say the results are plain matches.

#### Scenario: AI times out

- **WHEN** the AI doesn't answer within its time limit
- **THEN** the reader gets keyword results with a short note that the smart search wasn't available, and no error page

#### Scenario: AI refuses

- **WHEN** the AI declines to answer a request
- **THEN** the reader gets keyword results for it

#### Scenario: AI turned off

- **WHEN** the site runs with the AI turned off and a reader searches "fat-ass steak under 45 min"
- **THEN** the chips are "Richness: Fat-ass", "under 45 min" and "steak", from keyword parsing

### Requirement: Identical requests are answered from a cache

Requests SHALL be compared after normalizing case, accents, spacing and trailing punctuation. A request identical to an earlier one, asked against the same categories and scales, SHALL reuse the earlier filters without an AI request and without counting against any limit, for up to 30 days.

#### Scenario: Same request with different capitals

- **WHEN** one reader searches "Bougie recipes in 30 mins!" and another later searches "bougie recipes in 30 mins"
- **THEN** the second search makes no AI request and shows the same filters

#### Scenario: Categories changed

- **WHEN** the owner saves the categories section after a request was cached
- **THEN** the next identical request is interpreted again

### Requirement: AI requests are rate limited per visitor

Each visitor SHALL be limited to a set number of AI-interpreted searches per minute and per day. A search over the limit SHALL get keyword results with a note, not an error. Cached and keyword searches SHALL NOT count.

#### Scenario: Too many searches

- **WHEN** a visitor makes more AI-interpreted searches in a minute than the limit allows
- **THEN** the extra searches get keyword results with a note to try again shortly

### Requirement: Daily AI use is capped

Search SHALL stop making AI requests for the rest of the day (UTC) once the day's AI requests or estimated spend reach their configured caps, and SHALL use keyword search until then. Spend SHALL be counted from each response's reported token usage.

#### Scenario: Budget reached

- **WHEN** the day's estimated search spend reaches its cap
- **THEN** every later search that day gets keyword or cached results and no AI request is made

### Requirement: Search requests stay private

The site SHALL send only the request text, plus its own categories and scales, to the AI, with no address, cookie or other identifier. The site SHALL NOT store request text; the cache SHALL keep only a one-way fingerprint and the filters, and rate limits only salted hashes of visitors' addresses, kept no longer than two days.

#### Scenario: What the cache holds

- **WHEN** a request has been cached
- **THEN** the stored record holds a fingerprint of the request and its filters, and not the request text

#### Scenario: What the AI receives

- **WHEN** a search is sent to the AI
- **THEN** the request carries the search text and the site's categories and scales only

### Requirement: Search pages aren't indexed

The search page SHALL ask search engines not to index it or follow requests through it, so crawlers don't spend the AI budget.

#### Scenario: Crawler visits a search address

- **WHEN** a crawler reads `/search` or `robots.txt`
- **THEN** it is told not to index or crawl search addresses

### Requirement: Search works without JavaScript

Without JavaScript, submitting the search box SHALL show results and chips, and each chip SHALL be a link to the same search without that filter.

#### Scenario: Scripts blocked

- **WHEN** a reader with JavaScript off searches "bougie recipes that i can make in 30 mins"
- **THEN** they see the results and the chips, and following a chip's link removes it

### Requirement: Search is accessible

The search box SHALL be a labelled search landmark usable by keyboard alone. While a request is being interpreted the page SHALL show and announce that it's working. Result counts and changes SHALL be announced. Each chip's remove control SHALL name its filter. The page SHALL have no automatically detectable accessibility violations.

#### Scenario: Removing a chip by keyboard

- **WHEN** a keyboard user tabs to "Remove filter: under 30 min" and presses Enter
- **THEN** the chip is removed, focus moves to the next chip or the results heading, and a screen reader hears the new result count

#### Scenario: Automated accessibility check

- **WHEN** an automated accessibility checker runs on the search page with results, with no results, and with the fallback note
- **THEN** it reports no violations
