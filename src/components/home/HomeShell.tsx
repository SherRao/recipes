"use client";

import { useRouter } from "next/navigation";
import {
    createContext,
    use,
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
    type RefObject,
} from "react";

/**
 * What the home page is showing (redesign-home-page design.md Decision 4): the idle page, matches for what's being
 * typed, or an answer. Undefined until it's known: a search's answer streams in after the shell, and until it has,
 * home.css goes by whether it's there.
 */
export type HomeMode = "idle" | "typing" | "answer";

/** The fewest characters that show matches. */
const TYPING_FROM = 2;

const modeFor = (typed: string | null, answer: Answer | null | undefined): HomeMode => {
    const text = typed?.trim();
    // Emptying the box of an answer brings the idle page back. An answer to filters alone starts with an empty box.
    if (answer && (text === undefined || text === answer.q || (text && text.length < TYPING_FROM))) return "answer";
    return text && text.length >= TYPING_FROM ? "typing" : "idle";
};

/** The answer on screen: its request ("" when the address holds only filters) and what to announce. */
type Answer = { q: string; announce: string };

type Home = {
    mode: HomeMode | undefined;
    box: RefObject<HTMLInputElement | null>;
    /** What's in the box while it differs from the address. */
    typed: string | null;
    /** The box's text changed. */
    type: (text: string) => void;
    /**
     * A navigation is starting, so the box goes back to following the address. `toTop`: its answer opens at the top.
     * `dropped`: the filter it removes.
     */
    leave: (toTop?: boolean, dropped?: number) => void;
    /** Which filter was just dropped, once: null if none was. */
    takeDropped: () => number | null;
    /** Back to the idle page with an empty box, from the box itself. */
    clear: () => void;
    /** What the address turned out to hold. Null: nothing, so the page is idle. */
    settle: (answer: Answer | null) => void;
};

const HomeContext = createContext<Home | null>(null);

export const useHome = () => {
    const home = use(HomeContext);
    if (!home) throw new Error("useHome needs HomeShell above it");
    return home;
};

const never = () => () => {};

/** The home page's `main`: it holds the mode, and what's typed in the one box the idle page and an answer share. */
export const HomeShell = ({ children }: { children: React.ReactNode }) => {
    const box = useRef<HTMLInputElement>(null);
    // Null once a navigation settles.
    const [typed, setTyped] = useState<string | null>(null);
    const [answer, setAnswer] = useState<Answer | null>();
    const current = useRef<Answer | null>(null);
    // Text typed after a request was sent stays when its answer arrives.
    const edited = useRef(false);
    const toTop = useRef(false);
    const dropped = useRef<number | null>(null);
    // An address with no query is idle without waiting for the server to say so.
    const bare = useSyncExternalStore(
        never,
        () => !window.location.search,
        () => false,
    );

    const follow = useCallback((text: string) => {
        setTyped(null);
        if (box.current) box.current.value = text;
    }, []);
    const type = useCallback((text: string) => {
        edited.current = true;
        setTyped(text);
    }, []);
    const leave = useCallback((top = true, drop?: number) => {
        edited.current = false;
        toTop.current = top;
        dropped.current = drop ?? null;
    }, []);
    const takeDropped = useCallback(() => {
        const at = dropped.current;
        dropped.current = null;
        return at;
    }, []);
    const settle = useCallback(
        (next: Answer | null) => {
            current.current = next;
            setAnswer(next);
            if (!edited.current) follow(next?.q ?? "");
            // The last filter went, and the answer with it.
            if (!next && takeDropped() !== null) box.current?.focus({ preventScroll: true });
        },
        [follow, takeDropped],
    );

    const router = useRouter();
    const clear = useCallback(() => {
        if (box.current) box.current.value = "";
        // Idle at once; the address follows, and settling it puts nothing back.
        setTyped("");
        leave();
        if (current.current) router.push("/");
    }, [router, leave]);

    const settled = answer !== undefined || bare;
    const mode = settled ? modeFor(typed, answer) : undefined;

    // An answer opened from further down the page (an ask in the story) starts at the top.
    useLayoutEffect(() => {
        if (!answer || !toTop.current) return;
        toTop.current = false;
        window.scrollTo({ top: 0, behavior: "instant" });
    }, [answer]);

    // So do matches, which take the first screen's place.
    useLayoutEffect(() => {
        if (mode === "typing") window.scrollTo({ top: 0, behavior: "instant" });
    }, [mode]);

    useEffect(() => {
        // The header's link home, when this is already home: nothing navigates, so the box is cleared here.
        const onClick = (e: MouseEvent) => {
            if (!(e.target as Element).closest?.('a[href="/"]:not(.home a)') || e.metaKey || e.ctrlKey || e.shiftKey)
                return;
            leave();
            follow("");
        };
        const onBack = () => leave(false);
        document.addEventListener("click", onClick);
        window.addEventListener("popstate", onBack);
        return () => {
            document.removeEventListener("click", onClick);
            window.removeEventListener("popstate", onBack);
        };
    }, [leave, follow]);

    // Next keeps this page mounted but hidden behind the ones opened from it: it comes back as it was first opened.
    useLayoutEffect(
        () => () => {
            edited.current = false;
            follow(current.current?.q ?? "");
        },
        [follow],
    );

    const home = useMemo(
        () => ({ mode, box, typed, type, leave, takeDropped, clear, settle }),
        [mode, typed, type, leave, takeDropped, clear, settle],
    );
    return (
        <HomeContext value={home}>
            <main id="main" tabIndex={-1} className="home" data-mode={mode}>
                {children}
                <p className="sr-only" aria-live="polite">
                    {mode === "answer" && answer?.announce}
                </p>
            </main>
        </HomeContext>
    );
};

/** Rendered with what the address holds: tells the shell once it's on the page, and again whenever it changes. */
export const Settle = ({ q, announce }: { q?: string; announce?: string }) => {
    const { settle } = useHome();
    useLayoutEffect(() => {
        settle(announce === undefined ? null : { q: q ?? "", announce });
    }, [settle, q, announce]);
    return null;
};
