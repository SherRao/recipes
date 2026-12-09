import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/*
 * Search on the home page (add-prompt-search, groups 10.1, 10.3 and 10.4), on fixtures with no API key, so every
 * request is read by keyword.
 */

const box = (page: Page) =>
    page.getByRole("search").getByRole("textbox", { name: "ask for something, or search by name" });
const ask = async (page: Page, request: string) => {
    await box(page).fill(request);
    await box(page).press("Enter");
};
const chips = (page: Page) => page.getByRole("list", { name: "read as" }).getByRole("listitem");
const say = (page: Page) => page.locator(".say");
const pick = (page: Page) => page.locator(".pick h3 a");
const others = (page: Page) => page.locator(".also .card-name a");

test.describe("the home page's search", () => {
    test("is a labelled box above the idle gallery, with example asks and no answer", async ({ page }) => {
        await page.goto("/");
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(
            "things i cook, sorted by how i actually think about them.",
        );
        await expect(box(page)).toBeVisible();
        await expect(box(page)).toHaveValue("");
        await expect(page.getByRole("list", { name: "example asks" }).getByRole("link")).toHaveCount(5);
        await expect(say(page)).toHaveCount(0);
        await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    });

    test("reads a request into chips, answers with the pick at its matching version, and swaps in the filters' address", async ({
        page,
    }) => {
        await page.goto("/");
        await ask(page, "fat-ass steak under 45 min");
        await expect(chips(page)).toHaveText(["Richness: Fat-ass", "under 45 min", "steak"]);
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
        await expect(chips(page)).toHaveText(["bougie", "under 30 min"]);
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
        await expect(page.locator(".also")).toHaveCount(0);
        const drop = page.getByRole("link", { name: "drop “under 30 min” 1 fits" });
        await drop.click();
        await expect(pick(page)).toHaveText("Pan-seared steak, fat-ass version");
    });

    test("with one result, says nothing else fits and offers everything", async ({ page }) => {
        await page.goto("/?via=kw&time=45&richness=fat-ass&kw=steak");
        await expect(pick(page)).toHaveText("Pan-seared steak, fat-ass version");
        await expect(page.locator(".also")).toHaveText("nothing else fits that. see all");
        await expect(page.locator(".also").getByRole("link", { name: "see all" })).toHaveAttribute("href", "/");
    });

    test("with two results, shows the pick and the other one as a card", async ({ page }) => {
        await page.goto("/?via=kw&cat=no-cook");
        await expect(pick(page)).toHaveText("Cucumber and tomato salad");
        await expect(page.locator(".also h2")).toHaveText("this one fits too");
        await expect(others(page)).toHaveText(["Chimichurri"]);
    });

    test("with ten results, shows the pick and the other nine in rank order, never the pick twice", async ({
        page,
    }) => {
        await page.goto("/?via=kw&cost=1");
        await expect(say(page)).toHaveText("something cheap? that\u2019s the shin ramyun, but fancy.");
        await expect(pick(page)).toHaveText("Shin ramyun, but fancy");
        await expect(page.locator(".also h2")).toHaveText("9 more that fit");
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
                [...document.querySelectorAll(".say, .pick, .rx")].every((el) =>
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

    // TODO(add-prompt-search 10.4): the answer streams into the home page's Suspense boundary, which only shows with
    // JavaScript; without it the reader sees the idle gallery. Needs a decision on how a search renders without
    // scripts (see the handback report).
    test.fixme("search shows the line, the pick and the results, and a chip's link removes it", async ({ page }) => {
        await page.goto("/");
        await ask(page, "bougie recipes that i can make in 30 mins");
        await expect(page).toHaveURL(/\/\?q=bougie\+recipes/);
        await expect(say(page)).toHaveText("something bougie, under 30 min? that’s the pan-seared steak.");
        await expect(pick(page)).toHaveText("Pan-seared steak");
        await expect(page.locator(".also")).toHaveText("nothing else fits that. see all");
        await page.getByRole("link", { name: "Remove filter: under 30 min" }).click();
        await expect(page).not.toHaveURL(/time=/);
        await expect(chips(page)).toHaveText(["bougie"]);
        await expect(pick(page)).toHaveText("Pan-seared steak");
        await expect(others(page)).toHaveText(["Restaurant mash"]);
    });
});
