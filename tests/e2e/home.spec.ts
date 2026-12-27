import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { box, covered, gaps, moved, plates, ready, sideways, spots, swipe } from "./home";

const SIZES = [
    [1440, 900],
    [861, 900],
    [861, 640],
    [320, 568],
] as const;

const open = async (page: Page, size: readonly [number, number] = [1440, 900]) => {
    await page.setViewportSize({ width: size[0], height: size[1] });
    await page.goto("/");
};

/** How far the story is below the top of the window: 0 once the page rests on it. */
const storyTop = (page: Page) => page.locator("#story").evaluate((el) => Math.round(el.getBoundingClientRect().top));
const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

/** Drags the paused loop right round, a little at a time, checking no dish ever touches the words or controls. */
const pageClear = async (page: Page) => {
    const start = await spots(page);
    await page.mouse.move(start[0][0], start[0][1]);
    await page.mouse.down();
    for (let i = 1; i <= 24; i++) {
        const [cx, cy] = await page.locator(".loop").evaluate((el) => {
            const r = el.getBoundingClientRect();
            return [r.x + r.width / 2, r.y + r.height / 2];
        });
        const angle = (i / 24) * 2 * Math.PI;
        await page.mouse.move(cx + 100 * Math.sin(angle), cy - 100 * Math.cos(angle));
        // The hovered or focused dish's name may cross the words for a moment; the dishes may not.
        expect((await covered(page)).filter((hit) => hit.startsWith("dish"))).toEqual([]);
    }
    await page.mouse.up();
};

test.describe("the idle page", () => {
    test("asks what we're eating, shows today's picks and says why the site exists", async ({ page }) => {
        await page.goto("/");
        await expect(page).toHaveTitle("recipes");
        await expect(page.locator('meta[name="description"]')).toHaveAttribute(
            "content",
            "Things I cook, sorted by how I actually think about them.",
        );
        await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "recipes");
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("what are we eating?");
        await expect(page.locator(".lede")).toHaveText("everything i cook, some mine, some borrowed. why this exists");
        await expect(box(page)).toHaveValue("");

        const dishes = page.getByRole("region", { name: "today’s picks" }).getByRole("link");
        await expect(dishes).toHaveCount(7);
        const names = await dishes.allTextContents();
        expect(new Set(names).size).toBe(7);
        expect(names).not.toContain("Plain steamed rice");
        for (const dish of await dishes.all()) await expect(dish).toHaveAttribute("href", /^\/recipes\/[a-z-]+$/);

        const story = page.getByRole("region", { name: "why this exists" });
        await expect(story.locator(".big")).toHaveCount(3);
        await expect(story.locator(".try").getByRole("link")).toHaveText([
            "bougie in 30 mins",
            "something with mushrooms",
            "cheap instant",
            "something with rice",
        ]);
        // No gallery or chips: they're at /recipes.
        await expect(page.locator(".group, .chips")).toHaveCount(0);
        await expect(page.locator(".foot")).toHaveText("recipes");
    });

    for (const javaScriptEnabled of [true, false]) {
        test.describe(javaScriptEnabled ? "with scripts" : "without scripts", () => {
            test.use({ javaScriptEnabled });

            for (const size of SIZES) {
                test(`at ${size.join("×")}, no dish covers the words or controls, and they're evenly spaced`, async ({
                    page,
                }) => {
                    await open(page, size);
                    if (javaScriptEnabled) await ready(page);
                    await expect.poll(() => covered(page)).toEqual([]);
                    const [least, most] = await gaps(page);
                    const { width } = (await plates(page).first().boundingBox())!;
                    // Along the path the gaps are equal; straight across a corner is a little shorter.
                    expect(least).toBeGreaterThan(width);
                    expect(least / most).toBeGreaterThan(0.8);
                    expect(await sideways(page)).toBe(0);
                });
            }
        });
    }

    test("with reduced motion, every dish on a wide screen shows its name, clear of the words and the hint", async ({
        page,
    }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        for (const size of SIZES.slice(0, 3)) {
            await open(page, size);
            await ready(page);
            for (const name of await plates(page).locator("b").all()) await expect(name).toHaveCSS("opacity", "1");
            await expect.poll(() => covered(page)).toEqual([]);
            expect(await sideways(page)).toBe(0);
            if (size[1] === 900) await expect(page.locator(".hint-a")).toBeInViewport({ ratio: 1 });
        }
    });

    test("names the top dish in the middle of the circle on a phone, with its time and cost", async ({ page }) => {
        await open(page, [390, 844]);
        const tops = await plates(page).evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
        const top = plates(page).nth(tops.indexOf(Math.min(...tops)));
        const front = page.locator(".front");
        await expect(front.locator("b")).toHaveText(await top.innerText());
        await expect(front).toContainText(/\d+\s(min|hr).* · \$/);
        // The circle is under the search.
        const [loop, browse] = [await page.locator(".loop").boundingBox(), await page.locator(".browse").boundingBox()];
        expect(loop!.y).toBeGreaterThan(browse!.y + browse!.height);
    });

    test("shows a dish's name when it has keyboard focus, on a wide screen", async ({ page }) => {
        await open(page);
        const dish = plates(page).nth(2).getByRole("link");
        await expect(dish.locator("b")).toHaveCSS("opacity", "0");
        await page.locator(".browse").focus();
        for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
        await expect(dish).toBeFocused();
        await expect(dish.locator("b")).toHaveCSS("opacity", "1");
        await expect(dish).toHaveCSS("outline-style", "solid");
    });

    test("hides the hint once scrolled", async ({ page }) => {
        await open(page);
        const hint = page.getByRole("link", { name: "scroll for the story" });
        await expect(hint).toBeVisible();
        await page.mouse.wheel(0, 200);
        await expect(hint).toBeHidden();
    });

    test("goes to the story and back, taking focus along", async ({ page }) => {
        await open(page);
        await page.getByRole("link", { name: "why this exists" }).focus();
        await page.keyboard.press("Enter");
        await expect(page.locator("#story")).toBeFocused();
        await expect.poll(() => storyTop(page)).toBe(0);
        const story = (await page.locator("#story").boundingBox())!;
        expect(story.height).toBeGreaterThanOrEqual(900);
        await expect(page.locator(".foot")).toBeInViewport();

        await page.getByRole("link", { name: "back to top" }).press("Enter");
        await expect.poll(() => scrollY(page)).toBe(0);
        await page.keyboard.press("Tab");
        await expect(page.getByRole("link", { name: "why this exists" })).toBeFocused();
    });

    test.describe("without JavaScript", () => {
        test.use({ javaScriptEnabled: false });

        test("its links still lead to the story, the dishes and all recipes", async ({ page }) => {
            await open(page);
            await page.getByRole("link", { name: "why this exists" }).click();
            expect(await storyTop(page)).toBe(0);
            await page.getByRole("link", { name: "back to top" }).click();
            expect(await scrollY(page)).toBe(0);
            await page.getByRole("link", { name: "browse by vibe" }).click();
            await expect(page).toHaveURL(/\/recipes$/);
            await page.goto("/");
            await expect(page.getByRole("button", { name: "pause" })).toHaveCount(0);
            const dish = plates(page).first().getByRole("link");
            const href = await dish.getAttribute("href");
            await dish.click();
            await expect(page).toHaveURL(new RegExp(`${href}$`));
        });
    });
});

test.describe("the loop", () => {
    const pause = (page: Page) => page.getByRole("button", { name: "pause" });
    const still = (page: Page) => expect.poll(() => moved(page, 200)).toBeLessThan(0.1);

    test("moves from where the page was drawn, clear of the words all the way round", async ({ page, browser }) => {
        const unscripted = await browser.newPage({ javaScriptEnabled: false });
        for (const size of SIZES) {
            await open(unscripted, size);
            await open(page, size);
            await ready(page);
            await pause(page).click();
            // On the smallest phone the button is below the fold, and clicking it scrolled there.
            await page.evaluate(() => window.scrollTo(0, 0));
            // A second or so at a lap per 80 seconds: no jump when the script took over.
            const [drawn, now] = [await spots(unscripted), await spots(page)];
            for (const [i, [x, y]] of now.entries())
                expect(Math.hypot(x - drawn[i][0], y - drawn[i][1])).toBeLessThan(150);
            await pageClear(page);
        }
        await unscripted.close();
    });

    test("keeps moving until it's paused, and plays again", async ({ page }) => {
        await open(page);
        expect(await moved(page)).toBeGreaterThan(5);
        await pause(page).click();
        await still(page);
        await page.getByRole("button", { name: "play" }).click();
        await page.mouse.move(0, 0);
        await expect.poll(() => moved(page)).toBeGreaterThan(5);
    });

    test("stops while a dish has the pointer or keyboard focus, or the sheet is open", async ({ page, isMobile }) => {
        await open(page);
        if (!isMobile) {
            const [x, y] = (await spots(page))[1];
            await page.mouse.move(x, y);
            await still(page);
            await expect(plates(page).nth(1).locator("b")).toHaveCSS("opacity", "1");
            await page.mouse.move(0, 0);
            await expect.poll(() => moved(page)).toBeGreaterThan(5);
        }
        await page.locator(".browse").focus();
        await page.keyboard.press("Tab");
        await still(page);
        await page.keyboard.press("Shift+Tab");
        await expect.poll(() => moved(page)).toBeGreaterThan(5);
        await page.keyboard.press("Enter");
        await still(page);
    });

    test("turns when dragged, without opening the dish it's let go on", async ({ page }) => {
        await open(page);
        await pause(page).click();
        await still(page);
        const before = await spots(page);
        const [from, to] = [before[1], before[2]];
        await page.mouse.move(from[0], from[1]);
        await page.mouse.down();
        await page.mouse.move(to[0], to[1], { steps: 8 });
        await page.mouse.up();
        const after = await spots(page);
        expect(Math.hypot(after[1][0] - to[0], after[1][1] - to[1])).toBeLessThan(12);
        await page.waitForTimeout(300);
        await expect(page).toHaveURL(/\/$/);
        // A plain click still opens one.
        await page.mouse.click(after[3][0], after[3][1]);
        await expect(page).toHaveURL(/\/recipes\/[a-z-]+$/);
    });

    test("names each dish as it reaches the top of the circle on a phone", async ({ page }) => {
        await open(page, [390, 844]);
        await pause(page).click();
        const front = page.locator(".front b");
        const first = await front.textContent();
        const at = await spots(page);
        await page.mouse.move(at[1][0], at[1][1]);
        await page.mouse.down();
        await page.mouse.move(at[0][0], at[0][1], { steps: 8 });
        await page.mouse.up();
        await expect(front).not.toHaveText(first!);
        await expect(front).toHaveText((await plates(page).nth(1).innerText()).trim());
    });

    test("swiping up on a dish scrolls the page, and swiping across turns the loop", async ({ page, isMobile }) => {
        test.skip(!isMobile, "touch only");
        await open(page, [390, 844]);
        await pause(page).tap();
        await still(page);
        const before = await spots(page);
        await swipe(page, before[0], [80, 5]);
        const after = await spots(page);
        expect(after[0][0]).toBeGreaterThan(before[0][0] + 40);
        expect(await scrollY(page)).toBe(0);
        await swipe(page, after[2], [0, -250]);
        await expect.poll(() => scrollY(page)).toBeGreaterThan(100);
        await expect(page).toHaveURL(/\/$/);
    });

    test("moves again after coming back from a dish or an answer", async ({ page }) => {
        await open(page);
        await plates(page).nth(2).getByRole("link").press("Enter");
        await expect(page).toHaveURL(/\/recipes\/[a-z-]+$/);
        await page.goBack();
        await expect(page.locator(".loop")).toBeVisible();
        // The dish it was opened from can still have the focus, which holds the loop.
        await page.locator(".browse").focus();
        await expect.poll(() => moved(page)).toBeGreaterThan(5);
        await box(page).fill("mash");
        await box(page).press("Enter");
        await expect(page.locator(".home .say")).toBeVisible();
        await page.getByRole("button", { name: "clear and start over" }).click();
        await expect.poll(() => moved(page)).toBeGreaterThan(5);
    });

    test("with reduced motion, stands still with no pause control", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await open(page);
        await ready(page);
        await expect(pause(page)).toHaveCount(0);
        expect(await moved(page)).toBe(0);
    });
});

test.describe("scrolling", () => {
    const wheel = async (page: Page, by: number) => {
        await page.mouse.move(5, 300);
        await page.mouse.wheel(0, by);
    };

    test("a small wheel scroll settles on the story, and one back on the first screen", async ({ page, isMobile }) => {
        test.skip(isMobile, "mouse only");
        await open(page);
        await ready(page);
        await wheel(page, 60);
        await expect.poll(() => storyTop(page)).toBe(0);
        await page.waitForTimeout(300);
        await wheel(page, -60);
        await expect.poll(() => scrollY(page)).toBe(0);
    });

    test("a swipe settles on the story and back, and one that turns the loop stays put", async ({ page, isMobile }) => {
        test.skip(!isMobile, "touch only");
        await open(page, [390, 844]);
        await ready(page);
        await swipe(page, [195, 600], [0, -120]);
        await expect.poll(() => storyTop(page)).toBe(0);
        await page.waitForTimeout(300);
        await swipe(page, [195, 300], [0, 120]);
        await expect.poll(() => scrollY(page)).toBe(0);

        await swipe(page, (await spots(page))[0], [80, -4]);
        await page.waitForTimeout(600);
        expect(await scrollY(page)).toBe(0);

        // A tap on the way stops it there; it still ends on a screen.
        await swipe(page, [195, 600], [0, -120]);
        await swipe(page, [195, 100], [0, 0]);
        await expect.poll(async () => [0, 844].includes(await scrollY(page))).toBe(true);
    });

    test("a story taller than a small phone's window can be read to its end", async ({ page }) => {
        await open(page, [320, 568]);
        await ready(page);
        const end = () => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
        const top = await page.locator("#story").evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
        expect(await end()).toBeGreaterThan(top + 20);
        // Stops anywhere, including part way through the story and at its foot.
        for (const y of [150, top + 30, await end()]) {
            await page.evaluate((to) => window.scrollTo(0, to - 20), y);
            if (test.info().project.name === "chromium") await wheel(page, 20);
            else await page.evaluate((to) => window.scrollTo(0, to), y);
            await page.waitForTimeout(1200);
            expect(Math.abs((await scrollY(page)) - y)).toBeLessThan(3);
        }
        await expect(page.getByRole("link", { name: "back to top" })).toBeInViewport();
    });

    test("answers and the open sheet scroll freely", async ({ page, isMobile }) => {
        test.skip(isMobile, "mouse only");
        await open(page, [900, 500]);
        await ready(page);
        await page.getByRole("button", { name: "browse by vibe" }).click();
        await page.mouse.move(450, 250);
        await page.mouse.wheel(0, 60);
        const sheet = page.getByRole("dialog");
        await expect.poll(() => sheet.evaluate((el) => el.scrollTop)).toBe(60);
        await page.waitForTimeout(500);
        expect(await scrollY(page)).toBe(0);
        await page.keyboard.press("Escape");

        await box(page).fill("cheap");
        await box(page).press("Enter");
        await expect(page.locator(".say")).toBeVisible();
        await wheel(page, 130);
        await page.waitForTimeout(1200);
        expect(await scrollY(page)).toBe(130);
        await expect(page.locator("html")).not.toHaveClass(/lenis/);
    });

    test("with reduced motion nothing snaps, and links jump", async ({ page, isMobile }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await open(page);
        await ready(page);
        await page.getByRole("link", { name: "why this exists" }).click();
        expect(await storyTop(page)).toBe(0);
        await page.evaluate(() => window.scrollTo(0, 0));
        if (!isMobile) await wheel(page, 60);
        else await page.evaluate(() => window.scrollTo(0, 60));
        await page.waitForTimeout(800);
        expect(await scrollY(page)).toBe(60);
        await expect(page.locator("html")).not.toHaveClass(/lenis/);
    });
});

test.describe("the box's example asks", () => {
    const ASKS = ["something with mushrooms", "cheap instant", "something with rice", "bougie in 30 mins"];

    test("run once through and settle on the first", async ({ page }) => {
        await page.clock.install();
        await open(page);
        await ready(page);
        const name = "ask for something, or search by name";
        await expect(box(page)).toHaveAttribute("placeholder", "bougie in 30 mins");
        for (const ask of ASKS) {
            await page.clock.runFor(2800);
            await expect(box(page)).toHaveAttribute("placeholder", ask);
            await expect(box(page)).toHaveAccessibleName(name);
        }
        await page.clock.runFor(10_000);
        await expect(box(page)).toHaveAttribute("placeholder", "bougie in 30 mins");
    });

    test("stop when the box is focused", async ({ page }) => {
        await page.clock.install();
        await open(page);
        await ready(page);
        await page.clock.runFor(2800);
        await expect(box(page)).toHaveAttribute("placeholder", ASKS[0]);
        await box(page).focus();
        await expect(box(page)).toHaveAttribute("placeholder", "bougie in 30 mins");
        await page.clock.runFor(10_000);
        await expect(box(page)).toHaveAttribute("placeholder", "bougie in 30 mins");
    });

    test("stay still with reduced motion", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.clock.install();
        await open(page);
        await ready(page);
        await page.clock.runFor(6000);
        await expect(box(page)).toHaveAttribute("placeholder", "bougie in 30 mins");
    });
});

test.describe("asking from the home page", () => {
    test("an ask in the story is answered from the top, and clearing brings the idle page back", async ({ page }) => {
        await open(page);
        await page.getByRole("link", { name: "why this exists" }).click();
        await expect.poll(() => storyTop(page)).toBe(0);
        await page.getByRole("link", { name: "something with rice" }).click();
        await expect(page.locator(".say")).toBeVisible();
        await expect(box(page)).toHaveValue("something with rice");
        expect(await scrollY(page)).toBe(0);
        await expect(page.locator(".loop, .about, .hint, .chips").filter({ visible: true })).toHaveCount(0);
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);

        await page.getByRole("button", { name: "clear and start over" }).click();
        await expect(page).toHaveURL(/\/$/);
        await expect(box(page)).toHaveValue("");
        await expect(box(page)).toBeFocused();
        await expect(page.locator(".loop")).toBeVisible();
        await expect(page.locator(".say")).toBeHidden();
    });

    test("emptying the box brings the idle page back too, and what's typed next stays", async ({ page }) => {
        await page.goto("/?q=mash");
        await expect(box(page)).toHaveValue("mash");
        await box(page).fill("");
        await page.keyboard.type("r");
        await expect(page.locator(".loop")).toBeVisible();
        await expect(page).toHaveURL(/\/$/);
        await expect(box(page)).toHaveValue("r");
    });

    test("back from an answer or a dish, the box is empty and the page is idle", async ({ page }) => {
        await open(page);
        await box(page).fill("mash");
        await box(page).press("Enter");
        await expect(page.locator(".say")).toBeVisible();
        await page.goBack();
        await expect(page.locator(".loop")).toBeVisible();
        await expect(box(page)).toHaveValue("");

        await box(page).fill("m");
        await plates(page).nth(2).getByRole("link").press("Enter");
        await expect(page).toHaveURL(/\/recipes\/[a-z-]+$/);
        await page.goBack();
        await expect(page.locator(".loop")).toBeVisible();
        await expect(box(page)).toHaveValue("");
        await expect(page.locator(".home")).toHaveAttribute("data-mode", "idle");
    });

    test("the site's name clears a half-typed request", async ({ page }) => {
        await open(page);
        await box(page).fill("m");
        await page.getByRole("banner").getByRole("link", { name: "recipes" }).click();
        await expect(box(page)).toHaveValue("");
    });
});

test.describe("matches while typing", () => {
    const found = (page: Page) => page.locator(".typing .find-name a");

    test("show for part of a word, say how many, and never send what's typed", async ({ page }) => {
        const sent: string[] = [];
        page.on("request", (r) => sent.push(`${r.method()} ${decodeURIComponent(r.url())} ${r.postData() ?? ""}`));
        await open(page);
        await box(page).pressSequentially("m");
        await expect(page.locator(".loop")).toBeVisible();
        await box(page).pressSequentially("ush", { delay: 30 });
        await expect(found(page)).toHaveText(["Seared mixed veg", "Mapo tofu, healthy version"]);
        await expect(page.locator(".typing-n")).toHaveText("2 matches");
        await expect(page.locator("[aria-live]", { hasText: "2 matches" })).toBeAttached();
        await expect(page.locator(".loop, .about, .hint, .loop-pause").filter({ visible: true })).toHaveCount(0);
        await expect(box(page)).toBeFocused();
        await expect(page).toHaveURL(/\/$/);
        await page.waitForTimeout(500);
        expect(sent.filter((r) => /mus/i.test(r))).toEqual([]);

        await box(page).fill("");
        await expect(page.locator(".loop")).toBeVisible();
        await expect(page.locator(".typing")).toHaveCount(0);
    });

    test("with nothing yet, says to keep going or submit", async ({ page }) => {
        await open(page);
        await box(page).fill("zzz");
        await expect(page.locator(".typing-n")).toHaveText("nothing yet. keep going, or hit go.");
        await expect(found(page)).toHaveCount(0);
        await box(page).press("Enter");
        await expect(page.locator(".say")).toContainText("nothing fits all of that.");
        await expect(page.locator(".typing")).toHaveCount(0);
    });

    test("replace an answer while typing over it, from the top of the page", async ({ page }) => {
        await page.goto("/?q=something+cheap");
        await expect(page.locator(".say")).toBeVisible();
        await page.evaluate(() => window.scrollTo(0, 400));
        await box(page).fill("mash");
        await expect(found(page)).toHaveText(["Restaurant mash"]);
        await expect(page.locator(".say")).toBeHidden();
        expect(await scrollY(page)).toBe(0);
        // Typing the answer's own request again brings it back.
        await box(page).fill("something cheap");
        await expect(page.locator(".say")).toBeVisible();
        await expect(page.locator(".typing")).toHaveCount(0);
    });

    test("say to submit when the search data can't load", async ({ page }) => {
        await page.route("**/api/search", (route) => route.abort());
        await open(page);
        await box(page).fill("mash");
        await expect(page.locator(".typing-n")).toHaveText("hit go to look it up.");
        await box(page).press("Enter");
        await expect(page.locator(".say")).toBeVisible();
    });

    test("the search data loads when the box is focused, not with the page", async ({ page }) => {
        const loads: string[] = [];
        page.on("request", (r) => r.url().endsWith("/api/search") && loads.push(r.url()));
        await open(page);
        await ready(page);
        await page.waitForTimeout(500);
        expect(loads).toHaveLength(0);
        await box(page).focus();
        await expect.poll(() => loads.length).toBe(1);
        await box(page).fill("mash");
        await expect(found(page)).toHaveCount(1);
        expect(loads).toHaveLength(1);
    });
});

test.describe("the box's keys", () => {
    test("/ focuses it, from the story too, and leaves it empty", async ({ page }) => {
        await open(page);
        await ready(page);
        await page.keyboard.press("/");
        await expect(box(page)).toBeFocused();
        await expect(box(page)).toHaveValue("");
        // In the box it's a character.
        await page.keyboard.press("/");
        await expect(box(page)).toHaveValue("/");
        await page.keyboard.press("Escape");

        await page.getByRole("link", { name: "why this exists" }).click();
        await expect.poll(() => storyTop(page)).toBe(0);
        await page.keyboard.press("/");
        await expect(box(page)).toBeFocused();
        await expect.poll(() => scrollY(page)).toBe(0);
    });

    test("/ does nothing with the sheet open", async ({ page }) => {
        await open(page);
        await page.getByRole("button", { name: "browse by vibe" }).click();
        await page.keyboard.press("/");
        await expect(page.getByRole("dialog")).toBeVisible();
        await expect(box(page)).not.toBeFocused();
    });

    test("Escape clears it, and an answer with it", async ({ page }) => {
        await open(page);
        await box(page).fill("mush");
        await expect(page.locator(".typing")).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(box(page)).toHaveValue("");
        await expect(box(page)).toBeFocused();
        await expect(page.locator(".loop")).toBeVisible();

        await page.goto("/?q=mash");
        await expect(page.locator(".say")).toBeVisible();
        await box(page).press("Escape");
        await expect(page).toHaveURL(/\/$/);
        await expect(page.locator(".loop")).toBeVisible();
    });
});

test.describe("browsing by vibe", () => {
    const sheet = (page: Page) => page.getByRole("dialog", { name: "what’s the vibe?" });
    const opener = (page: Page) => page.getByRole("button", { name: "browse by vibe" });

    test("opens a sheet with a tile for everything and one per category, each with its own photo", async ({ page }) => {
        await page.goto("/");
        await opener(page).click();
        await expect(sheet(page).locator(".tile b")).toHaveText([
            "all recipes",
            "bougie",
            "instant",
            "no-cook",
            "mid but slaps",
            "crowd",
        ]);
        await expect(sheet(page).locator(".tile").first()).toHaveAccessibleName(
            "all recipes 8 recipes every vibe at once.",
        );
        // Steak night and two recipes.
        await expect(sheet(page).locator(".tile").nth(1)).toHaveAccessibleName(/^bougie 3 recipes/);
        await expect(sheet(page).locator(".tile").nth(2)).toHaveAccessibleName(/^instant 1 recipe a packet/);
        const photos = await sheet(page)
            .locator("img")
            .evaluateAll((els) => els.map((el) => new URL((el as HTMLImageElement).src).searchParams.get("url")));
        expect(new Set(photos).size).toBe(6);
    });

    test("closes with Escape, its close button or a tap outside, giving focus back", async ({ page }) => {
        await page.goto("/");
        for (const close of [
            () => page.keyboard.press("Escape"),
            () => sheet(page).getByRole("button", { name: "close" }).click(),
            () => page.mouse.click(4, 4),
        ]) {
            await opener(page).press("Space");
            await expect(sheet(page)).toBeVisible();
            await close();
            await expect(sheet(page)).toBeHidden();
            await expect(opener(page)).toBeFocused();
            await expect(page.locator("html")).not.toHaveAttribute("data-lock");
        }
    });

    test("a tile goes to its page, and coming back finds the sheet closed", async ({ page }) => {
        await page.goto("/");
        await opener(page).click();
        await sheet(page).getByRole("link", { name: "bougie" }).click();
        await expect(page).toHaveURL(/\/categories\/bougie$/);
        await expect(page.locator("html")).not.toHaveAttribute("data-lock");
        await page.goBack();
        await expect(opener(page)).toBeVisible();
        await expect(sheet(page)).toBeHidden();
        await opener(page).click();
        await sheet(page).getByRole("link", { name: "all recipes" }).click();
        await expect(page).toHaveURL(/\/recipes$/);
    });
});

test.describe("accessibility", () => {
    const states: [name: string, address: string, act: (page: Page) => Promise<unknown>][] = [
        ["the idle page", "/", (page) => ready(page)],
        [
            "the open sheet",
            "/",
            async (page) => {
                await page.getByRole("button", { name: "browse by vibe" }).click();
                await expect(page.getByRole("dialog")).toHaveCSS("opacity", "1");
            },
        ],
        [
            "matches while typing",
            "/",
            async (page) => {
                await box(page).fill("mash");
                await expect(page.locator(".typing .find")).not.toHaveCount(0);
            },
        ],
        ["an answer", "/?q=something+cheap", (page) => expect(page.locator(".find.pick")).toBeVisible()],
        [
            "an answer with nothing",
            "/?q=super+expensive+steak+dinner+quick",
            (page) => expect(page.locator(".rx")).toBeVisible(),
        ],
        ["all recipes", "/recipes", (page) => expect(page.locator(".card").first()).toBeVisible()],
    ];
    for (const [name, address, act] of states) {
        test(`${name} has no axe violations and no sideways scrolling, narrow and wide, light and dark`, async ({
            page,
        }) => {
            for (const width of [320, 1440]) {
                for (const colorScheme of ["light", "dark"] as const) {
                    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
                    await page.setViewportSize({ width, height: 800 });
                    await page.goto(address);
                    await act(page);
                    // Checked once everything has faded in: mid-fade, colours are lighter than they end up.
                    await page.waitForFunction(() =>
                        document
                            .getAnimations()
                            // Not the ones that follow scrolling, like the chip row's fading edges.
                            .every((a) => a.playState === "finished" || !(a.timeline instanceof DocumentTimeline)),
                    );
                    const { violations } = await new AxeBuilder({ page }).analyze();
                    expect(violations, `${width} ${colorScheme}`).toEqual([]);
                    expect(await sideways(page), `${width} ${colorScheme}`).toBe(0);
                }
            }
        });
    }

    test("with motion on, the moving page has no axe violations", async ({ page }) => {
        await open(page);
        await ready(page);
        await page.waitForTimeout(1200);
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
});
