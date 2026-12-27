import { levelToken } from "@/content/schema";
import { sanitizeFilters, type Cost, type SearchFilters, type SearchVocab } from "./filters";
import { stems } from "./match";
import { normalizeRequest, normalizeText, words } from "./normalize";
import type { IndexEntry } from "./search-index";

/*
 * The keyword parser (add-prompt-search design.md Decision 7): the AI-off path and the fallback. It reads times,
 * cost words and signs, level names, category names, "meal(s)", and "with X" / "no X" / "without X"; drops stop
 * words; and keeps what's left as keywords. Weaker than the AI, but never wrong about what the site has.
 */

const STOP_WORDS = new Set(
    (
        "a an and are i im id me my can could make made that this for of the in to it is be will would last lasts " +
        "less than more under over within about some something any anything who what want wanna need recipe recipes " +
        "dish dishes food foods thing things like really super just get got hr hrs hour hours min mins minute " +
        "minutes drive dinner lunch breakfast please give show find also or but very so too i'd"
    ).split(" "),
);

/** Words that start an ingredient filter, and which list it goes in. */
const INGREDIENT_WORDS: Record<string, "include" | "exclude"> = { with: "include", no: "exclude", without: "exclude" };

/** The most words an ingredient after "with" or "no" can have. */
const MAX_INGREDIENT_WORDS = 3;

const MINUTE = String.raw`(?:min|mins|minute|minutes|m)\b`;
const NUMBER = String.raw`(\d+(?:\.\d+)?)\s*-?\s*`;
const HOURS = String.raw`(?:hr|hrs|hour|hours|h)\b`;
/** The minutes written after hours: "1 hr 30 min", "1 hour and 15 minutes". */
const AND_MINUTES = String.raw`(?:\s*(?:and\s+)?(\d+)\s*-?\s*${MINUTE})?`;

/** "will last a 2hr drive", "survives 3 hours", "a 2 hr drive": how long it has to travel, in hours. */
const TRAVEL = [
    new RegExp(
        String.raw`\b(?:last|lasts|survive|survives|hold|holds|travel|travels)\b\D{0,24}?${NUMBER}${HOURS}${AND_MINUTES}`,
    ),
    new RegExp(String.raw`${NUMBER}${HOURS}${AND_MINUTES}\s*(?:drive|car ride|ride|road trip|trip|commute)\b`),
];

const LIMIT = String.raw`(?:\b(?:under|in|within|less than|in less than)\s+)?\b`;

/** "under 45 min", "in less than 6 hrs", "1 hr 30 min": the most total time, in minutes. */
const HOURS_AND_MINUTES = new RegExp(`${LIMIT}${NUMBER}${HOURS}${AND_MINUTES}`);
const MINUTES = new RegExp(`${LIMIT}${NUMBER}${MINUTE}`);

/** A phrase's words, for matching against the request's words. */
const phrase = (text: string) => words(normalizeText(text));

/** A recognized phrase; `category` ones may also be part of an ingredient ("with instant ramen"). */
type Phrase = { words: string[]; apply: (raw: Raw) => void; category?: true };
type Raw = Required<Pick<SearchFilters, "categories" | "include" | "exclude" | "levels" | "keywords">> &
    Partial<SearchFilters>;

/** The multi-word things the parser recognizes, longest first so "mid but slaps" wins over a stray "mid". */
const phrasesFor = (vocab: SearchVocab): Phrase[] => {
    const out: Phrase[] = [];
    for (const scale of vocab.scales) {
        for (const level of scale.levels) {
            const apply = (raw: Raw) => raw.levels.push(levelToken(scale.id, level.id));
            out.push({ words: phrase(level.name), apply }, { words: phrase(level.id), apply });
        }
    }
    for (const category of vocab.categories) {
        const apply = (raw: Raw) => raw.categories.push(category.slug);
        for (const text of [category.slug, category.short, category.name]) {
            out.push({ words: phrase(text), apply, category: true });
        }
    }
    for (const word of ["meal", "meals"]) out.push({ words: [word], apply: (raw) => (raw.kind = "meal") });
    for (const word of ["cheap", "inexpensive", "budget"])
        out.push({ words: [word], apply: (raw) => (raw.costMax = 1) });
    for (const word of ["expensive", "pricey", "splurge"])
        out.push({ words: [word], apply: (raw) => (raw.costMin = 3) });
    out.push({ words: ["quick"], apply: (raw) => (raw.maxTotalMinutes ??= 30) });
    return out.filter((p) => p.words.length).sort((a, b) => b.words.length - a.words.length);
};

const matchAt = (tokens: string[], i: number, p: Phrase) => p.words.every((w, j) => tokens[i + j] === w);

/** Turns a request into filters with no AI. */
export const parseKeywords = (request: string, vocab: SearchVocab): SearchFilters => {
    const raw: Raw = { categories: [], include: [], exclude: [], levels: [], keywords: [] };
    let text = ` ${normalizeRequest(request)} `;

    for (const pattern of TRAVEL) {
        const m = pattern.exec(text);
        if (m) {
            raw.travelsHours = Math.round((Number(m[1]) + Number(m[2] ?? 0) / 60) * 100) / 100;
            text = text.replace(m[0], " ");
            break;
        }
    }
    const hours = HOURS_AND_MINUTES.exec(text);
    const minutes = MINUTES.exec(text);
    // Whichever comes first; "1 hr 30 min" is one time, found from its hours.
    const time = hours && (!minutes || hours.index <= minutes.index) ? hours : minutes;
    if (time) {
        raw.maxTotalMinutes = Math.round(
            time === hours ? Number(time[1]) * 60 + Number(time[2] ?? 0) : Number(time[1]),
        );
        text = text.replace(time[0], " ");
    }
    // Dollar signs, on their own: "$" is $ only, "$$" $$ only, "$$$" $$$.
    text = text.replace(/(?<=\s)(\${1,3})(?=\s)/g, (signs) => {
        raw.costMin = raw.costMax = signs.length as Cost;
        return " ";
    });

    const tokens = words(normalizeText(text));
    const phrases = phrasesFor(vocab);
    // An ingredient ends at a stop word, another "with" or "no", or a level, cost or kind word.
    const endsIngredient = (i: number) =>
        STOP_WORDS.has(tokens[i]) ||
        Boolean(INGREDIENT_WORDS[tokens[i]]) ||
        phrases.some((p) => !p.category && matchAt(tokens, i, p));

    for (let i = 0; i < tokens.length;) {
        const known = phrases.find((p) => matchAt(tokens, i, p));
        if (known) {
            known.apply(raw);
            i += known.words.length;
            continue;
        }
        const list = INGREDIENT_WORDS[tokens[i]];
        if (list) {
            const item: string[] = [];
            let j = i + 1;
            while (j < tokens.length && item.length < MAX_INGREDIENT_WORDS && !endsIngredient(j)) {
                item.push(tokens[j++]);
            }
            if (item.length) raw[list].push(item.join(" "));
            i = j;
            continue;
        }
        if (!STOP_WORDS.has(tokens[i]) && !/^\d+$/.test(tokens[i])) raw.keywords.push(tokens[i]);
        i += 1;
    }
    return sanitizeFilters(raw, vocab);
};

/** Every word search knows: names, category names, ingredient items and level names, with their plural stems. */
export const knownWords = (index: IndexEntry[], vocab: SearchVocab) => {
    const known = new Set<string>();
    const add = (text: string) => {
        for (const word of words(text)) for (const stem of stems(word)) known.add(stem);
    };
    for (const entry of index) {
        add(entry.nameText);
        entry.categoryText.forEach(add);
        for (const c of entry.combinations) c.ingredients.forEach(add);
    }
    for (const category of vocab.categories) [category.name, category.short].forEach((t) => add(normalizeText(t)));
    for (const scale of vocab.scales) for (const level of scale.levels) add(normalizeText(level.name));
    return known;
};

/**
 * Whether a request is a plain word or two that the site already knows (a name, a category name, an ingredient or a
 * level name), so keyword search answers it with no AI.
 */
export const isPlainWords = (request: string, known: Set<string>) => {
    const tokens = words(normalizeText(normalizeRequest(request)));
    return tokens.length >= 1 && tokens.length <= 2 && tokens.every((t) => stems(t).some((s) => known.has(s)));
};
