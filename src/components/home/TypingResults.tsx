"use client";

import { useEffect, useMemo, useState } from "react";
import { Finds } from "@/components/search/Finds";
import type { Find } from "@/search/finds";
import type { SearchData } from "@/search/typing";
import { useHome } from "./HomeShell";
import { home } from "@/content/en/home";
import { fill, plural } from "@/content/template";

/** Finds the cards for a text, in the browser. */
type Searcher = (text: string) => Find[];

let loading: Promise<Searcher> | undefined;

/**
 * Loads the search data and the code that matches it, once: when the box is first focused, not with the page. The
 * request says nothing about what's typed.
 */
export const loadSearcher = () => {
    loading ??= Promise.all([
        import("@/search/typing"),
        fetch("/api/search").then((response) => {
            if (!response.ok) throw new Error(`search data: ${response.status}`);
            return response.json() as Promise<SearchData>;
        }),
    ])
        .then(
            ([{ typedFinds }, data]): Searcher =>
                (text) =>
                    typedFinds(text, data),
        )
        .catch((error: unknown) => {
            // The next focus or keystroke tries again.
            loading = undefined;
            throw error;
        });
    return loading;
};

/** How long typing pauses before the count is read out, in milliseconds. */
const SAY_AFTER = 400;

const countLine = (n: number) => (n ? fill(plural(n, home.typing.matches), { count: n }) : home.typing.none);

/** What matches so far, while something's being typed (mode "typing"). Submitting answers it properly. */
export const TypingResults = () => {
    const { mode, typed } = useHome();
    const text = mode === "typing" ? typed : null;
    // Wrapped, since a function given to a state setter is called.
    const [ready, setReady] = useState<{ search: Searcher } | "failed">();
    const [said, setSaid] = useState("");
    const waiting = text !== null && typeof ready !== "object";

    useEffect(() => {
        if (!waiting) return;
        let current = true;
        loadSearcher().then(
            (search) => current && setReady({ search }),
            () => current && setReady("failed"),
        );
        return () => {
            current = false;
        };
    }, [waiting, text]);

    const finds = useMemo(
        () => (text !== null && typeof ready === "object" ? ready.search(text) : undefined),
        [ready, text],
    );
    const line = finds ? countLine(finds.length) : text !== null && ready === "failed" ? home.typing.failed : "";
    useEffect(() => {
        const timer = setTimeout(() => setSaid(line), SAY_AFTER);
        return () => clearTimeout(timer);
    }, [line, text]);

    return (
        <>
            {text !== null && (
                <section className="typing" aria-label={home.typing.label}>
                    <p className="typing-n">{line}</p>
                    {finds && finds.length > 0 && <Finds finds={finds} />}
                </section>
            )}
            <p className="sr-only" aria-live="polite">
                {said}
            </p>
        </>
    );
};
