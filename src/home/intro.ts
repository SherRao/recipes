/*
 * The home page's entrance (add-home-intro): today's dishes stack in the middle, then fan out into the loop. Its state
 * is `data-intro` on <html>: gather, fan, then done. No attribute means there's no intro. The look is in home.css.
 */

declare global {
    interface Window {
        /** Left by the inline script: when the stack appeared, and the timer that ends an intro nothing takes over. */
        homeIntro?: { began: number; failsafe: number };
    }
}

/** Set in sessionStorage once the intro has played in this tab. */
export const INTRO_SEEN = "home-intro";

/** The dishes fan out by now, in milliseconds since the page began loading, whatever has arrived. */
export const INTRO_LATEST = 2500;

/** Where home.css hides the words while the dishes stack. */
const WIDE = "(min-width: 861px)";

/**
 * Runs while the page is parsed, before the first paint: decides whether the intro plays, ends it on a press, key or
 * scroll, and ends it if the page's scripts never take over. Anything here may be needed before hydration (design.md
 * Decisions 1 and 2).
 */
export const INTRO_SCRIPT = `(() => {
    const root = document.documentElement;
    try {
        if (location.search || location.hash || scrollY || performance.now() > ${INTRO_LATEST}) return;
        // From another page of the site, by a link pressed before that page's scripts ran. The home page as its own
        // referrer is no such thing: a login or redirect in front of the site, like a Vercel preview's, leaves that.
        const from = document.referrer;
        if (from.startsWith(location.origin + "/") && new URL(from).pathname !== "/") return;
        if (matchMedia("(prefers-reduced-motion: reduce)").matches || sessionStorage.getItem("${INTRO_SEEN}")) return;
        sessionStorage.setItem("${INTRO_SEEN}", "1");
    } catch {
        return;
    }
    root.dataset.intro = "gather";
    const listening = new AbortController();
    const end = () => {
        root.dataset.intro = "done";
        listening.abort();
    };
    const on = (type, act, options) =>
        addEventListener(
            type,
            (e) => (root.dataset.intro === "done" ? listening.abort() : act(e)),
            { capture: true, signal: listening.signal, ...options },
        );
    // On release, so it's hit-tested against the page as it was. The dishes are links, and on wide screens the words
    // are hidden: there a press only ends the intro. On phones the controls still work.
    const press = (e) => {
        const control = e.type === "touchend" && e.target.closest?.("a, button, input");
        if (matchMedia("${WIDE}").matches || (e.type === "touchend" && !control)) {
            if (e.cancelable) e.preventDefault();
            e.stopPropagation();
        }
        end();
    };
    on("click", press);
    on("touchend", press, { passive: false });
    on("keydown", end);
    on("wheel", end, { passive: true });
    on("scroll", end);
    window.homeIntro = {
        began: performance.now(),
        failsafe: setTimeout(end, ${INTRO_LATEST} - performance.now()),
    };
})()`;

/** Whether the intro has the dishes, so the loop has to wait. */
export const introPlaying = () => ["gather", "fan"].includes(document.documentElement.dataset.intro ?? "");

export const subscribeIntro = (listener: () => void) => {
    const watching = new MutationObserver(listener);
    watching.observe(document.documentElement, { attributeFilter: ["data-intro"] });
    return () => watching.disconnect();
};
