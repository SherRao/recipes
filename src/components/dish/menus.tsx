"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { matches, NARROW } from "./browser";
import type { OpenMenu } from "./WordMenu";
import { dish } from "@/content/en/dish";

/*
 * What a dish page's controls share, for a recipe and a meal: which menu is open, the bar that follows the reader, and
 * where focus goes after a pick.
 */

/** The open menu, the bar's state and the refs both need, for one dish page. */
export const useMenus = () => {
    const [open, setOpen] = useState<OpenMenu | null>(null);
    const [barShown, setBarShown] = useState(false);
    const titleRef = useRef<HTMLHeadingElement>(null);
    const barRef = useRef<HTMLDivElement>(null);

    const close = useCallback(
        (returnFocus: boolean) => {
            if (open && returnFocus) open.invoker.focus({ preventScroll: true });
            setOpen(null);
        },
        [open],
    );

    /**
     * Makes a pick's change and closes the menu, with focus back on the control it was made from. If the change
     * removes that control, focus goes to `otherwise`'s element instead.
     */
    const settle = (invoker: HTMLElement, change: () => void, otherwise?: () => HTMLElement | null | undefined) => {
        invoker.focus({ preventScroll: true });
        flushSync(() => {
            change();
            setOpen(null);
        });
        if (!invoker.isConnected) otherwise?.()?.focus({ preventScroll: true });
    };

    // The bar shows while the title is scrolled up out of view.
    useEffect(() => {
        const title = titleRef.current;
        if (!title) return;
        const observer = new IntersectionObserver(([entry]) => {
            const show = !entry.isIntersecting && entry.boundingClientRect.top < 0;
            setBarShown(show);
            // A menu opened from the bar closes with it.
            if (!show) setOpen((current) => (current && barRef.current?.contains(current.invoker) ? null : current));
        });
        observer.observe(title);
        return () => observer.disconnect();
    }, []);

    return { open, setOpen, close, settle, barShown, titleRef, barRef };
};

export type Menus = ReturnType<typeof useMenus>;

/**
 * A menu button: a word of a sentence, or a spot on a meal's photo. Several can open the same menu, so `where` says
 * which one this is.
 */
export const MenuButton = ({
    menus: { open, setOpen, close },
    menu,
    where,
    className = "tok",
    label,
    style,
    children,
}: {
    menus: Menus;
    /** The menu it opens, and that menu's element id. */
    menu: { key: string; id: string };
    where: string;
    className?: string;
    /** Its accessible name, when its text isn't enough. */
    label?: string;
    style?: React.CSSProperties;
    children: ReactNode;
}) => {
    const expanded = open?.key === menu.key && open.invoker.dataset.where === where;
    const openFrom = (button: HTMLButtonElement, focus: OpenMenu["focus"]) =>
        setOpen({ key: menu.key, invoker: button, focus, sheet: matches(NARROW) });
    return (
        <button
            type="button"
            className={className}
            style={style}
            data-where={where}
            data-menu={menu.key}
            aria-label={label}
            aria-haspopup="menu"
            aria-expanded={expanded}
            aria-controls={menu.id}
            onClick={(e) => (expanded ? close(false) : openFrom(e.currentTarget, "checked"))}
            onKeyDown={(e) => {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                    e.preventDefault();
                    openFrom(e.currentTarget, e.key === "ArrowUp" ? "last" : "checked");
                }
            }}
        >
            {children}
        </button>
    );
};

/** The condensed title that follows the reader once the real one is out of view: a thumbnail and the sentence. */
export const Bar = ({ menus, thumb, children }: { menus: Menus; thumb: ReactNode; children: ReactNode }) => (
    <div
        ref={menus.barRef}
        className="hbar"
        role="region"
        aria-label={dish.versionBar}
        data-shown={menus.barShown || undefined}
        inert={!menus.barShown}
        aria-hidden={!menus.barShown}
    >
        <div className="wrap hbar-in">
            <div className="thumb">{thumb}</div>
            <p className="say">{children}</p>
        </div>
    </div>
);
