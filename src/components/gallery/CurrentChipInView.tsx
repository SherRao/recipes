"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * Scrolls the chip row sideways so the current chip is in view, centred, when it would start past an edge (on phones
 * a category's chip can sit off to the right). Instant, and only the row moves, never the page. Renders a hidden
 * marker inside the chip row's `nav` to find it; without JavaScript the row just starts at "all recipes".
 */
export const CurrentChipInView = () => {
    const ref = useRef<HTMLSpanElement>(null);
    useLayoutEffect(() => {
        const row = ref.current?.parentElement?.querySelector("ul");
        const chip = row?.querySelector<HTMLElement>('[aria-current="page"]');
        if (!row || !chip) return;
        const r = row.getBoundingClientRect();
        const c = chip.getBoundingClientRect();
        if (c.left >= r.left - 1 && c.right <= r.right + 1) return;
        row.scrollLeft += c.left - r.left - (r.width - c.width) / 2;
    }, []);
    return <span ref={ref} hidden />;
};
