"use client";

import { IconX } from "@tabler/icons-react";
import Form from "next/form";
import { useEffect, useLayoutEffect, useState } from "react";
import { useMotion } from "@/components/dish/browser";
import { MAX_REQUEST } from "@/search/normalize";
import { useHome } from "./HomeShell";
import { jumpToTop } from "./Screens";
import { loadSearcher } from "./TypingResults";
import { common } from "@/content/en/common";
import { home } from "@/content/en/home";

/** How long each example ask shows, in milliseconds. */
const ASK_FOR = 2800;

/**
 * The example asks as the box's placeholder: once through, then back to the first for good. Focusing the box stops it
 * there, and with reduced motion it never starts.
 */
const usePlaceholder = (asks: string[]) => {
    const { mode, box } = useHome();
    const running = useMotion() && mode === "idle" && asks.length > 1;
    const [at, setAt] = useState(0);
    useEffect(() => {
        const input = box.current;
        if (!running || !input || document.activeElement === input) return;
        let next = 0;
        const stop = () => {
            clearInterval(timer);
            setAt(0);
        };
        const timer = setInterval(() => {
            next += 1;
            if (next < asks.length) setAt(next);
            else stop();
        }, ASK_FOR);
        input.addEventListener("focus", stop);
        return () => {
            stop();
            input.removeEventListener("focus", stop);
        };
    }, [running, asks, box]);
    return asks[at] ?? common.searchPlaceholder;
};

/**
 * The home page's search box: a search landmark with a GET form to `/`. One box for the idle page and an answer, so
 * focus and what's typed survive the change; while an answer shows it holds the request. Its text is the browser's
 * (uncontrolled), so typing before the scripts arrive isn't lost.
 */
export const HomeBox = ({ asks }: { asks: string[] }) => {
    const { mode, box, type, leave, clear } = useHome();
    const placeholder = usePlaceholder(asks);

    // Typed before the scripts ran.
    useLayoutEffect(() => {
        if (box.current?.value) type(box.current.value);
    }, [box, type]);

    // "/" goes to the box from anywhere on the page, unless it's being typed somewhere.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
            if ((e.target as Element).closest?.("input, textarea, select, [contenteditable]")) return;
            if (document.querySelector("dialog[open]")) return;
            e.preventDefault();
            box.current?.focus({ preventScroll: true });
            jumpToTop();
        };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [box]);

    return (
        <search className="ask-wrap">
            <Form
                action="/"
                className="ask"
                onSubmit={(e) => {
                    if (!box.current?.value.trim()) {
                        e.preventDefault();
                        box.current?.focus();
                        return;
                    }
                    leave();
                    // A touch keyboard would cover the answer.
                    if (window.matchMedia("(pointer: coarse)").matches) box.current.blur();
                }}
            >
                <label className="sr-only" htmlFor="q">
                    {common.searchLabel}
                </label>
                <input
                    ref={box}
                    id="q"
                    name="q"
                    type="text"
                    maxLength={MAX_REQUEST}
                    placeholder={placeholder}
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    enterKeyHint="search"
                    onFocus={() => void loadSearcher().catch(() => {})}
                    onKeyDown={(e) => {
                        if (e.key !== "Escape" || !e.currentTarget.value) return;
                        e.preventDefault();
                        clear();
                    }}
                    onChange={(e) => {
                        if (mode !== "idle" && !e.target.value.trim()) clear();
                        else type(e.target.value);
                    }}
                />
                {mode && mode !== "idle" && (
                    <button
                        type="button"
                        className="ask-clear"
                        aria-label={home.box.clear}
                        onClick={() => {
                            clear();
                            box.current?.focus();
                        }}
                    >
                        <IconX aria-hidden="true" size={16} stroke={1.5} />
                    </button>
                )}
                <button type="submit" className="ask-go">
                    {home.box.submit}
                </button>
            </Form>
        </search>
    );
};
