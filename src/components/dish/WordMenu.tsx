"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { matches, REDUCED_MOTION } from "./browser";

/** A label on a menu item: what it goes with (accented) or doesn't really work with (muted). */
export type MenuTag = { text: string; tone: "goes" | "clash" };

export type MenuItem = { value: string; name: string; tags?: MenuTag[]; note?: string };

export type MenuSpec = { key: string; id: string; label: string; items: MenuItem[]; current: string };

/** Which menu is open, the word that opened it, and which item takes focus first. */
export type OpenMenu = { key: string; invoker: HTMLButtonElement; focus: "checked" | "last"; sheet: boolean };

const EASE = "cubic-bezier(0.23, 1, 0.32, 1)";
const EASE_DRAWER = "cubic-bezier(0.32, 0.72, 0, 1)";

/** A drag that ends faster than this, in px/ms, dismisses the sheet however short it was. */
const FLICK = 0.11;

/**
 * One word's menu (the WAI-ARIA menu button pattern): a popover anchored to the word on wide screens, a bottom sheet
 * with 52px rows on phones. Arrow keys, Home, End and type-ahead move between items, Enter or Space picks, Escape
 * closes and gives focus back to the word, Tab closes. On a phone the sheet can also be dragged down to dismiss it.
 * Always in the page (hidden when closed), so the words' aria-controls always point at it. Closing takes effect at once
 * (focus, the address, aria-expanded); only the look lags: the menu animates out, inert, and is hidden after.
 */
export const WordMenu = ({
    spec,
    open,
    onPick,
    onClose,
}: {
    spec: MenuSpec;
    open: OpenMenu | null;
    onPick: (value: string) => void;
    onClose: (returnFocus: boolean) => void;
}) => {
    const ref = useRef<HTMLDivElement>(null);
    const isOpen = open?.key === spec.key;
    // While it animates out: on screen but inert, with the scrim it had.
    const [wasOpen, setWasOpen] = useState(isOpen);
    const [exiting, setExiting] = useState(false);
    const [sheetShown, setSheetShown] = useState(false);
    if (isOpen !== wasOpen) {
        setWasOpen(isOpen);
        setExiting(!isOpen);
    }
    if (isOpen && open.sheet !== sheetShown) setSheetShown(open.sheet);

    // Place it, animate it in and focus an item: DOM work only, once per opening.
    useLayoutEffect(() => {
        const menu = ref.current;
        if (!isOpen || !menu || !open) return;
        const { sheet } = open;
        const reduced = matches(REDUCED_MOTION);
        // Reopened while animating out: it comes back from where it got to.
        const from = { transform: menu.style.transform, opacity: menu.style.opacity };
        for (const animation of menu.getAnimations()) animation.cancel();
        menu.style.cssText = "";
        menu.toggleAttribute("data-sheet", sheet);
        // The popover's size only changes with the window, so it's measured on opening and on resize. Scrolling just
        // reads the word's position and writes the menu's, with no layout forced in between.
        let width = 0;
        let height = 0;
        const measure = () => {
            menu.style.left = "0px";
            menu.style.top = "0px";
            width = menu.offsetWidth;
            height = menu.offsetHeight;
        };
        const place = () => {
            if (sheet) return;
            const r = open.invoker.getBoundingClientRect();
            const left = Math.min(Math.max(r.left, 12), window.innerWidth - width - 12);
            let top = r.bottom + 8;
            let up = false;
            if (top + height > window.innerHeight - 12) {
                if (r.top - height - 8 > 12) {
                    top = r.top - height - 8;
                    up = true;
                } else top = Math.max(12, window.innerHeight - 12 - height);
            }
            menu.style.left = `${left}px`;
            menu.style.top = `${top}px`;
            const originX = Math.min(Math.max(r.left + r.width / 2 - left, 0), width);
            menu.style.transformOrigin = `${originX}px ${up ? "100%" : "0"}`;
        };
        if (!sheet) measure();
        place();
        const frames: Keyframe[] = reduced
            ? [{ opacity: 0 }, { opacity: 1 }]
            : sheet
              ? [{ transform: "translateY(100%)" }, { transform: "none" }]
              : [
                    { opacity: 0, transform: "scale(0.96)" },
                    { opacity: 1, transform: "none" },
                ];
        if (from.transform && "transform" in frames[0]) frames[0].transform = from.transform;
        if (from.opacity && "opacity" in frames[0]) frames[0].opacity = from.opacity;
        menu.animate(frames, { duration: sheet ? 280 : 170, easing: sheet ? EASE_DRAWER : EASE });
        const items = [...menu.querySelectorAll<HTMLButtonElement>("[role=menuitemradio]")];
        const target = open.focus === "last" ? items.at(-1) : (items.find((i) => i.ariaChecked === "true") ?? items[0]);
        target?.focus({ preventScroll: true });
        if (sheet) document.documentElement.setAttribute("data-lock", "");
        const resize = () => {
            if (!sheet) measure();
            place();
        };
        window.addEventListener("scroll", place, { passive: true });
        window.addEventListener("resize", resize);
        return () => {
            window.removeEventListener("scroll", place);
            window.removeEventListener("resize", resize);
            document.documentElement.removeAttribute("data-lock");
        };
    }, [isOpen, open]);

    // Animate out from wherever it is (mid-opening, mid-drag): the sheet slides down, the popover shrinks a little
    // toward its word and fades, and with reduced motion either just fades. Exits are quicker than entrances.
    useLayoutEffect(() => {
        const menu = ref.current;
        if (!exiting || !menu) return;
        const sheet = menu.hasAttribute("data-sheet");
        const style = getComputedStyle(menu);
        const from = { transform: style.transform, opacity: style.opacity };
        for (const animation of menu.getAnimations()) animation.cancel();
        const exit = menu.animate(
            matches(REDUCED_MOTION)
                ? [{ opacity: from.opacity }, { opacity: 0 }]
                : sheet
                  ? [{ transform: from.transform }, { transform: "translateY(100%)" }]
                  : [from, { opacity: 0, transform: "scale(0.97)" }],
            { duration: sheet ? 200 : 120, easing: sheet ? EASE_DRAWER : EASE, fill: "forwards" },
        );
        exit.onfinish = () => setExiting(false);
        return () => {
            // Reopened before it finished: keep where it got to for the opening to start from.
            if (exit.playState !== "finished") {
                try {
                    exit.commitStyles();
                } catch {
                    // Not rendered (the page was hidden): the opening starts from scratch.
                }
            }
            exit.cancel();
        };
    }, [exiting]);

    // Dragging the sheet down dismisses it: it follows the finger, resists being pulled up, and goes if it's dragged
    // far enough or flicked; otherwise it springs back. A list that scrolls keeps its rows for scrolling, so then only
    // the top of the sheet (its handle and label) drags it.
    useEffect(() => {
        const menu = ref.current;
        if (!isOpen || !open?.sheet || !menu) return;
        const scrolls = () => menu.scrollHeight > menu.clientHeight;
        // A sheet that doesn't scroll is all handle: no panning, so the browser leaves the drag to it (dish.css).
        const fit = () => menu.toggleAttribute("data-fits", !scrolls());
        fit();
        let drag: { id: number; x: number; y: number; t: number; moving: boolean } | null = null;
        let dragged = false;
        const offset = (dy: number) => (dy >= 0 ? dy : -2 * Math.sqrt(-dy));
        const onDown = (e: PointerEvent) => {
            dragged = false;
            // One finger only: a second touch, or another button, is ignored.
            if (drag || !e.isPrimary || e.button !== 0) return;
            if (scrolls() && (e.target as Element).closest(".mi")) return;
            drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, moving: false };
        };
        const onMove = (e: PointerEvent) => {
            if (!drag || e.pointerId !== drag.id) return;
            const dx = e.clientX - drag.x;
            const dy = e.clientY - drag.y;
            if (!drag.moving) {
                if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
                if (Math.abs(dx) > Math.abs(dy)) {
                    drag = null;
                    return;
                }
                drag.moving = true;
                menu.setPointerCapture(e.pointerId);
                for (const animation of menu.getAnimations()) animation.cancel();
            }
            menu.style.transform = `translateY(${offset(dy)}px)`;
        };
        const onUp = (e: PointerEvent) => {
            if (!drag || e.pointerId !== drag.id) return;
            const { moving, y, t } = drag;
            drag = null;
            if (!moving) return;
            dragged = true;
            const dy = e.type === "pointercancel" ? 0 : e.clientY - y;
            const velocity = dy / Math.max(e.timeStamp - t, 1);
            const from = menu.style.transform;
            const reduced = matches(REDUCED_MOTION);
            // Dismissed, it animates out from where the finger left it.
            if (dy > Math.min(120, menu.offsetHeight / 3) || (dy > 0 && velocity > FLICK)) onClose(true);
            else {
                menu.style.transform = "";
                if (!reduced)
                    menu.animate([{ transform: from }, { transform: "none" }], { duration: 280, easing: EASE_DRAWER });
            }
        };
        // A drag that ends over a row doesn't pick it.
        const onClick = (e: MouseEvent) => {
            if (!dragged) return;
            dragged = false;
            e.preventDefault();
            e.stopPropagation();
        };
        menu.addEventListener("pointerdown", onDown);
        menu.addEventListener("pointermove", onMove);
        menu.addEventListener("pointerup", onUp);
        menu.addEventListener("pointercancel", onUp);
        menu.addEventListener("click", onClick, true);
        window.addEventListener("resize", fit);
        return () => {
            menu.removeEventListener("pointerdown", onDown);
            menu.removeEventListener("pointermove", onMove);
            menu.removeEventListener("pointerup", onUp);
            menu.removeEventListener("pointercancel", onUp);
            menu.removeEventListener("click", onClick, true);
            window.removeEventListener("resize", fit);
            menu.removeAttribute("data-fits");
        };
    }, [isOpen, open, onClose]);

    // A press anywhere outside the menu and its word closes it.
    useEffect(() => {
        if (!isOpen || !open) return;
        const onPointerDown = (e: PointerEvent) => {
            const target = e.target as Node;
            if (ref.current?.contains(target) || open.invoker.contains(target)) return;
            onClose(false);
        };
        document.addEventListener("pointerdown", onPointerDown);
        return () => document.removeEventListener("pointerdown", onPointerDown);
    }, [isOpen, open, onClose]);

    const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
        const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>("[role=menuitemradio]") ?? [])];
        const at = items.indexOf(document.activeElement as HTMLButtonElement);
        const go = (i: number) => items[(i + items.length) % items.length]?.focus();
        if (e.key === "ArrowDown") go(at + 1);
        else if (e.key === "ArrowUp") go(at - 1);
        else if (e.key === "Home") go(0);
        else if (e.key === "End") go(items.length - 1);
        else if (e.key === "Escape") onClose(true);
        else if (e.key === "Tab") {
            onClose(false);
            return;
        } else if (e.key.length === 1 && /\S/.test(e.key)) {
            // Type-ahead: the next item whose name starts with the letter.
            const letter = e.key.toLowerCase();
            const order = [...items.slice(at + 1), ...items.slice(0, at + 1)];
            order.find((i) => i.dataset.name?.toLowerCase().startsWith(letter))?.focus();
        } else return;
        e.preventDefault();
    };

    return (
        <>
            {(isOpen || exiting) && sheetShown && (
                <div
                    className="scrim"
                    aria-hidden="true"
                    data-closing={exiting || undefined}
                    onClick={() => onClose(true)}
                />
            )}
            <div
                ref={ref}
                className="menu"
                id={spec.id}
                role="menu"
                aria-label={spec.label}
                hidden={!isOpen && !exiting}
                inert={exiting}
                onKeyDown={onKeyDown}
            >
                <span className="menu-label" aria-hidden="true">
                    {spec.label}
                </span>
                {spec.items.map((item) => (
                    <button
                        key={item.value}
                        type="button"
                        className="mi"
                        role="menuitemradio"
                        aria-checked={item.value === spec.current}
                        tabIndex={-1}
                        data-name={item.name}
                        onClick={() => onPick(item.value)}
                    >
                        <span className="mi-check" aria-hidden="true">
                            ✓
                        </span>
                        <span className="mi-name">{item.name}</span>
                        {item.tags?.map((tag) => (
                            <span key={tag.text} className="mi-tag" data-tone={tag.tone}>
                                {tag.text}
                            </span>
                        ))}
                        {item.note && <span className="mi-note">{item.note}</span>}
                    </button>
                ))}
            </div>
        </>
    );
};
