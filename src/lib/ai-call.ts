import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import type { AiClient, Effort, TokenUsage } from "./ai";

/*
 * One question to Claude with a typed answer, shared by search and estimates (add-prompt-search design.md Decisions 3
 * and 9). `messages.create`, not `messages.parse`: parse throws on a cut-off answer and loses its usage, which still
 * has to be counted.
 */

export type Question<T> = {
    client: AiClient;
    model: string;
    effort: Effort;
    /** Thinking counts toward it. */
    maxTokens: number;
    timeoutMs: number;
    maxRetries: number;
    /** The same for every question like it, so it's cached. */
    system: string;
    user: string;
    schema: z.ZodType<T>;
    /** Called with the usage of every response that comes back, usable or not. */
    onUsage: (usage: TokenUsage) => void | Promise<void>;
};

/** The answer, or why there's none: safe to log, since it never holds what was asked or answered. */
export type Answered<T> = { ok: true; value: T } | { ok: false; reason: string };

const errorReason = (error: unknown) => {
    const name = error instanceof Error ? error.constructor.name : "unknown error";
    return error instanceof Anthropic.APIError && error.status ? `${name} (${error.status})` : name;
};

export const askClaude = async <T>(q: Question<T>): Promise<Answered<T>> => {
    let message: Anthropic.Message;
    try {
        message = await q.client.messages.create(
            {
                model: q.model,
                max_tokens: q.maxTokens,
                output_config: { effort: q.effort, format: zodOutputFormat(q.schema) },
                system: [{ type: "text", text: q.system, cache_control: { type: "ephemeral" } }],
                messages: [{ role: "user", content: q.user }],
            },
            {
                timeout: q.timeoutMs,
                maxRetries: q.maxRetries,
                // The whole call, retries included.
                signal: AbortSignal.timeout(q.timeoutMs * (q.maxRetries + 1)),
            },
        );
    } catch (error) {
        return { ok: false, reason: errorReason(error) };
    }
    await q.onUsage(message.usage);
    if (message.stop_reason !== "end_turn") {
        const category = message.stop_reason === "refusal" ? message.stop_details?.category : undefined;
        return { ok: false, reason: `stopped: ${message.stop_reason}${category ? ` (${category})` : ""}` };
    }
    // Thinking blocks can come first.
    const text = message.content.findLast((block) => block.type === "text")?.text;
    if (!text) return { ok: false, reason: "no text" };
    try {
        const parsed = q.schema.safeParse(JSON.parse(text));
        return parsed.success ? { ok: true, value: parsed.data } : { ok: false, reason: "unexpected shape" };
    } catch {
        return { ok: false, reason: "not JSON" };
    }
};
