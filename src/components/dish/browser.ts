"use client";

import { useSyncExternalStore } from "react";

/*
 * Browser state the dish page reads during render, through useSyncExternalStore so the server and the first client
 * render agree (the prerendered default version) and the real value follows right after hydration.
 */

const searchListeners = new Set<() => void>();

const subscribeSearch = (listener: () => void) => {
    searchListeners.add(listener);
    window.addEventListener("popstate", listener);
    return () => {
        searchListeners.delete(listener);
        window.removeEventListener("popstate", listener);
    };
};

/** The page's query string: "" while prerendering and hydrating, then the address's. */
export const useSearch = () =>
    useSyncExternalStore(
        subscribeSearch,
        () => window.location.search,
        () => "",
    );

/** Replaces the address's query without a navigation or a new history entry, keeping Next's history state. */
export const replaceSearch = (search: string) => {
    const { pathname, hash } = window.location;
    window.history.replaceState(window.history.state, "", `${pathname}${search}${hash}`);
    for (const listener of searchListeners) listener();
};

const noSubscription = () => () => {};

/** False while prerendering and hydrating, true once the page's scripts run. */
export const useHydrated = () =>
    useSyncExternalStore(
        noSubscription,
        () => true,
        () => false,
    );

/** Phones: the bar sits at the bottom and menus open as bottom sheets. Matches dish.css. */
export const NARROW = "(max-width: 767px)";

export const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

export const matches = (query: string) => window.matchMedia(query).matches;

const subscribeMotion = (listener: () => void) => {
    const query = window.matchMedia(REDUCED_MOTION);
    query.addEventListener("change", listener);
    return () => query.removeEventListener("change", listener);
};

/** Whether things may move by themselves: not before the page's scripts run, nor with reduced motion. */
export const useMotion = () =>
    useSyncExternalStore(
        subscribeMotion,
        () => !matches(REDUCED_MOTION),
        () => false,
    );
