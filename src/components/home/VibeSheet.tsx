"use client";

import { IconChevronDown, IconX } from "@tabler/icons-react";
import Link from "next/link";
import { useId, useLayoutEffect, useRef } from "react";
import { useHydrated } from "@/components/dish/browser";
import { common } from "@/content/en/common";
import { home } from "@/content/en/home";

/**
 * "browse by vibe": a link to `/recipes` that, once the page's scripts run, opens a sheet of vibes instead (a native
 * dialog). Escape, its close button or a tap outside closes it, and focus goes back to the control.
 */
export const VibeSheet = ({ children }: { children: React.ReactNode }) => {
    const sheet = useRef<HTMLDialogElement>(null);
    const hydrated = useHydrated();
    const heading = useId();

    const open = () => {
        sheet.current?.showModal();
        document.documentElement.setAttribute("data-lock", "");
    };

    // Next hides this page rather than unmounting it when a tile is picked: it shouldn't come back with the sheet open.
    useLayoutEffect(() => {
        const dialog = sheet.current;
        return () => {
            if (!dialog?.open) return;
            dialog.close();
            document.documentElement.removeAttribute("data-lock");
        };
    }, []);

    return (
        <>
            <Link
                className="browse"
                href="/recipes"
                {...(hydrated && { role: "button", "aria-haspopup": "dialog" })}
                onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                    e.preventDefault();
                    open();
                }}
                onKeyDown={(e) => {
                    if (e.key !== " ") return;
                    e.preventDefault();
                    open();
                }}
            >
                {`${common.browseByVibe} `}
                <IconChevronDown aria-hidden="true" size={16} stroke={1.5} />
            </Link>
            <dialog
                ref={sheet}
                className="sheet"
                aria-labelledby={heading}
                onClose={() => document.documentElement.removeAttribute("data-lock")}
                onClick={(e) => {
                    // The backdrop's clicks land on the dialog itself, outside its box.
                    if (e.target !== e.currentTarget) return;
                    const r = e.currentTarget.getBoundingClientRect();
                    const inside =
                        e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
                    if (!inside) e.currentTarget.close();
                }}
            >
                <div className="sheet-top">
                    <h2 id={heading}>{home.vibeSheet.title}</h2>
                    <button
                        type="button"
                        className="sheet-x"
                        aria-label={home.vibeSheet.close}
                        onClick={() => sheet.current?.close()}
                    >
                        <IconX aria-hidden="true" size={16} stroke={1.5} />
                    </button>
                </div>
                {children}
            </dialog>
        </>
    );
};
