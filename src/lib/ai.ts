import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

/*
 * Claude for search and estimates (add-prompt-search design.md Decisions 3, 7 and 12): the settings, the one shared
 * client, and what each call costs. Settings are parsed once; a variable with an invalid value turns its AI path off
 * and logs its name (never its value), so a typo can't mean unlimited spend or a broken page.
 */

/** The owner's choice: a fast, cheap model reads requests, and a stronger one makes the estimates. */
export const DEFAULT_SEARCH_MODEL = "claude-haiku-5-5";
export const DEFAULT_ESTIMATES_MODEL = "claude-opus-5-5";

/** `on` calls Claude, `off` never does, `fake` answers from canned tables (tests only; refused in production). */
export type AiMode = "on" | "off" | "fake";
export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

export type SearchSettings = {
    mode: AiMode;
    model: string;
    effort: Effort;
    timeoutMs: number;
    /** Show the AI's restatement to the person who typed the request (Decision 14). */
    answer: boolean;
    dailyRequests: number;
    dailyBudgetUsd: number;
    ratePerMinute: number;
    ratePerDay: number;
    ipSalt: string | undefined;
};

export type EstimatesSettings = {
    mode: AiMode;
    model: string;
    effort: Effort;
    timeoutMs: number;
    dailyBudgetUsd: number;
    maxPerRun: number;
};

export type AiSettings = { apiKey: string | undefined; search: SearchSettings; estimates: EstimatesSettings };

type Env = Record<string, string | undefined>;

const mode = z.enum(["on", "off", "fake"]);
const effort = z.enum(["low", "medium", "high", "xhigh", "max"]);
const model = z.string().regex(/^[a-z0-9][a-z0-9.-]*$/);
const onOff = z.enum(["on", "off"]).transform((v) => v === "on");
const count = z.coerce.number().int().min(0);
const positive = z.coerce.number().int().positive();
const dollars = z.coerce.number().min(0);

/** Every variable of a path with its schema and default (Decision 12's table). */
const SEARCH = {
    SEARCH_AI: [mode, "off"],
    SEARCH_AI_MODEL: [model, DEFAULT_SEARCH_MODEL],
    SEARCH_AI_EFFORT: [effort, "low"],
    SEARCH_AI_TIMEOUT_MS: [positive, "5000"],
    SEARCH_AI_ANSWER: [onOff, "on"],
    SEARCH_AI_DAILY_REQUESTS: [count, "300"],
    SEARCH_AI_DAILY_BUDGET_USD: [dollars, "2"],
    SEARCH_RATE_PER_MINUTE: [positive, "6"],
    SEARCH_RATE_PER_DAY: [positive, "60"],
} as const;

const ESTIMATES = {
    ESTIMATES_AI: [mode, "off"],
    ESTIMATES_AI_MODEL: [model, DEFAULT_ESTIMATES_MODEL],
    ESTIMATES_AI_EFFORT: [effort, "low"],
    ESTIMATES_AI_TIMEOUT_MS: [positive, "30000"],
    ESTIMATES_DAILY_BUDGET_USD: [dollars, "1"],
    ESTIMATES_MAX_PER_RUN: [positive, "10"],
} as const;

type Spec = Record<string, readonly [z.ZodType, string]>;
type Parsed<S extends Spec> = { [K in keyof S]: z.output<S[K][0]> };

/**
 * Parses one path's variables. A blank variable takes its default. Returns the values, or null after logging every
 * invalid variable's name, so the caller can turn the path off.
 */
const parsePath = <S extends Spec>(spec: S, env: Env): Parsed<S> | null => {
    const out: Record<string, unknown> = {};
    const invalid: string[] = [];
    for (const [name, [schema, fallback]] of Object.entries(spec)) {
        const raw = env[name]?.trim() || fallback;
        const result = schema.safeParse(raw);
        if (result.success) out[name] = result.data;
        else invalid.push(name);
    }
    for (const name of invalid) console.error(`ai settings: ${name} is invalid, so its AI path is off`);
    return invalid.length ? null : (out as Parsed<S>);
};

/** `fake` answers from canned tables, which must never reach readers. */
const refuseFakeInProduction = (value: AiMode, name: string, env: Env): AiMode => {
    if (value !== "fake" || env.VERCEL_ENV !== "production") return value;
    console.error(`ai settings: ${name}=fake is refused in production, so its AI path is off`);
    return "off";
};

/** Reads the settings from an environment. Pure apart from logging, for the tests; the site uses `getAiSettings`. */
export const readAiSettings = (env: Env = process.env): AiSettings => {
    const search = parsePath(SEARCH, env);
    const estimates = parsePath(ESTIMATES, env);
    const defaults = { search: parsePath(SEARCH, {})!, estimates: parsePath(ESTIMATES, {})! };
    const s = search ?? { ...defaults.search, SEARCH_AI: "off" as const };
    const e = estimates ?? { ...defaults.estimates, ESTIMATES_AI: "off" as const };
    return {
        apiKey: env.ANTHROPIC_API_KEY?.trim() || undefined,
        search: {
            mode: refuseFakeInProduction(s.SEARCH_AI, "SEARCH_AI", env),
            model: s.SEARCH_AI_MODEL,
            effort: s.SEARCH_AI_EFFORT,
            timeoutMs: s.SEARCH_AI_TIMEOUT_MS,
            answer: s.SEARCH_AI_ANSWER,
            dailyRequests: s.SEARCH_AI_DAILY_REQUESTS,
            dailyBudgetUsd: s.SEARCH_AI_DAILY_BUDGET_USD,
            ratePerMinute: s.SEARCH_RATE_PER_MINUTE,
            ratePerDay: s.SEARCH_RATE_PER_DAY,
            ipSalt: env.SEARCH_IP_SALT?.trim() || undefined,
        },
        estimates: {
            mode: refuseFakeInProduction(e.ESTIMATES_AI, "ESTIMATES_AI", env),
            model: e.ESTIMATES_AI_MODEL,
            effort: e.ESTIMATES_AI_EFFORT,
            timeoutMs: e.ESTIMATES_AI_TIMEOUT_MS,
            dailyBudgetUsd: e.ESTIMATES_DAILY_BUDGET_USD,
            maxPerRun: e.ESTIMATES_MAX_PER_RUN,
        },
    };
};

let settings: AiSettings | undefined;

/** The process's settings, parsed once. */
export const getAiSettings = () => (settings ??= readAiSettings());

/** The client the AI calls use. Tests swap in a fake with `setAiClient`; nothing in tests reaches the real API. */
export type AiClient = Pick<Anthropic, "messages">;

let client: AiClient | null | undefined;

/**
 * The one shared client, or null when no key is set. The key is passed explicitly, so the SDK never falls back to
 * other credentials on the machine. Retries and timeouts are set per request by each caller.
 */
export const createAiClient = (apiKey = getAiSettings().apiKey): AiClient | null => {
    if (client !== undefined) return client;
    client = apiKey ? new Anthropic({ apiKey }) : null;
    return client;
};

/** Swaps the process's client. For tests only; `undefined` goes back to creating one from the settings. */
export const setAiClient = (fake: AiClient | null | undefined) => {
    client = fake;
};

type Price = { input: number; cacheWrite: number; cacheRead: number; output: number };

/**
 * Prices in US dollars per million tokens, which is the same number as micro-dollars per token. Check against the
 * pricing page when a model or price changes (README, "AI use"). Cache writes are the 5-minute rate.
 */
export const PRICES: Record<string, Price> = {
    "claude-opus-5-6": { input: 4, cacheWrite: 5, cacheRead: 0.2, output: 20 },
    "claude-opus-5-5": { input: 4, cacheWrite: 5, cacheRead: 0.2, output: 20 },
    "claude-sonnet-5-6": { input: 2, cacheWrite: 2.5, cacheRead: 0.1, output: 10 },
    "claude-haiku-5-5": { input: 0.1, cacheWrite: 0.125, cacheRead: 0.01, output: 0.5 },
};

/** The highest rates of any current model, for one that isn't in the table. */
const UNKNOWN_PRICE: Price = { input: 10, cacheWrite: 12.5, cacheRead: 0.25, output: 50 };

export type TokenUsage = Pick<
    Anthropic.Usage,
    "input_tokens" | "output_tokens" | "cache_creation_input_tokens" | "cache_read_input_tokens"
>;

/**
 * What a call cost in micro-dollars, rounded up. An unknown model is costed at the highest rates of any
 * current model, with a warning, so naming one the table lacks can't under-count spend.
 */
export const costOf = (modelId: string, usage: TokenUsage) => {
    let price = PRICES[modelId];
    if (!price) {
        console.warn(`ai cost: no price for model "${modelId}", costing it at the highest rates`);
        price = UNKNOWN_PRICE;
    }
    const total =
        usage.input_tokens * price.input +
        (usage.cache_creation_input_tokens ?? 0) * price.cacheWrite +
        (usage.cache_read_input_tokens ?? 0) * price.cacheRead +
        usage.output_tokens * price.output;
    return Math.ceil(total - 1e-9);
};
