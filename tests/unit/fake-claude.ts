import type Anthropic from "@anthropic-ai/sdk";
import { vi } from "vitest";
import type { AiClient } from "@/lib/ai";

export const USAGE = {
    input_tokens: 1_000,
    cache_creation_input_tokens: 2_000,
    cache_read_input_tokens: 0,
    output_tokens: 300,
} as Anthropic.Usage;

type Reply = {
    /** The text block, or an object to send as JSON. */
    text?: string | object;
    stop?: string;
    /** A thinking block first, as models that think send. */
    thinking?: boolean;
};

/** A message as the API answers it. */
export const message = ({ text, stop = "end_turn", thinking = true }: Reply) =>
    ({
        id: "msg_test",
        type: "message",
        role: "assistant",
        stop_reason: stop,
        stop_details: stop === "refusal" ? { type: "refusal", category: "cyber" } : null,
        usage: USAGE,
        content: [
            ...(thinking ? [{ type: "thinking", thinking: "", signature: "sig" }] : []),
            ...(text === undefined
                ? []
                : [{ type: "text", text: typeof text === "string" ? text : JSON.stringify(text), citations: null }]),
        ],
    }) as unknown as Anthropic.Message;

/** A client whose `messages.create` answers with `reply`: a message's parts, an error to throw, or one per call. */
export const fakeClaude = (reply: Reply | Error | ((call: number) => Reply | Error | Promise<Reply>)) => {
    let calls = 0;
    const create = vi.fn<(...args: Parameters<Anthropic["messages"]["create"]>) => Promise<Anthropic.Message>>(
        async () => {
            const next = await (typeof reply === "function" ? reply(calls++) : reply);
            if (next instanceof Error) throw next;
            return message(next);
        },
    );
    return { client: { messages: { create } } as unknown as AiClient, create };
};
