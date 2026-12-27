import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./test";

/*
 * Search on the home page (add-prompt-search group 10), on fixtures with no API key, so every
 * request is read by keyword.
 */

const box = (page: Page) =>
    page.getByRole("search").getByRole("textbox", { name: "ask for something, or search by name" });
const ask = async (page: Page, request: string) => {
    await box(page).fill(request);
    await box(page).press("Enter");
};
/** The filters named in the sentence under the answer line. Each link starts with a hidden "drop ". */
const heard = (page: Page) => page.locator(".heard").getByRole("link", { name: /^drop / });
const say = (page: Page) => page.locator(".say");
const pick = (page: Page) => page.locator(".pick .find-name a");
const others = (page: Page) => page.locator(".find:not(.pick) .find-name a");

test.describe("the home page's search", () => {
    test("is a labelled box on the idle page, with no answer", async ({ page }) => {
        await page.goto("/");
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("what are we eating?");
        await expect(box(page)).toBeVisible();
        await expect(box(page)).toHaveValue("");
        await expect(say(page)).toHaveCount(0);
        await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    });

    test("names a request's filters, answers with the pick at its matching version, and swaps in the filters' address", async ({
        page,
    }) => {
        await page.goto("/");
        await ask(page, "fat-ass steak under 45 min");
        await expect(page.locator(".heard")).toHaveText(
            "looking for drop fat-ass, drop under 45 min, drop “steak”. tap a dotted bit to drop it.",
        );
        await expect(say(page)).toHaveText("fat-ass steak, under 45 min? that’s the pan-seared steak.");
        await expect(pick(page)).toHaveText("Pan-seared steak, fat-ass version");
        await expect(pick(page)).toHaveAttribute("href", "/recipes/pan-seared-steak?richness=fat-ass");
        await expect(box(page)).toHaveValue("fat-ass steak under 45 min");
        // The heading folds away but stays the page's one h1.
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        await expect(page).toHaveURL(/[?&]via=kw&time=45&richness=fat-ass&kw=steak$/);
    });

    test("finds plain steamed rice, which has no category", async ({ page }) => {
        await page.goto("/");
        await ask(page, "steamed rice");
        await expect(say(page)).toContainText("“steamed rice”?");
        await expect(pick(page)).toHaveText("Plain steamed rice");
    });

    test("opens from a dish page with the request in the box", async ({ page, isMobile }) => {
        await page.goto("/recipes/mapo-tofu");
        if (isMobile) {
            // Phones' header has no room for a field: a link goes to the home page's box.
            await page.getByRole("link", { name: "search" }).click();
            await expect(page).toHaveURL(/\/#q$/);
            await ask(page, "bougie recipes that i can make in 30 mins");
        } else {
            const field = page
                .getByRole("banner")
                .getByRole("textbox", { name: "ask for something, or search by name" });
            await field.fill("bougie recipes that i can make in 30 mins");
            await field.press("Enter");
        }
        await expect(page).toHaveURL(/^[^?]+\/\?q=bougie/);
        await expect(box(page)).toHaveValue("bougie recipes that i can make in 30 mins");
        await expect(heard(page)).toHaveText(["drop bougie", "drop under 30 min"]);
        await expect(pick(page)).toHaveText("Pan-seared steak");
    });

    test("asks search engines not to index a search, and keeps crawlers off them", async ({ page, request }) => {
        await page.goto("/?q=steak");
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
        const robots = await (await request.get("/robots.txt")).text();
        expect(robots).toContain("Disallow: /?");
    });
});

test.describe("the answer", () => {
    test("with nothing that fits, offers to drop the filter that brings back the most", async ({ page }) => {
        await page.goto("/?q=super+expensive+steak+dinner+quick");
        await expect(say(page)).toHaveText("pricey steak, under 30 min? nothing fits all of that.");
        await expect(pick(page)).toHaveCount(0);
        await expect(page.locator(".finds")).toHaveCount(0);
        const drop = page.getByRole("link", { name: "drop “under 30 min” 2 fit" });
        await drop.click();
        await expect(pick(page)).toHaveText("Pan-seared steak, fat-ass version");
    });

    test("with one result, says nothing else fits and offers everything", async ({ page }) => {
        await page.goto("/?via=kw&time=45&richness=fat-ass&kw=steak");
        await expect(pick(page)).toHaveText("Pan-seared steak, fat-ass version");
        await expect(others(page)).toHaveCount(0);
        await expect(page.locator(".also-none")).toHaveText("nothing else fits that. see all recipes");
        await expect(page.locator(".also-none").getByRole("link", { name: "see all recipes" })).toHaveAttribute(
            "href",
            "/recipes",
        );
    });

    test("with two results, shows the pick and the other one as a card", async ({ page }) => {
        await page.goto("/?via=kw&cat=no-cook");
        await expect(pick(page)).toHaveText("Cucumber and tomato salad");
        await expect(others(page)).toHaveText(["Chimichurri"]);
    });

    test("with a meal as the pick, says it's a meal, and the pick is never one of the others", async ({ page }) => {
        await page.goto("/?via=kw&cat=bougie&has=butter");
        await expect(pick(page)).toHaveText("Steak night");
        await expect(pick(page)).toHaveAttribute("href", "/meals/steak-night");
        await expect(page.locator(".pick .dl")).toHaveText(/^meal, 4 dishes/);
        await expect(others(page)).toHaveText(["Restaurant mash", "Pan-seared steak, fat-ass version"]);
        await pick(page).click();
        await expect(page.getByRole("heading", { level: 1 })).toContainText("Steak night");
    });

    test("with an estimate on the pick, marks it and explains the mark", async ({ page }) => {
        await page.goto("/?via=kw&time=30&kw=steamed+rice");
        await expect(pick(page)).toHaveText("Plain steamed rice");
        await expect(page.locator(".pick .hit")).toContainText("~25 min");
        await expect(page.locator(".pick .hit .sr-only")).toHaveText("about 25 minutes, estimated");
        await expect(page.locator(".est-note")).toBeVisible();
        await expect(others(page)).not.toContainText(["Plain steamed rice"]);
    });

    test("with ten results, shows the pick and the other nine in rank order, never the pick twice", async ({
        page,
    }) => {
        await page.goto("/?via=kw&cost=1");
        await expect(say(page)).toHaveText("something cheap? that\u2019s the shin ramyun, but fancy.");
        await expect(pick(page)).toHaveText("Shin ramyun, but fancy");
        await expect(others(page)).toHaveText([
            "Cucumber and tomato salad",
            "Chimichurri",
            "Mapo tofu",
            "Restaurant mash",
            "Crispy smashed potatoes",
            "Seared mixed veg",
            "Dijon-worcestershire pan sauce",
            "Soy-butter pan sauce",
            "Gochujang glaze",
        ]);
    });

    test("shows the pick large, with its details and what was asked for marked", async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto("/?via=kw&cost=1&feeds=2");
        const [large, small] = [page.locator(".find.pick"), page.locator(".find:not(.pick)").first()];
        await expect(large).toBeVisible();
        const [a, b] = [(await large.boundingBox())!, (await small.boundingBox())!];
        expect(a.width).toBeGreaterThan(b.width * 2);
        await expect(large.locator(".dl")).toHaveText(/min.*\$.*serves \d/);
        await expect(large.locator(".hit").first()).toContainText("$");
        // The whole card is the link.
        await page.mouse.click(a.x + 20, a.y + 20);
        await expect(page).toHaveURL(/\/recipes\/[a-z-]+/);
    });

    test("names every kind of filter in the sentence, each a link that leaves the others", async ({ page }) => {
        await page.goto(
            "/?via=kw&kind=recipe&cat=bougie&cat=crowd&time=90&hands=60&cost=1-2&has=butter&without=nuts&feeds=1&travels=1&richness=fat-ass&kw=mash",
        );
        const phrases = [
            "recipes",
            "bougie",
            "crowd",
            "fat-ass",
            "under 1 hr 30 min",
            "hands-on under 1 hr",
            "$ to $$",
            "feeds 1+",
            "travels 1 hr",
            "with butter",
            "no nuts",
            "“mash”",
        ];
        await expect(heard(page)).toHaveText(phrases.map((p) => `drop ${p}`));
        for (const [i, link] of (await heard(page).all()).entries()) {
            const href = await link.getAttribute("href");
            const left = new URL(href!, "http://x").searchParams;
            expect([...left].length, phrases[i]).toBe(12);
        }
    });

    test("dropping a filter updates the answer, says the new count and keeps the focus in the sentence", async ({
        page,
    }) => {
        await page.goto("/");
        await ask(page, "bougie recipes that i can make in 30 mins with butter");
        await expect(heard(page)).toHaveText(["drop bougie", "drop under 30 min", "drop with butter"]);
        await expect(page).toHaveURL(/time=30/);
        const live = page.locator(".home > [aria-live]").last();

        // The one that took its place.
        await heard(page).nth(1).focus();
        await page.keyboard.press("Enter");
        await expect(heard(page)).toHaveText(["drop bougie", "drop with butter"]);
        await expect(heard(page).nth(1)).toBeFocused();
        await expect(page).not.toHaveURL(/time=/);
        await expect(live).toContainText("3 fit.");

        // The one before it, since it was last.
        await page.keyboard.press("Enter");
        await expect(heard(page)).toHaveText(["drop bougie"]);
        await expect(heard(page).first()).toBeFocused();

        // None left: the idle page, and the box.
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/\/$/);
        await expect(page.locator(".loop")).toBeVisible();
        await expect(box(page)).toHaveValue("");
        await expect(box(page)).toBeFocused();

        // Each one replaced the search's own history entry, so there's only the first idle page behind it.
        await page.goBack();
        await expect(page).toHaveURL(/\/$/);
        await expect(page.locator(".loop")).toBeVisible();
    });

    test("an address with no filters has no sentence", async ({ page }) => {
        await page.goto("/?q=anything&via=kw");
        await expect(say(page)).toBeVisible();
        await expect(page.locator(".heard")).toHaveCount(0);
    });

    test("shows the template's line on a shared address", async ({ page }) => {
        await page.goto("/?q=bougie+in+30&via=ai&cat=bougie&time=30");
        await expect(say(page)).toHaveText("something bougie, under 30 min? go with the pan-seared steak.");
    });

    test("has no detectable accessibility problems, with an answer and with none", async ({ page }) => {
        for (const address of ["/?q=something+cheap", "/?q=super+expensive+steak+dinner+quick"]) {
            await page.goto(address);
            await expect(say(page)).toBeVisible();
            // Checked once the line has settled in: mid-fade, its colours are lighter than they end up.
            await page.waitForFunction(() =>
                [...document.querySelectorAll(".say, .heard, .finds, .rx")].every((el) =>
                    el.getAnimations().every((a) => a.playState === "finished"),
                ),
            );
            const { violations } = await new AxeBuilder({ page }).analyze();
            expect(violations).toEqual([]);
        }
    });
});

test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    for (const address of ["/", "/?q=steak"]) {
        test(`${address} says search needs it, and links to all the recipes`, async ({ page }) => {
            await page.goto(address);
            const line = page.locator(".no-js");
            await expect(line).toHaveText("search needs javascript. see all recipes");
            await line.getByRole("link", { name: "see all recipes" }).click();
            await expect(page).toHaveURL(/\/recipes$/);
            await expect(page.getByRole("heading", { level: 1 })).toHaveText("all recipes");
        });
    }
});
