/*
 * Normalizing text for search (add-prompt-search design.md Decisions 5 and 7). Requests are compared after this, so
 * "Bougie recipes in 30 mins!" and "bougie recipes in 30 mins" are one request for the cache and the parsers.
 */

/** The most characters of a request that are used. */
export const MAX_REQUEST = 200;

/** NFKD with the accents taken off, lowercase, with every run of whitespace one space. */
const fold = (text: string) =>
    text
        .normalize("NFKD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .replace(/[‘’]/g, "'")
        .replace(/[“”]/g, '"')
        .replace(/\s+/g, " ")
        .trim();

/**
 * A request as search reads it: its first 200 characters, folded (accents, case, spaces), without trailing
 * punctuation. Words, `$` signs and hyphens inside it stay, since the keyword parser reads them.
 */
export const normalizeRequest = (request: string) =>
    fold(request.slice(0, MAX_REQUEST))
        .replace(/[\s\p{P}]+$/u, "")
        .slice(0, MAX_REQUEST);

/**
 * Text for matching (names, category names, ingredients and the terms they're matched with): folded, with
 * punctuation turned into spaces except inside numbers ("1.5", "2,000"), so "Fat-ass" and "fat ass" match.
 */
export const normalizeText = (text: string) =>
    fold(text)
        .replace(/(?<!\d)[\p{P}\p{S}]|[\p{P}\p{S}](?!\d)/gu, " ")
        .replace(/\s+/g, " ")
        .trim();

/** The words of normalized text. */
export const words = (text: string) => (text ? text.split(" ") : []);
