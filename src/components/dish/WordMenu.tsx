"use client";

import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { matches, REDUCED_MOTION } from "./browser";

export type MenuItem = { value: string; name: string; note?: string };

export type MenuSpec = { key: string; id: string; label: string; items: MenuItem[]; current: string };

/** Which menu is open, the word that opened it, and which item takes focus first. */
export type OpenMenu = { key: string; invoker: HTMLButtonElement; focus: "checked" | "last"; sheet: boolean };

const EASE = "cubic-bezier(0.23, 1, 0.32, 1)";

/**
 * One word's menu (the WAI-ARIA menu button pattern): a popover anchored to the word on wide screens, a bottom sheet
 * with 52px rows on phones. Arrow keys, Home, End and type-ahead move between items, Enter or Space picks, Escape
 * closes and gives focus back to the word, Tab closes. Always in the page (hidden when closed), so the words'
 * aria-controls always point at it.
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

    // Place it, animate it in and focus an item: DOM work only, once per opening.
    useLayoutEffect(() => {
        const menu = ref.current;
        if (!isOpen || !menu || !open) return;
        const { sheet } = open;
        const reduced = matches(REDUCED_MOTION);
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
            if (sheet) {
                menu.style.cssText = "";
                return;
            }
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
        menu.animate(
            reduced
                ? [{ opacity: 0 }, { opacity: 1 }]
                : sheet
                  ? [{ transform: "translateY(100%)" }, { transform: "none" }]
                  : [
                        { opacity: 0, transform: "scale(0.96)" },
                        { opacity: 1, transform: "none" },
                    ],
            { duration: sheet ? 280 : 170, easing: sheet ? "cubic-bezier(0.32, 0.72, 0, 1)" : EASE },
        );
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
            {isOpen && open?.sheet && <div className="scrim" aria-hidden="true" onClick={() => onClose(true)} />}
            <div
                ref={ref}
                className="menu"
                id={spec.id}
                role="menu"
                aria-label={spec.label}
                hidden={!isOpen}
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
                        {item.note && <span className="mi-note">{item.note}</span>}
                    </button>
                ))}
            </div>
        </>
    );
};
