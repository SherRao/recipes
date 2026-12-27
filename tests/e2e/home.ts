import { expect, type Page } from "@playwright/test";

/** The home page's search box. */
export const box = (page: Page) =>
    page.getByRole("search").getByRole("textbox", { name: "ask for something, or search by name" });

export const plates = (page: Page) => page.locator(".plate");

/** The site's first screen's words and controls that a dish must never cover, by selector. */
const CLEAR = [".home h1", ".lede", ".ask", ".browse", ".picks-note", ".front > *", ".hint-a", ".loop-pause"];

/**
 * The dishes, and their names when shown, that touch any of the first screen's words or controls, as "dish 3 on .ask".
 * Text is measured by its lines, not its box, and a dish as the circle it is.
 */
export const covered = (page: Page) =>
    page.evaluate((selectors) => {
        const lines = selectors.flatMap((selector) =>
            [...document.querySelectorAll<HTMLElement>(selector)]
                .filter((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
                .flatMap((el) => {
                    if (["ask", "browse"].includes(el.className)) return [{ selector, r: el.getBoundingClientRect() }];
                    const range = document.createRange();
                    range.selectNodeContents(el);
                    return [...range.getClientRects()].map((r) => ({ selector, r }));
                }),
        );
        const hits: string[] = [];
        document.querySelectorAll(".plate").forEach((plate, i) => {
            const p = plate.getBoundingClientRect();
            const [x, y, radius] = [p.x + p.width / 2, p.y + p.height / 2, p.width / 2];
            for (const { selector, r } of lines) {
                const dx = Math.max(r.left - x, 0, x - r.right);
                const dy = Math.max(r.top - y, 0, y - r.bottom);
                if (Math.hypot(dx, dy) < radius) hits.push(`dish ${i} on ${selector}`);
            }
            const name = plate.querySelector("b")!;
            if (getComputedStyle(name).opacity !== "1" || getComputedStyle(name).width === "1px") return;
            const n = name.getBoundingClientRect();
            for (const { selector, r } of lines) {
                if (n.left < r.right && n.right > r.left && n.top < r.bottom && n.bottom > r.top)
                    hits.push(`name ${i} on ${selector}`);
            }
        });
        return hits;
    }, CLEAR);

/** The shortest and longest distance from a dish to the next one round the loop, centre to centre, in pixels. */
export const gaps = (page: Page) =>
    plates(page).evaluateAll((els) => {
        const at = els.map((el) => {
            const r = el.getBoundingClientRect();
            return [r.x + r.width / 2, r.y + r.height / 2];
        });
        const d = at.map(([x, y], i) => {
            const [nx, ny] = at[(i + 1) % at.length];
            return Math.hypot(nx - x, ny - y);
        });
        return [Math.min(...d), Math.max(...d)];
    });

export const sideways = (page: Page) =>
    page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Waits until the page's scripts have taken over the home page. */
export const ready = (page: Page) => expect(page.locator(".home")).toHaveAttribute("data-mode", /./);

/** Where every dish's centre is in the window. */
export const spots = (page: Page) =>
    plates(page).evaluateAll((els) =>
        els.map((el) => {
            const r = el.getBoundingClientRect();
            return [r.x + r.width / 2, r.y + r.height / 2];
        }),
    );

/** The furthest any dish moves over `ms`. */
export const moved = async (page: Page, ms = 500) => {
    const before = await spots(page);
    await page.waitForTimeout(ms);
    const after = await spots(page);
    return Math.max(...before.map(([x, y], i) => Math.hypot(after[i][0] - x, after[i][1] - y)));
};

/** One finger down, moved by `by` over about 130ms, then lifted. */
export const swipe = async (page: Page, [x, y]: number[], [dx, dy]: [number, number]) => {
    const touch = await page.context().newCDPSession(page);
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 8; i++) {
        const touchPoints = [{ x: x + (dx * i) / 8, y: y + (dy * i) / 8 }];
        await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints });
        await page.waitForTimeout(16);
    }
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
};
