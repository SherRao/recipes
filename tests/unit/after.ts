import { after } from "next/server";
import { vi } from "vitest";

/** Runs everything scheduled with `after` so far, once, as the server does once a response is sent. */
export const runAfter = async () => {
    const calls = vi.mocked(after).mock.calls.splice(0);
    for (const [task] of calls) await (typeof task === "function" ? task() : task);
};
