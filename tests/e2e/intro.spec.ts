import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { box, covered, moved, plates, ready } from "./home";

const WIDE = [1440, 900] as const;
const NARROW = [390, 844] as const;
const SIZES = [
    ["wide", WIDE],
    ["narrow", NARROW],
] as const;

const state = (page: Page) => page.evaluate(() => document.documentElement.dataset.intro);
const inState = (page: Page, name: string) => expect(page.locator("html")).toHaveAttribute("data-intro", name);

/** The first screen's words and controls. */
const WORDS = [".top", ".home h1", ".ask", ".browse"];

/** How visible an element is, counting what it's inside. */
const seen = (page: Page, selector: string) =>
    page
        .locator(selector)
        .first()
        .evaluate((el) => {
            let opacity = 1;
            for (let at: Element | null = el; at; at = at.parentElement)
                opacity *= Number(getComputedStyle(at).opacity);
            return opacity;
        });

type Entry = { state: string | null; at: number };

/** Notes every change of the intro's state, and when. */
const watch = (page: Page) =>
    page.addInitScript(() => {
        const log: Entry[] = [];
        Object.assign(window, { introLog: log });
        new MutationObserver(() => {
            const now = document.documentElement.getAttribute("data-intro");
            if (now !== log.at(-1)?.state) log.push({ state: now, at: performance.now() });
        }).observe(document, { attributes: true, subtree: true, attributeFilter: ["data-intro"] });
    });
const log = (page: Page) => page.evaluate(() => (window as unknown as { introLog: Entry[] }).introLog);

const open = async (page: Page, [width, height]: readonly [number, number], address = "/") => {
    await page.setViewportSize({ width, height });
    await page.goto(address, { waitUntil: "commit" });
};

/** Keeps the dishes stacked: one photo doesn't come until `release`. */
const holdPhoto = async (page: Page) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let first = true;
    await page.route("**/_next/image**", async (route) => {
        if (first) {
            first = false;
            await held;
        }
        await route.continue().catch(() => {});
    });
    return release;
};

const holdScripts = (page: Page) => page.route("**/_next/static/**/*.js*", () => {});
const failScripts = (page: Page) => page.route("**/_next/static/**/*.js*", (route) => route.abort());

const centreOf = async (page: Page, selector: string): Promise<[number, number]> => {
    const r = (await page.locator(selector).boundingBox())!;
    return [r.x + r.width / 2, r.y + r.height / 2];
};
/** Where the dishes stack. */
const middle = (page: Page) => centreOf(page, ".loop");

/** Makes the fan-out last long enough to press during it: its closing timer comes late. */
const holdFan = (page: Page) =>
    page.addInitScript(() => {
        const real = window.setTimeout;
        window.setTimeout = ((act: () => void, ms = 0) =>
            real(act, ms > 690 && ms <= 700 ? 5000 : ms)) as typeof window.setTimeout;
    });

/** Nothing opened, and everything shows in place. */
const finished = async (page: Page) => {
    await inState(page, "done");
    for (const words of WORDS) await expect.poll(() => seen(page, words)).toBe(1);
    await expect(plates(page).first().getByRole("link")).toHaveCSS("opacity", "1");
    await expect.poll(() => covered(page)).toEqual([]);
};

for (const [name, size] of SIZES) {
    test.describe(`on a ${name} window`, () => {
        test("the dishes stack, fan out, and the loop starts where they stop", async ({ page }) => {
            await watch(page);
            await page.addInitScript(() => {
                // Every dish's place, each frame from the fan-out on.
                const frames: { state?: string; at: number; spots: number[][] }[] = [];
                Object.assign(window, { introFrames: frames });
                const note = () => {
                    const { intro } = document.documentElement.dataset;
                    if (intro === "fan" || intro === "done")
                        frames.push({
                            state: intro,
                            at: performance.now(),
                            spots: [...document.querySelectorAll(".plate")].map((el) => {
                                const r = el.getBoundingClientRect();
                                return [r.x + r.width / 2, r.y + r.height / 2];
                            }),
                        });
                    if (frames.length < 90) requestAnimationFrame(note);
                };
                requestAnimationFrame(note);
            });
            await open(page, size);
            await inState(page, "done");
            expect((await log(page)).map((entry) => entry.state)).toEqual(["gather", "fan", "done"]);
            await expect.poll(() => moved(page)).toBeGreaterThan(2);

            type Frame = { state: string; at: number; spots: number[][] };
            const frames = () => page.evaluate(() => (window as unknown as { introFrames: Frame[] }).introFrames);
            await expect.poll(async () => (await frames()).length).toBe(90);
            const all = await frames();
            // They set off from the middle.
            const [x, y] = await middle(page);
            const [width] = await plates(page).evaluateAll((els) => els.map((el) => el.clientWidth));
            for (const [px, py] of all[0].spots) expect(Math.hypot(px - x, py - y)).toBeLessThan(width);
            // From the last frame of the movement on, only the loop's own slow turning: no jump.
            const last = all.findLastIndex((frame) => frame.state === "fan");
            expect(last).toBeGreaterThan(0);
            for (let i = last + 1; i < all.length; i++) {
                const step = all[i].spots.map(([a, b], n) =>
                    Math.hypot(a - all[i - 1].spots[n][0], b - all[i - 1].spots[n][1]),
                );
                const slow = ((all[i].at - all[i - 1].at) / 1000) * 60;
                expect(Math.max(...step)).toBeLessThan(slow + 1.5);
            }
        });

        test("a photo that doesn't come holds the stack only until 2.5 seconds", async ({ page }) => {
            await watch(page);
            const release = await holdPhoto(page);
            await open(page, size);
            await inState(page, "done");
            const [, fan, done] = await log(page);
            expect(fan.state).toBe("fan");
            expect(fan.at).toBeGreaterThan(2400);
            expect(fan.at).toBeLessThan(2900);
            expect(done.at - fan.at).toBeLessThan(1200);
            // The late one shows its empty plate meanwhile.
            await expect(page.locator(".plate:not([data-landed])")).toHaveCount(1);
            await finished(page);
            release();
        });

        test("a key ends it, and still does what it does", async ({ page }) => {
            await holdPhoto(page);
            await open(page, size);
            await ready(page);
            await inState(page, "gather");
            await page.keyboard.press("/");
            await finished(page);
            await expect(box(page)).toBeFocused();
            await expect(box(page)).toHaveValue("");
        });

        test("a scroll ends it", async ({ page, isMobile }) => {
            await holdPhoto(page);
            await open(page, size);
            await ready(page);
            await inState(page, "gather");
            if (isMobile) await page.evaluate(() => window.scrollBy(0, 30));
            else await page.mouse.wheel(0, 30);
            await inState(page, "done");
        });

        test("if the scripts can't load, the page shows by itself", async ({ page }) => {
            await watch(page);
            await failScripts(page);
            await open(page, size);
            await finished(page);
            const entries = await log(page);
            expect(entries.map((entry) => entry.state)).toEqual(["gather", "done"]);
            expect(entries[1].at).toBeLessThan(2900);
        });

        test("a press before the scripts run ends it", async ({ page, isMobile }) => {
            await holdScripts(page);
            await open(page, size);
            await inState(page, "gather");
            const [x, y] = await middle(page);
            if (isMobile) await page.touchscreen.tap(x, y);
            else await page.mouse.click(x, y);
            expect(await state(page)).toBe("done");
            await finished(page);
            await expect(page).toHaveURL(/\/$/);
        });

        test("it has no axe violations once it's over", async ({ page }) => {
            await open(page, size);
            await inState(page, "done");
            await ready(page);
            await page.waitForTimeout(400);
            expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
        });

        test("with reduced motion there's none", async ({ page }) => {
            await watch(page);
            await page.emulateMedia({ reducedMotion: "reduce" });
            await open(page, size);
            await ready(page);
            expect(await log(page)).toEqual([]);
            for (const words of WORDS) expect(await seen(page, words)).toBe(1);
            expect(await moved(page, 200)).toBe(0);
        });
    });
}

test.describe("on a wide window", () => {
    test("the words are hidden, but still there to be read, until the dishes fan out", async ({ page }) => {
        const release = await holdPhoto(page);
        await open(page, WIDE);
        await ready(page);
        await inState(page, "gather");
        for (const words of [...WORDS, ".hint", ".about"]) expect(await seen(page, words)).toBe(0);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("what are we eating?");
        await expect(box(page)).toBeVisible();
        release();
        await finished(page);
    });

    for (const during of ["gather", "fan"] as const) {
        test(`a click or a tap during the ${during} opens nothing`, async ({ page, hasTouch }) => {
            if (during === "fan") await holdFan(page);
            else await holdPhoto(page);
            await open(page, WIDE);
            await ready(page);
            await inState(page, during);
            // On the dishes, or on the words while they're still invisible.
            const spot = during === "gather" ? await middle(page) : await centreOf(page, ".browse");
            if (hasTouch) await page.touchscreen.tap(...spot);
            else await page.mouse.click(...spot);
            expect(await state(page)).toBe("done");
            await finished(page);
            await page.waitForTimeout(400);
            await expect(page).toHaveURL(/\/$/);
            await expect(page.getByRole("dialog")).toBeHidden();
            // The next one works.
            if (hasTouch) await page.locator(".browse").tap();
            else await page.locator(".browse").click();
            await expect(page.getByRole("dialog")).toBeVisible();
        });
    }
});

test.describe("on a narrow window", () => {
    test("the words stay, and only the name in the circle makes way", async ({ page }) => {
        const release = await holdPhoto(page);
        await open(page, NARROW);
        await ready(page);
        await inState(page, "gather");
        for (const words of WORDS) expect(await seen(page, words)).toBe(1);
        expect(await seen(page, ".front")).toBe(0);
        expect((await covered(page)).filter((hit) => !hit.endsWith(".front > *"))).toEqual([]);
        release();
        await finished(page);
        expect(await seen(page, ".front")).toBe(1);
    });

    test("the dishes never widen the page", async ({ page }) => {
        await page.addInitScript(() => {
            const widths = new Set<string>();
            Object.assign(window, { introWidths: widths });
            const note = () => {
                if (document.documentElement.dataset.intro === "fan") {
                    const { overflowX } = getComputedStyle(document.documentElement);
                    widths.add(`${innerWidth} ${visualViewport!.scale} ${overflowX}`);
                }
                requestAnimationFrame(note);
            };
            requestAnimationFrame(note);
        });
        await open(page, NARROW);
        await inState(page, "done");
        const widths = await page.evaluate(() => [...(window as unknown as { introWidths: Set<string> }).introWidths]);
        expect(widths).toEqual(["390 1 hidden"]);
    });

    test("a press on a control works, and one on the dishes opens nothing", async ({ page, hasTouch }) => {
        const press = async (spot: [number, number]) =>
            hasTouch ? page.touchscreen.tap(...spot) : page.mouse.click(...spot);
        await holdPhoto(page);
        await open(page, NARROW);
        await ready(page);
        await inState(page, "gather");
        // Where a dish will be as soon as the intro is over.
        const loop = (await page.locator(".loop").boundingBox())!;
        await press([loop.x + loop.width / 2, loop.y + 40]);
        await finished(page);
        await page.waitForTimeout(400);
        await expect(page).toHaveURL(/\/$/);

        await page.evaluate(() => sessionStorage.clear());
        await holdPhoto(page);
        await page.reload({ waitUntil: "commit" });
        await ready(page);
        await inState(page, "gather");
        await press(await centreOf(page, ".browse"));
        await expect(page.getByRole("dialog")).toBeVisible();
        await inState(page, "done");
    });
});

test.describe("it plays once, on the plain home page", () => {
    // A login or a redirect in front of the site, like a Vercel preview's, can name the home page as the referrer.
    test("it plays when the referrer is the home page itself", async ({ page, baseURL }) => {
        await watch(page);
        await page.goto("/", { referer: `${baseURL}/` });
        await inState(page, "done");
        expect((await log(page)).map((entry) => entry.state)).toEqual(["gather", "fan", "done"]);
    });

    test("not when arriving from another page of the site", async ({ page, baseURL }) => {
        await watch(page);
        await page.goto("/", { referer: `${baseURL}/recipes` });
        await ready(page);
        expect(await log(page)).toEqual([]);
    });

    test("leaving the page part way ends it", async ({ page }) => {
        await holdPhoto(page);
        await open(page, WIDE);
        await ready(page);
        await inState(page, "gather");
        // Presses and keys end it themselves, so this goes without one.
        await page.evaluate(() =>
            (window as unknown as { next: { router: { push: (to: string) => void } } }).next.router.push("/recipes"),
        );
        await expect(page).toHaveURL(/\/recipes$/);
        expect(await state(page)).toBe("done");
        expect(await seen(page, ".top")).toBe(1);
    });

    test("not on a reload, nor on coming back from a dish", async ({ page }) => {
        await watch(page);
        await open(page, WIDE);
        await inState(page, "done");
        await plates(page).nth(2).getByRole("link").press("Enter");
        await expect(page).toHaveURL(/\/recipes\/[a-z-]+$/);
        await page.goBack();
        await expect(page.locator(".loop")).toBeVisible();
        await page.waitForTimeout(300);
        expect(await log(page)).toHaveLength(3);
        await finished(page);

        await page.reload();
        await ready(page);
        expect(await log(page)).toEqual([]);
    });

    for (const hydrated of [true, false]) {
        test(`not on arriving from another page of the site, ${hydrated ? "within it" : "by a full load"}`, async ({
            page,
        }) => {
            await watch(page);
            // Until the page's scripts run, its links are ordinary ones.
            if (!hydrated) await failScripts(page);
            await open(page, WIDE, "/recipes");
            if (hydrated) await page.waitForLoadState("networkidle");
            await page.getByRole("banner").getByRole("link", { name: "recipes" }).click();
            await expect(page.locator(".loop")).toBeVisible();
            await page.waitForTimeout(300);
            expect(await log(page)).toEqual([]);
            for (const words of WORDS) expect(await seen(page, words)).toBe(1);
            if (hydrated) await expect.poll(() => moved(page)).toBeGreaterThan(5);
        });
    }

    for (const address of ["/?q=cheap", "/#story"]) {
        test(`not at ${address}`, async ({ page }) => {
            await watch(page);
            await open(page, WIDE, address);
            await expect(page.locator(address === "/#story" ? "#story" : ".say")).toBeVisible();
            await ready(page);
            expect(await log(page)).toEqual([]);
        });
    }

    test("not if the browser can't remember it", async ({ page }) => {
        await watch(page);
        await page.addInitScript(() => {
            Storage.prototype.setItem = () => {
                throw new DOMException("full", "QuotaExceededError");
            };
        });
        await open(page, WIDE);
        await ready(page);
        expect(await log(page)).toEqual([]);
    });
});

test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    test("there's none", async ({ page }) => {
        await open(page, WIDE);
        await expect(page.locator("html")).not.toHaveAttribute("data-intro");
        for (const words of WORDS) expect(await seen(page, words)).toBe(1);
    });
});
