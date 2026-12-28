import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "../test";

/*
 * Search read by the AI (add-prompt-search 10.2 and 10.5), on a server whose canned parser (SEARCH_AI=fake) knows the
 * brief's four requests, fails on one and reads the rest by keyword.
 */

const box = (page: Page) =>
    page.getByRole("search").getByRole("textbox", { name: "ask for something, or search by name" });
const ask = async (page: Page, request: string) => {
    await box(page).fill(request);
    await box(page).press("Enter");
};
const heard = (page: Page) => page.locator(".heard").getByRole("link", { name: /^drop / });
const say = (page: Page) => page.locator(".search-view .say");
const names = (page: Page) => page.locator(".find-name a");
const live = (page: Page) => page.locator("[data-says=answer]");
const main = (page: Page) => page.locator("main.home");

const noViolations = async (page: Page) => {
    // Mid-fade, colours are lighter than they end up.
    await page.waitForFunction(() =>
        document
            .getAnimations()
            .every((a) => a.playState === "finished" || a.effect?.getTiming().iterations === Infinity),
    );
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
};

/** Holds back the server's answers to requests until the returned function is called. */
const holdAnswers = async (page: Page) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(
        (url) => url.pathname === "/" && url.searchParams.has("q"),
        async (route) => {
            await held;
            await route.continue().catch(() => {});
        },
    );
    return release;
};

const BOUGIE = "bougie recipes that i can make in 30 mins";
const requests = [
    {
        request: BOUGIE,
        filters: ["bougie", "under 30 min"],
        says: "bougie in 30 minutes? go with the pan-seared steak.",
        template: "something bougie, under 30 min? go with the pan-seared steak.",
        address: "via=ai&cat=bougie&time=30",
    },
    {
        request: "recipes with instant ramen that are cheap AND fancy",
        filters: ["instant", "$ only", "with instant ramen"],
        says: "cheap, fancy, and from a packet? nothing fits all of that.",
        template: "something cheap instant with instant ramen? nothing fits all of that.",
        address: "via=ai&cat=instant&cost=1&has=instant+ramen",
    },
    {
        request: "potluck dish i can make in less than 6 hrs and will last a 2hr drive",
        filters: ["under 6 hr", "travels 2 hr"],
        says: "potluck that survives a 2hr drive? go with the cucumber and tomato salad.",
        template: "under 6 hr, travels 2 hr? go with the cucumber and tomato salad.",
        address: "via=ai&time=360&travels=2",
    },
    {
        request: "super expensive steak dinner quick",
        filters: ["under 30 min", "$$$ only", "“steak”"],
        says: "going all out on steak? nothing fits all of that.",
        template: "pricey steak, under 30 min? nothing fits all of that.",
        address: "via=ai&time=30&cost=3&kw=steak",
    },
];

test.describe("a request typed in the box", () => {
    for (const { request, filters, says, template, address } of requests) {
        test(`“${request}” gets the AI's words, and its shared address the template's`, async ({ page, browser }) => {
            await page.goto("/");
            await ask(page, request);
            await expect(say(page)).toHaveText(says);
            await expect(heard(page)).toHaveText(filters.map((f) => `drop ${f}`));
            await expect(live(page)).toContainText(says);
            await expect(page).toHaveURL((url) => url.search.endsWith(address));
            // Swapping the address didn't ask again.
            await expect(say(page)).toHaveText(says);
            await expect(box(page)).toHaveValue(request);
            const found = await names(page).allTextContents();

            const friend = await browser.newContext();
            const theirs = await friend.newPage();
            await theirs.goto(page.url());
            await expect(say(theirs)).toHaveText(template);
            await expect(heard(theirs)).toHaveText(filters.map((f) => `drop ${f}`));
            expect(await names(theirs).allTextContents()).toEqual(found);
            await friend.close();
        });
    }

    test("from a dish page's header gets the AI's words too", async ({ page, isMobile }) => {
        test.skip(isMobile, "phones' header has a link to the home page's box instead");
        await page.goto("/recipes/mapo-tofu");
        const field = page.getByRole("banner").getByRole("textbox");
        await field.fill(BOUGIE);
        await field.press("Enter");
        await expect(say(page)).toHaveText(requests[0].says);
        await expect(box(page)).toHaveValue(BOUGIE);
    });

    test("asked twice, is answered twice", async ({ page }) => {
        await page.goto("/");
        await ask(page, BOUGIE);
        await expect(page).toHaveURL(/time=30/);
        await box(page).press("Enter");
        await expect(page).toHaveURL((url) => !url.searchParams.has("time"));
        await expect(page).toHaveURL(/time=30/);
        await expect(say(page)).toHaveText(requests[0].says);
        await page.waitForTimeout(400);
        await expect(main(page)).toHaveAttribute("aria-busy", "false");
    });

    test("loses the AI's words when a filter is dropped, and when it's reloaded", async ({ page }) => {
        await page.goto("/");
        await ask(page, BOUGIE);
        await expect(say(page)).toHaveText(requests[0].says);
        await expect(page).toHaveURL(/time=30/);
        await heard(page).nth(1).click();
        await expect(page).not.toHaveURL(/time=/);
        await expect(say(page)).toHaveText(/^something bougie\? go with the /);
        await expect(names(page)).not.toHaveCount(1);
        await page.reload();
        await expect(say(page)).toHaveText(/^something bougie\? go with the /);
    });
});

test("a request opened from an address is read, but gets the template's words", async ({ page }) => {
    await page.goto(`/?q=${encodeURIComponent(BOUGIE)}`);
    await expect(say(page)).toHaveText(requests[0].template);
    await expect(heard(page)).toHaveText(["drop bougie", "drop under 30 min"]);
    await expect(page).toHaveURL(/via=ai/);
});

test.describe("when the AI fails", () => {
    test("says so, shows plain matches, and has no detectable accessibility problems", async ({ page }) => {
        await page.goto("/");
        await ask(page, "something bougie under 50 min");
        const line = /^smart search is down right now\. plain word match: the .+\.$/;
        await expect(say(page)).toHaveText(line);
        await expect(live(page)).toContainText("smart search is down right now.");
        await expect(heard(page)).toHaveText(["drop bougie", "drop under 50 min"]);
        await expect(page).toHaveURL(/via=kw/);
        await noViolations(page);
    });
});

test.describe("while a request is read", () => {
    test("the page says so without moving, until the answer arrives", async ({ page }) => {
        const release = await holdAnswers(page);
        await page.goto("/");
        await box(page).fill(BOUGIE);
        await expect(page.locator(".typing-n")).not.toBeEmpty();
        const places = () =>
            page.evaluate(() =>
                [".ask", ".browse", ".typing-n", ".typing .find"].map((s) => {
                    const r = document.querySelector(s)?.getBoundingClientRect();
                    return r && [r.x, r.y, r.width, r.height];
                }),
            );
        const before = await places();
        await expect(main(page)).toHaveAttribute("aria-busy", "false");
        await box(page).press("Enter");
        await expect(page.locator(".reading")).toHaveText("reading that…");
        await expect(main(page)).toHaveAttribute("aria-busy", "true");
        await expect(live(page)).toHaveText("reading that…");
        expect(await places()).toEqual(before);
        await noViolations(page);

        release();
        await expect(say(page)).toHaveText(requests[0].says);
        await expect(page.locator(".reading")).toHaveCount(0);
        await expect(main(page)).toHaveAttribute("aria-busy", "false");
        await expect(live(page)).toContainText(requests[0].says);
    });

    test("Escape goes back to the idle page, and the late answer stays away", async ({ page }) => {
        const release = await holdAnswers(page);
        await page.goto("/");
        await ask(page, BOUGIE);
        await expect(page.locator(".reading")).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(page.locator(".reading")).toHaveCount(0);
        await expect(box(page)).toHaveValue("");
        await expect(page.locator(".loop")).toBeVisible();
        release();
        await page.waitForTimeout(500);
        await expect(page).toHaveURL(/\/$/);
        await expect(say(page)).toHaveCount(0);
        await expect(page.locator(".loop")).toBeVisible();
    });

    test("from another page's header, the page waits the same way", async ({ page, isMobile }) => {
        test.skip(isMobile, "phones' header has a link to the home page's box instead");
        // The home page's shell is fetched ahead, and shows at once. Holding it back too would leave nothing to wait on.
        await page.goto("/recipes/mapo-tofu", { waitUntil: "networkidle" });
        const release = await holdAnswers(page);
        const field = page.getByRole("banner").getByRole("textbox");
        await field.fill(BOUGIE);
        await field.press("Enter");
        await expect(page.locator(".reading")).toBeVisible();
        await expect(box(page)).toHaveValue(BOUGIE);
        release();
        await expect(say(page)).toHaveText(requests[0].says);
        await expect(page.locator(".reading")).toHaveCount(0);
    });
});
