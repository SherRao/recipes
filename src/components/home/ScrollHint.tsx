"use client";

import { IconArrowDown } from "@tabler/icons-react";
import { useSyncExternalStore } from "react";
import { ScreenLink } from "./Screens";

const subscribe = (listener: () => void) => {
    window.addEventListener("scroll", listener, { passive: true });
    return () => window.removeEventListener("scroll", listener);
};

/** "scroll for the story", at the foot of the first screen until the reader has scrolled. */
export const ScrollHint = () => {
    const scrolled = useSyncExternalStore(
        subscribe,
        () => window.scrollY > 40,
        () => false,
    );
    return (
        <p className="hint" data-gone={scrolled || undefined}>
            <ScreenLink to="story" className="hint-a">
                scroll for the story <IconArrowDown aria-hidden="true" size={12} stroke={1.5} />
            </ScreenLink>
        </p>
    );
};
