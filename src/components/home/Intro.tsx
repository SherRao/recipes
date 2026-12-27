"use client";

import { useLayoutEffect, useRef } from "react";
import { INTRO_LATEST, INTRO_SCRIPT, introPlaying } from "@/home/intro";

/** The shortest time the dishes stack for, from when the stack appears, in milliseconds. */
const BEAT = 580;
/** Between two photos landing, even when both are ready: all at once, only the top one would ever show. */
const GAP = 45;
/** A photo's fade in, and the fan-out: the same as home.css. */
const LAND = 180;
const FAN = 680;

/** Takes the intro over from the inline script, if it's playing. Returns what ends it early. */
const play = () => {
    const root = document.documentElement;
    const { homeIntro } = window;
    if (!homeIntro || root.dataset.intro !== "gather") return;
    clearTimeout(homeIntro.failsafe);

    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (time: number, act: () => void) => timers.push(setTimeout(act, time - performance.now()));
    const end = () => {
        timers.forEach(clearTimeout);
        if (introPlaying()) root.dataset.intro = "done";
    };
    const fan = () => {
        // A press may have ended it.
        if (root.dataset.intro !== "gather") return;
        root.dataset.intro = "fan";
        // By time: transitionend may not come. A frame longer than the movement.
        at(performance.now() + FAN + 20, end);
    };

    const plates = document.querySelectorAll(".plate");
    let waiting = plates.length;
    let next = 0;
    for (const plate of plates) {
        const land = () => {
            plate.setAttribute("data-landed", "");
            waiting -= 1;
            if (!waiting) at(Math.max(performance.now() + LAND, homeIntro.began + BEAT), fan);
        };
        plate
            .querySelector("img")!
            .decode()
            .then(
                () => {
                    next = Math.max(performance.now(), next + GAP);
                    at(next, land);
                },
                // It never came: the time limit goes on without it.
                () => {},
            );
    }
    at(INTRO_LATEST, fan);
    return end;
};

/**
 * The home page's entrance (add-home-intro design.md). The script comes first in the page so the state is set before
 * anything is painted; it runs only on a full load, never on a navigation within the site.
 */
export const Intro = () => {
    const end = useRef<() => void>(undefined);
    const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);

    useLayoutEffect(() => {
        const root = document.documentElement;
        // In development, Strict Mode clears what the script set on <html>, and leaves and comes straight back.
        if (window.homeIntro && !root.dataset.intro) root.dataset.intro = "gather";
        clearTimeout(leaving.current);
        end.current ??= play();
        return () => {
            leaving.current = setTimeout(() => end.current?.());
        };
    }, []);

    return (
        <script
            // React warns in development about a script it renders in the browser, unless it's plain text.
            type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
            suppressHydrationWarning
            dangerouslySetInnerHTML={{ __html: INTRO_SCRIPT }}
        />
    );
};
