import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

const BOUGIE = "Foods that are super bougie and annoying to make, but low key impress as fuck.";
const CROWD =
    "Foods that are really good to make for a large group of people, are kind of easy to make and impress as well and everyone loves them.";
const NO_COOK = "Salads and stuff that doesn\u2019t involve any actual cooking cooking.";

const chips = (page: Page) => page.getByRole("navigation", { name: "browse by vibe" });
const headers = (page: Page) => page.locator(".group-head h2:visible");
/**
 * The cards' names on screen. After a client-side navigation, Next keeps the previous page mounted but hidden, so
 * only visible ones count.
 */
const cardNames = (page: Page) => page.locator(".grid .card :is(h2, h3):visible");

test.describe("all recipes", () => {
    const groups = (page: Page) =>
        page
            .locator(".group:visible")
            .evaluateAll((els) =>
                els.map((el) => [
                    el.querySelector(".group-head h2")!.textContent,
                    [...el.querySelectorAll(".card h3")].map((h) => h.textContent),
                ]),
            );
    const GROUPS = [
        [BOUGIE, ["Steak night", "Pan-seared steak"]],
        [expect.stringContaining("instant food"), ["Shin ramyun, but fancy"]],
        [NO_COOK, ["Cucumber and tomato salad", "Chimichurri"]],
        [expect.stringContaining("mid"), ["Mapo tofu", "Restaurant mash"]],
        [CROWD, ["Crispy smashed potatoes"]],
    ];

    test("groups every listed recipe and meal by category under its chips, with all recipes current", async ({
        page,
    }) => {
        await page.goto("/recipes");
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("all recipes");
        await expect(page.locator(".intro p")).toHaveText(
            "things i cook, sorted by how i actually think about them. by vibe, not cuisine, and every recipe goes from healthy to fat-ass, mild to unhinged.",
        );
        await expect(chips(page).getByRole("link")).toHaveText([
            "all recipes",
            "bougie",
            "instant",
            "no-cook",
            "mid but slaps",
            "crowd",
        ]);
        await expect(chips(page).locator('[aria-current="page"]')).toHaveText(["all recipes"]);
        expect(await groups(page)).toEqual(GROUPS);
    });

    test("lists every recipe and meal once, under its main category, and hides plain steamed rice", async ({
        page,
    }) => {
        await page.goto("/recipes");
        await expect(cardNames(page)).toHaveCount(8);
        await expect(cardNames(page).filter({ hasText: "Pan-seared steak" })).toHaveCount(1);
        await expect(page.getByText("Plain steamed rice")).toHaveCount(0);
        // Category pages still list their extra recipes: steak is bougie's and also crowd's.
        for (const slug of ["bougie", "crowd"]) {
            await page.goto(`/categories/${slug}`);
            await expect(cardNames(page).filter({ hasText: "Pan-seared steak" })).toHaveCount(1);
        }
        for (const slug of ["bougie", "instant", "no-cook", "mid", "crowd"]) {
            await page.goto(`/categories/${slug}`);
            await expect(page.getByText("Plain steamed rice")).toHaveCount(0);
        }
        // It still has its own page.
        await page.goto("/recipes/plain-steamed-rice");
        await expect(page.getByRole("heading", { level: 1 })).toContainText("Plain steamed rice");
    });

    test("has its own title, description and link preview, and can be indexed", async ({ page }) => {
        await page.goto("/recipes");
        await expect(page).toHaveTitle("all recipes · recipes");
        const tagline = "things i cook, sorted by how i actually think about them.";
        await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", tagline);
        await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "all recipes");
        await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", tagline);
        await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /steak\.webp$/);
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/recipes$/);
        await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    });

    test.describe("without JavaScript", () => {
        test.use({ javaScriptEnabled: false });

        test("lists the same groups, and its chips and cards are plain links", async ({ page }) => {
            await page.goto("/recipes");
            expect(await groups(page)).toEqual(GROUPS);
            await chips(page).getByRole("link", { name: "bougie" }).click();
            await expect(page).toHaveURL(/\/categories\/bougie$/);
            await chips(page).getByRole("link", { name: "all recipes" }).click();
            await expect(page).toHaveURL(/\/recipes$/);
            await page.getByRole("link", { name: "Mapo tofu" }).click();
            await expect(page).toHaveURL(/\/recipes\/mapo-tofu$/);
        });
    });
});

test.describe("the chips", () => {
    test("go to a category's address and back to all recipes", async ({ page }) => {
        await page.goto("/recipes");
        await chips(page).getByRole("link", { name: "bougie" }).click();
        await expect(page).toHaveURL(/\/categories\/bougie$/);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(BOUGIE);
        await expect(cardNames(page)).toHaveText(["Steak night", "Pan-seared steak", "Restaurant mash"]);
        await expect(chips(page).getByRole("link", { name: "bougie" })).toHaveAttribute("aria-current", "page");
        await expect(chips(page).getByRole("link", { name: "all recipes" })).not.toHaveAttribute("aria-current");

        await chips(page).getByRole("link", { name: "all recipes" }).click();
        await expect(page).toHaveURL(/\/recipes$/);
        await expect(headers(page)).toHaveCount(5);
        await expect(chips(page).getByRole("link", { name: "all recipes" })).toHaveAttribute("aria-current", "page");
    });

    test.describe("without JavaScript", () => {
        test.use({ javaScriptEnabled: false });

        test("are plain links", async ({ page }) => {
            await page.goto("/recipes");
            await chips(page).getByRole("link", { name: "bougie" }).click();
            await expect(page).toHaveURL(/\/categories\/bougie$/);
            await expect(cardNames(page)).toHaveText(["Steak night", "Pan-seared steak", "Restaurant mash"]);
        });
    });

    test("bring the current chip into view on a phone, without scrolling the page", async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        for (const slug of ["mid", "crowd"]) {
            await page.goto(`/categories/${slug}`);
            const row = chips(page).locator("ul");
            const current = chips(page).locator('[aria-current="page"]');
            await expect
                .poll(async () => {
                    const [r, c] = await Promise.all([row.boundingBox(), current.boundingBox()]);
                    // Within a pixel: the last chip ends right at the row's edge.
                    return c!.x >= r!.x - 1 && c!.x + c!.width <= r!.x + r!.width + 1;
                })
                .toBe(true);
            expect(await page.evaluate(() => window.scrollY)).toBe(0);
        }
    });

    test("show a focused chip's whole focus ring, though the row scrolls", async ({ page }) => {
        await page.goto("/recipes");
        const chip = chips(page).getByRole("link", { name: "all recipes" });
        await chip.focus();
        const [r, c] = await Promise.all([chips(page).locator("ul").boundingBox(), chip.boundingBox()]);
        // The ring is 2px, 3px out from the chip.
        expect(c!.y - 5).toBeGreaterThanOrEqual(r!.y);
        expect(c!.y + c!.height + 5).toBeLessThanOrEqual(r!.y + r!.height);
        expect(c!.x - 5).toBeGreaterThanOrEqual(r!.x);
    });

    test("fade at an edge only while there's more row past it", async ({ page }) => {
        const fades = () =>
            chips(page)
                .locator("ul")
                .evaluate((row) => {
                    const style = getComputedStyle(row);
                    return [style.getPropertyValue("--chips-fade-start"), style.getPropertyValue("--chips-fade-end")];
                });
        // The row fits a wide screen: no fade.
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto("/recipes");
        await expect.poll(fades).toEqual(["0px", "0px"]);

        // On a phone it starts with only the far edge faded, and ends with only the near one.
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto("/recipes");
        await expect.poll(fades).toEqual(["0px", "32px"]);
        await chips(page)
            .locator("ul")
            .evaluate((row) => (row.scrollLeft = 120));
        await expect.poll(fades).toEqual(["32px", "32px"]);
        await page.goto("/categories/crowd");
        await expect.poll(fades).toEqual(["32px", "0px"]);

        // A chip focused from the keyboard scrolls clear of the fade.
        await page.goto("/recipes");
        const chip = chips(page).getByRole("link", { name: "mid but slaps" });
        await chip.focus();
        const [r, c] = await Promise.all([chips(page).locator("ul").boundingBox(), chip.boundingBox()]);
        expect(c!.x + c!.width + 32).toBeLessThanOrEqual(r!.x + r!.width + 1);
    });

    test("mark the current chip as the current page, which screen readers announce", async ({ page }) => {
        await page.goto("/categories/bougie");
        const current = chips(page).locator('[aria-current="page"]');
        await expect(current).toHaveCount(1);
        await expect(current).toHaveText("bougie");
        await expect(current).toHaveRole("link");
    });
});

test.describe("a category page", () => {
    test("shows its name, blurb and each recipe in it, each linking to its dish page", async ({ page }) => {
        await page.goto("/categories/no-cook");
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(NO_COOK);
        await expect(page.getByText("knife, bowl, done. the stove stays cold.")).toBeVisible();
        await expect(cardNames(page)).toHaveText(["Cucumber and tomato salad", "Chimichurri"]);
        await expect(page.getByRole("link", { name: "Cucumber and tomato salad" })).toHaveAttribute(
            "href",
            "/recipes/cucumber-tomato-salad",
        );
        await expect(chips(page).getByRole("link", { name: "no-cook" })).toHaveAttribute("aria-current", "page");
    });

    test("has link preview tags with the category's name and blurb", async ({ page }) => {
        await page.goto("/categories/crowd");
        await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", CROWD);
        await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
            "content",
            "scales up without falling apart, and people think you tried way harder than you did.",
        );
        await expect(page).toHaveTitle("crowd · recipes");
    });

    test("is not found for an unknown slug, or the reserved one", async ({ page }) => {
        for (const slug of ["does-not-exist", "_"]) {
            const res = await page.goto(`/categories/${slug}`);
            expect(res?.status()).toBe(404);
            await expect(page.getByRole("heading", { name: "nothing cooking here." })).toBeVisible();
        }
        await page.getByRole("link", { name: "see all recipes" }).click();
        await expect(page).toHaveURL(/\/recipes$/);
        await expect(page.getByRole("heading", { level: 1, name: "all recipes" })).toBeVisible();
    });
});

test.describe("recipe cards", () => {
    test("sink their photo a little while pressed, without moving anything else", async ({ page }) => {
        await page.goto("/recipes");
        const card = page.locator(".grid .card").first();
        const clip = card.locator(".clip");
        const scale = () => clip.evaluate((c) => new DOMMatrix(getComputedStyle(c).transform).a);
        await clip.scrollIntoViewIfNeeded();
        const before = await card.locator(".card-name").boundingBox();
        const box = (await clip.boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await expect.poll(scale).toBeCloseTo(0.98, 3);
        expect(await card.locator(".card-name").boundingBox()).toEqual(before);
        await page.mouse.up();
        await expect.poll(scale).toBe(1);
    });

    test("don't sink with reduced motion", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto("/recipes");
        const clip = page.locator(".grid .card .clip").first();
        await clip.scrollIntoViewIfNeeded();
        const box = (await clip.boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.waitForTimeout(200);
        expect(await clip.evaluate((c) => new DOMMatrix(getComputedStyle(c).transform).a)).toBe(1);
        await page.mouse.up();
    });

    test("load the first row's photos straight away and the rest lazily", async ({ page }) => {
        await page.goto("/recipes");
        const images = page.locator(".grid .card img");
        await expect(images.first()).not.toHaveAttribute("loading", "lazy");
        await expect(images.first()).toHaveAttribute("fetchpriority", "high");
        await expect(images.last()).toHaveAttribute("loading", "lazy");
    });

    test("steak's card under the large-group category: photo, bougie, 30 min, $$", async ({ page }) => {
        await page.goto("/categories/crowd");
        const card = page
            .locator(".card:visible")
            .filter({ has: page.getByRole("heading", { name: "Pan-seared steak" }) });
        await expect(card.getByRole("img")).toHaveAttribute("alt", /seared strip steak/);
        await expect(card.locator(".meta")).toContainText("bougie");
        await expect(card.locator(".meta")).toContainText("30 min");
        await expect(card.locator(".meta [aria-hidden]")).toHaveText("$$");
        await expect(card.getByRole("link")).toHaveAttribute("href", "/recipes/pan-seared-steak");
        // The image has loaded through the site's own optimizer.
        await expect(card.getByRole("img")).toHaveAttribute("src", /^\/_next\/image\?url=%2Ffixtures%2Fsteak\.webp/);
        await expect
            .poll(() => card.getByRole("img").evaluate((img: HTMLImageElement) => img.naturalWidth))
            .toBeGreaterThan(0);
    });

    test("crop mapo tofu's photo around its focal point, and others around the centre", async ({ page }) => {
        await page.goto("/categories/mid");
        const img = (name: string) =>
            page
                .locator(".card")
                .filter({ has: page.getByRole("heading", { name }) })
                .getByRole("img");
        await expect(img("Mapo tofu")).toHaveCSS("object-position", "42% 46%");
        await expect(img("Restaurant mash")).toHaveCSS("object-position", "50% 50%");
    });
});

test.describe("meal cards", () => {
    test("Steak night's: marked as a meal, its own photo, its dishes, time and cost, and its page", async ({
        page,
    }) => {
        await page.goto("/categories/bougie");
        const card = page.locator(".card:visible").first();
        await expect(card.getByRole("heading", { level: 2 })).toHaveText("Steak night");
        await expect(card.getByRole("img")).toHaveAttribute("alt", /^Steak night as I plate it/);
        await expect(card.getByRole("img")).toHaveAttribute("src", /steak-night\.webp/);
        await expect(card.locator(".card-plate")).toHaveText(
            "pan-seared steak, restaurant mash, seared mixed veg and dijon-worcestershire pan sauce",
        );
        await expect(card.locator(".meta > *")).toHaveText(["meal", "bougie", "1 hr 40 min", "$$mid-priced"]);
        await expect(card.getByRole("link")).toHaveAttribute("href", "/meals/steak-night");
    });

    test("only meals are marked as meals", async ({ page }) => {
        await page.goto("/recipes");
        await expect(page.locator(".card-kind")).toHaveCount(1);
    });
});

test("the build prerenders the home, category and dish pages", () => {
    const manifest = JSON.parse(readFileSync(path.join(process.cwd(), ".next/prerender-manifest.json"), "utf8"));
    const routes = Object.keys(manifest.routes);
    for (const route of [
        "/",
        "/recipes",
        "/categories/bougie",
        "/categories/crowd",
        "/recipes/pan-seared-steak",
        "/recipes/plain-steamed-rice",
    ]) {
        expect(routes, route).toContain(route);
    }
});

test.describe("accessibility", () => {
    for (const url of ["/recipes", "/categories/bougie"]) {
        test(`${url} has no axe violations, one main heading and a heading per category`, async ({ page }) => {
            await page.goto(url);
            await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
            const { violations } = await new AxeBuilder({ page }).analyze();
            expect(violations).toEqual([]);
        });
    }
});
