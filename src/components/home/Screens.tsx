"use client";

import Lenis from "lenis";
import Snap from "lenis/snap";
import { useLayoutEffect } from "react";
import { matches, REDUCED_MOTION, useMotion } from "@/components/dish/browser";
import { useHome } from "./HomeShell";

/** The page's smooth scroller while the idle home page shows. */
let scroller: Lenis | null = null;

const storyTop = (story: HTMLElement) => Math.round(story.getBoundingClientRect().top + window.scrollY);

/**
 * Scrolling between the home page's two screens settles on one of them (redesign-home-page design.md Decision 6). Only
 * on the idle page, and not with reduced motion: answers and every other page scroll as usual. While either screen is
 * taller than the window nothing snaps, so all of it can be read.
 */
export const Snapping = () => {
    const { mode } = useHome();
    const running = useMotion() && mode === "idle";

    // A layout effect, so it's gone before an answer scrolls to the top.
    useLayoutEffect(() => {
        const story = document.getElementById("story");
        if (!running || !story) return;
        let stops: number[] = [];
        let settling: ReturnType<typeof setTimeout> | undefined;
        const atStop = () => stops.some((stop) => Math.abs(window.scrollY - stop) < 2);

        // A touch with no direction, like a tap that stops the page part way, leaves it to go to the nearer screen.
        const settle = () => {
            if (!stops.length || atStop() || lenis.isScrolling === "smooth") return;
            const [first, second] = stops;
            lenis.scrollTo(window.scrollY < (first + second) / 2 ? first : second, { duration: 0.8 });
        };
        const lenis = new Lenis({
            autoRaf: true,
            virtualScroll: ({ event }) => {
                // The open sheet scrolls by itself.
                if (document.querySelector("dialog[open]")) return false;
                clearTimeout(settling);
                if (event.type !== "touchend") return true;
                // A touch that didn't scroll, like turning the loop, isn't a push towards the next screen.
                if (atStop()) return false;
                settling = setTimeout(settle, 300);
                return true;
            },
        });
        // "lock" goes to the next screen in the scroll's direction, and the whole window's distance lets a small scroll
        // do it. The default, half a window, ignored those.
        const snap = new Snap(lenis, { type: "lock", debounce: 150, duration: 0.8, distanceThreshold: "100%" });
        let removers: (() => void)[] = [];
        const place = () => {
            for (const remove of removers) remove();
            lenis.resize();
            const top = storyTop(story);
            const rest = document.documentElement.scrollHeight - top;
            const fits = Math.max(top, rest) <= window.innerHeight + 2;
            stops = fits ? [0, top] : [];
            removers = stops.map((stop) => snap.add(stop));
        };
        place();
        const resized = new ResizeObserver(place);
        resized.observe(document.body);
        window.addEventListener("resize", place);
        scroller = lenis;
        return () => {
            scroller = null;
            resized.disconnect();
            window.removeEventListener("resize", place);
            clearTimeout(settling);
            snap.destroy();
            lenis.destroy();
        };
    }, [running]);
    return null;
};

const goTo = (top: number) => {
    if (scroller) scroller.scrollTo(top, { duration: 0.9 });
    else window.scrollTo({ top, behavior: matches(REDUCED_MOTION) ? "instant" : "smooth" });
};

/** Straight to the top, for the "/" key. */
export const jumpToTop = () => {
    if (scroller) scroller.scrollTo(0, { immediate: true });
    else window.scrollTo({ top: 0, behavior: "instant" });
};

/**
 * A link between the home page's two screens: "why this exists" down, "back to top" up. Focus goes where the page goes,
 * so the next Tab starts there. Without JavaScript it's a plain link to the same place.
 */
export const ScreenLink = ({
    to,
    className,
    children,
}: {
    to: "main" | "story";
    className: string;
    children: React.ReactNode;
}) => (
    <a
        className={className}
        href={`#${to}`}
        onClick={(e) => {
            const target = document.getElementById(to);
            if (!target || e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            goTo(to === "main" ? 0 : storyTop(target));
            target.focus({ preventScroll: true });
        }}
    >
        {children}
    </a>
);
