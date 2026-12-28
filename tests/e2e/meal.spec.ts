import AxeBuilder from "@axe-core/playwright";
import { type Locator, type Page } from "@playwright/test";
import { expect, test } from "./test";
import { readFileSync } from "node:fs";
import path from "node:path";

/* A meal's dish page (add-meals specs/dish-page), on Steak night. */

const MEAL = "/meals/steak-night";
const RICE_GLAZE = `${MEAL}?with=plain-steamed-rice,gochujang-glaze`;
const NUDGE = "Going with rice? Try soy-butter sauce or gochujang glaze for the sauce instead.";

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const plateLine = (page: Page) => page.locator(".plate-line");
const bar = (page: Page) => page.getByRole("region", { name: "This version" });
const word = (scope: Locator, name: string) => scope.getByRole("button", { name, exact: true });
const menu = (page: Page, name: string) => page.getByRole("menu", { name });
const item = (page: Page, menuName: string, name: string) =>
    menu(page, menuName).getByRole("menuitemradio", { name: new RegExp(`^${name}`) });
/** A slot's spot on the photo. */
const spot = (page: Page, slot: string) => page.locator(`.shot button[data-where="photo:${slot}"]`);
const insets = (page: Page) => page.locator(".shot [data-inset]");
const inset = (page: Page, recipe: string) => page.locator(`.shot [data-inset="${recipe}"]`);
const dish = (page: Page, name: string) => page.getByRole("article", { name });
const shopping = (page: Page) => page.getByRole("region", { name: "Shopping list" }).getByRole("listitem");
const plan = (page: Page) => page.getByRole("region", { name: "Game plan" }).getByRole("listitem");
const live = (page: Page) => page.locator("[aria-live=polite]");

/** Opens Steak night and waits for its scripts: the title's words become buttons. */
const openMeal = async (page: Page, url = MEAL) => {
    await page.goto(url);
    await expect(title(page).getByRole("button").first()).toBeVisible();
};

/** Opens a menu from a control and picks an item. */
const pick = async (page: Page, from: Locator, menuName: string, choice: string) => {
    await from.click();
    await item(page, menuName, choice).click();
    await expect(menu(page, menuName)).toBeHidden();
};

/** Scrolls until the title is gone and the bar shows. */
const showBar = async (page: Page) => {
    await page.locator("#shopping-h").scrollIntoViewIfNeeded();
    // Not the mouse wheel: its scroll lands later, in the middle of what a test measures.
    await page.evaluate(() => window.scrollBy({ top: 200, behavior: "instant" }));
    await expect(bar(page)).toBeVisible();
};

/** The centre and size of an inset, as fractions of the photo's width. */
const placeOf = async (page: Page, recipe: string) => {
    const [photo, box] = await Promise.all([page.locator(".shot").boundingBox(), inset(page, recipe).boundingBox()]);
    return {
        x: (box!.x + box!.width / 2 - photo!.x) / photo!.width,
        y: (box!.y + box!.height / 2 - photo!.y) / photo!.width,
        size: box!.width / photo!.width,
    };
};

test.describe("Steak night", () => {
    test("opens on the default plate: title, plate line, photo, story, details and game plan", async ({ page }) => {
        await openMeal(page);
        await expect(title(page)).toHaveText("Steak night, normal, for 2.");
        await expect(plateLine(page)).toHaveText("On the plate: steak, mash, seared veg and dijon sauce.");
        await expect(page.getByRole("img", { name: /^Steak night as I plate it/ })).toBeVisible();
        await expect(page.getByText(/^this is the meal i make when/)).toBeVisible();
        const kick = page.locator(".kick");
        await expect(kick.getByRole("link", { name: "bougie" })).toHaveAttribute("href", "/categories/bougie");
        await expect(kick).toContainText("1 hr 40 min");
        await expect(kick).toContainText("$$");
        await expect(page.locator(".details")).toHaveText("1 hr hands-on");
        await expect(plan(page)).toHaveText([
            "start the mash",
            "sear the steak",
            "veg goes in the steak pan while it rests",
            "sauce last, plate it all",
        ]);
        await expect(page.locator(".nudge, .clash")).toHaveCount(0);
    });

    test("is not found for an unknown slug, or the reserved one", async ({ page }) => {
        for (const slug of ["does-not-exist", "_"]) {
            const res = await page.goto(`/meals/${slug}`);
            expect(res?.status()).toBe(404);
            await expect(page.getByRole("heading", { name: "nothing cooking here." })).toBeVisible();
        }
    });

    test("has the meal's name, the start of its story and its photo for link previews", async ({ page }) => {
        await page.goto(MEAL);
        await expect(page).toHaveTitle("Steak night · recipes");
        await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "Steak night");
        for (const tag of ['meta[name="description"]', 'meta[property="og:description"]']) {
            await expect(page.locator(tag)).toHaveAttribute("content", /^this is the meal i make when i want someone/);
        }
        await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
            "content",
            "https://recipes.sherrao.tech/fixtures/steak-night.webp",
        );
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/meals\/steak-night$/);
    });

    test("shows its photo uncropped, preloaded, with room kept for it before it loads", async ({ page }) => {
        // Hold the photo back, so the layout without it can be measured.
        let release = () => {};
        const held = new Promise<void>((resolve) => (release = resolve));
        await page.route(/_next\/image.*steak-night/, async (route) => {
            await held;
            await route.continue();
        });
        await page.goto(MEAL, { waitUntil: "commit" });
        await expect(title(page).getByRole("button").first()).toBeVisible();
        const photo = page.locator(".shot-photo");
        const before = (await photo.boundingBox())!;
        expect(before.width / before.height).toBeCloseTo(1600 / 1067, 2);
        release();
        await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
        expect(await photo.boundingBox()).toEqual(before);
        await expect(page.locator('link[rel="preload"][as="image"]')).toHaveCount(1);
    });

    test("is prerendered by the build", () => {
        const manifest = JSON.parse(readFileSync(path.join(process.cwd(), ".next/prerender-manifest.json"), "utf8"));
        expect(Object.keys(manifest.routes)).toContain(MEAL);
    });

    test.describe("without JavaScript", () => {
        test.use({ javaScriptEnabled: false });

        test("shows the default plate as plain text, with each slot's alternatives as links", async ({ page }) => {
            await page.goto(`${RICE_GLAZE}&serves=4`);
            await expect(title(page)).toHaveText("Steak night, normal, for 2.");
            await expect(plateLine(page)).toHaveText("On the plate: steak, mash, seared veg and dijon sauce.");
            await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
            await expect(page.locator(".spot")).toHaveCount(0);
            await expect(page.locator(".spot-hint")).toBeHidden();
            await expect(page.getByRole("img", { name: /^Steak night as I plate it/ })).toBeVisible();
            await expect(page.getByRole("article")).toHaveCount(4);
            await expect(dish(page, "Seared mixed veg").locator("del")).toHaveText("olive oil");
            await expect(dish(page, "Seared mixed veg").locator("ins")).toHaveText([
                "dijon mustard",
                "worcestershire sauce",
            ]);
            await expect(shopping(page).filter({ hasText: "Yukon gold potatoes" })).toContainText("450 g");
            await expect(plan(page)).toHaveCount(4);
            for (const [name, slug] of [
                ["Plain steamed rice", "plain-steamed-rice"],
                ["Soy-butter pan sauce", "soy-butter-pan-sauce"],
                ["Gochujang glaze", "gochujang-glaze"],
            ]) {
                await expect(page.getByRole("main").getByRole("link", { name })).toHaveAttribute(
                    "href",
                    `/recipes/${slug}`,
                );
            }
        });
    });
});

test.describe("swapping", () => {
    test("mash for rice from the plate line changes the title, the line and the address, and nothing else", async ({
        page,
    }) => {
        await openMeal(page);
        await pick(page, word(plateLine(page), "mash"), "Starch", "Plain steamed rice");
        await expect(plateLine(page)).toHaveText("On the plate: steak, rice, seared veg and dijon sauce.");
        await expect(title(page)).toHaveText("Steak night with rice, normal, for 2.");
        await expect(page).toHaveURL(/\?with=plain-steamed-rice$/);
        await expect(page.getByRole("article").getByRole("heading", { level: 3 })).toHaveText([
            "Pan-seared steak",
            "Plain steamed rice",
            "Seared mixed veg",
            "Dijon-worcestershire pan sauce",
        ]);
        await expect(word(plateLine(page), "rice")).toBeFocused();
    });

    test("from the title, with levels and servings: rice and soy-butter sauce, fat-ass, for 4", async ({ page }) => {
        await openMeal(page, `${MEAL}?with=plain-steamed-rice`);
        await pick(page, word(plateLine(page), "dijon sauce"), "Sauce", "Gochujang glaze");
        await pick(page, word(title(page), "gochujang glaze"), "Sauce", "Soy-butter pan sauce");
        await expect(word(title(page), "soy-butter sauce")).toBeFocused();
        await pick(page, word(title(page), "normal"), "Richness", "Fat-ass");
        await pick(page, word(title(page), "2"), "Servings", "4");
        await expect(title(page)).toHaveText("Steak night with rice and soy-butter sauce, fat-ass, for 4.");
    });

    test("the fixed steak and veg offer no choice of dish", async ({ page }) => {
        await openMeal(page);
        await expect(plateLine(page).getByRole("button")).toHaveText(["mash", "dijon sauce"]);
        await expect(page.locator('.menu[aria-label="Main"], .menu[aria-label="Veg"]')).toHaveCount(0);
    });

    test("from the bar at the shopping list keeps the reader's place", async ({ page }) => {
        await openMeal(page, `${MEAL}?with=plain-steamed-rice`);
        await showBar(page);
        const top = async () => (await page.locator("#shopping-h").boundingBox())!.y;
        const before = await top();
        await pick(page, word(bar(page), "rice"), "Starch", "Restaurant mash");
        await expect(bar(page).locator(".say")).toHaveText("Steak night, normal, for 2.");
        await expect(plateLine(page)).toContainText("mash");
        expect(Math.abs((await top()) - before)).toBeLessThan(8);
        // "rice" left the bar: focus goes to its first control.
        await expect(word(bar(page), "normal")).toBeFocused();
    });
});

test.describe("slot menus", () => {
    const rows = (page: Page, name: string) => menu(page, name).getByRole("menuitemradio");

    test("with rice, put soy-butter and gochujang first, each going with rice, and dijon last but pickable", async ({
        page,
    }) => {
        await openMeal(page, `${MEAL}?with=plain-steamed-rice`);
        await word(plateLine(page), "dijon sauce").click();
        await expect(rows(page, "Sauce").locator(".mi-name")).toHaveText([
            "Soy-butter pan sauce",
            "Gochujang glaze",
            "Dijon-worcestershire pan sauce",
        ]);
        await expect(rows(page, "Sauce").nth(0)).toContainText("goes with rice");
        await expect(rows(page, "Sauce").nth(1)).toContainText("goes with rice");
        await expect(rows(page, "Sauce").nth(2).locator(".mi-note")).toHaveCount(0);
        await expect(rows(page, "Sauce").nth(2)).toHaveAttribute("aria-checked", "true");
        await expect(rows(page, "Sauce").nth(2)).toBeEnabled();
    });

    test("with gochujang glaze, put rice first in the starch menu and say mash doesn't really work", async ({
        page,
    }) => {
        await openMeal(page, `${MEAL}?with=gochujang-glaze`);
        await word(plateLine(page), "mash").click();
        await expect(rows(page, "Starch")).toHaveCount(2);
        await expect(rows(page, "Starch").nth(0)).toContainText("Plain steamed ricegoes with gochujang glaze");
        await expect(rows(page, "Starch").nth(1)).toContainText(
            "Restaurant mashdoesn’t really work with gochujang glaze",
        );
    });

    test("with mash, say gochujang glaze doesn't really work, and still let it be picked", async ({ page }) => {
        await openMeal(page);
        await word(plateLine(page), "dijon sauce").click();
        await expect(item(page, "Sauce", "Gochujang glaze")).toContainText("doesn’t really work with mash");
        await item(page, "Sauce", "Gochujang glaze").click();
        await expect(page.locator(".clash")).toHaveText("mash doesn’t really work with gochujang glaze");
        await expect(plateLine(page)).toHaveText("On the plate: steak, mash, seared veg and gochujang glaze.");
    });
});

test.describe("the nudge", () => {
    test("suggests sauces for rice, picks nothing itself, and takes a one-tap pick", async ({ page }) => {
        await openMeal(page);
        await pick(page, word(plateLine(page), "mash"), "Starch", "Plain steamed rice");
        const nudge = page.locator(".nudge");
        await expect(nudge).toHaveText(NUDGE);
        await expect(plateLine(page)).toContainText("dijon sauce");
        // The one accent dot is by the sauce's word and on its spot.
        await expect(plateLine(page).locator('span:has(> [data-menu="slot:sauce"]) > .tok-flag')).toBeVisible();
        await expect(page.locator(".spot-flag")).toHaveCount(1);
        await expect(spot(page, "sauce").locator(".spot-flag")).toBeVisible();
        await nudge.getByRole("button", { name: "soy-butter sauce" }).click();
        await expect(title(page)).toHaveText("Steak night with rice and soy-butter sauce, normal, for 2.");
        await expect(nudge).toHaveCount(0);
        // The nudge went with the pick: focus is on the sauce's word.
        await expect(word(plateLine(page), "soy-butter sauce")).toBeFocused();
    });

    test("works the other way round, with a soft line for the clash, and keeps the mash", async ({ page }) => {
        await openMeal(page, `${MEAL}?with=gochujang-glaze`);
        await expect(page.locator(".nudge")).toHaveText("Going with gochujang glaze? Try rice for the starch instead.");
        await expect(page.locator(".clash")).toHaveCount(1);
        await expect(plateLine(page)).toContainText("mash");
    });
});

test.describe("levels", () => {
    test("one Richness word sets the steak and the mash at once, and leaves the veg alone", async ({ page }) => {
        await openMeal(page);
        const veg = await dish(page, "Seared mixed veg").innerText();
        await word(title(page), "normal").click();
        // Two dishes have a Fat-ass note, so each is led by its name.
        await expect(item(page, "Richness", "Fat-ass").locator(".mi-line")).toHaveText([/^steak: /, /^mash: /]);
        await item(page, "Richness", "Fat-ass").click();
        const steak = dish(page, "Pan-seared steak");
        await expect(steak).toContainText("bone-in ribeye");
        await expect(steak).toContainText("baste the steak in the infused butter");
        await expect(steak.locator(".lvl-notes")).toContainText("Fat-ass:");
        await expect(dish(page, "Restaurant mash").locator(".lvl-notes")).toContainText("Fat-ass:");
        expect(await dish(page, "Seared mixed veg").innerText()).toBe(veg);
        await expect(page.locator(".kick [aria-hidden]")).toHaveText("$$$");
        await expect(page.locator(".kick")).toContainText("1 hr 55 min");
        await expect(steak.getByRole("link")).toHaveAttribute("href", "/recipes/pan-seared-steak?richness=fat-ass");
        await expect(live(page)).toHaveText("Showing Fat-ass, 2 servings.");
    });

    test("gochujang glaze brings in Heat, and its level is kept if it goes and comes back", async ({ page }) => {
        await openMeal(page);
        await pick(page, word(plateLine(page), "dijon sauce"), "Sauce", "Gochujang glaze");
        await expect(title(page)).toHaveText("Steak night with gochujang glaze, normal and mild, for 2.");
        await pick(page, word(title(page), "mild"), "Heat", "Unhinged");
        await pick(page, word(title(page), "gochujang glaze"), "Sauce", "Dijon-worcestershire");
        await expect(title(page)).toHaveText("Steak night, normal, for 2.");
        await pick(page, word(plateLine(page), "dijon sauce"), "Sauce", "Gochujang glaze");
        await expect(title(page)).toHaveText("Steak night with gochujang glaze, normal and unhinged, for 2.");
    });
});

test.describe("the dishes", () => {
    test("are stacked in slot order, each with its slot, its recipe's link, ingredients and steps", async ({
        page,
    }) => {
        await openMeal(page);
        await expect(page.locator(".dish-slot")).toHaveText(["Main", "Starch", "Veg", "Sauce"]);
        const veg = dish(page, "Seared mixed veg");
        await expect(veg.getByRole("link")).toHaveAttribute("href", "/recipes/seared-mixed-veg");
        await expect(veg.locator(".steps li")).toHaveCount(3);
    });

    test("strike out the veg's olive oil, and mark the dijon and worcestershire as added", async ({ page }) => {
        await openMeal(page);
        const lines = dish(page, "Seared mixed veg").locator(".ing li");
        const oil = lines.filter({ hasText: "olive oil" });
        await expect(oil.locator("del")).toHaveCSS("text-decoration-line", "line-through");
        await expect(oil).toContainText("olive oil, skipped in Steak night");
        await expect(shopping(page).filter({ hasText: "olive oil" })).toHaveCount(0);
        // After the recipe's own lines, and no drippings line.
        await expect(lines.nth(-2)).toHaveText(/^1\stsp dijon mustard, added for Steak night$/);
        await expect(lines.nth(-1)).toHaveText(/^1\stsp worcestershire sauce, added for Steak night$/);
        await expect(page.locator(".ing li").filter({ hasText: "drippings" })).toHaveCount(0);
        await expect(shopping(page).filter({ hasText: "dijon mustard" })).toHaveCount(1);
        await expect(shopping(page).filter({ hasText: "worcestershire sauce" })).toContainText("3 tsp");
    });

    test("show the meal's note where there is one", async ({ page }) => {
        await openMeal(page);
        await expect(page.locator(".in-meal")).toHaveText([
            "In Steak night: once the steak is resting, cook the veg in the same pan with the drippings, then deglaze with the dijon and worcestershire for a pan sauce",
        ]);
        await expect(dish(page, "Seared mixed veg").locator(".in-meal")).toHaveCount(1);
    });
});

test("the servings word offers 1 to 8 and scales each dish from its own serves", async ({ page }) => {
    await openMeal(page);
    const potatoes = dish(page, "Restaurant mash").locator(".ing li").filter({ hasText: "potatoes" });
    const oil = dish(page, "Pan-seared steak").locator(".ing li").filter({ hasText: "oil" });
    await expect(potatoes).toContainText("450 g");
    await expect(oil).toContainText("2 tbsp");
    await word(title(page), "2").click();
    await expect(menu(page, "Servings").getByRole("menuitemradio")).toHaveCount(8);
    await item(page, "Servings", "4").click();
    await expect(potatoes).toContainText("900 g");
    await expect(oil).toContainText("4 tbsp");
    await expect(dish(page, "Seared mixed veg").locator(".ing li").filter({ hasText: "dijon mustard" })).toContainText(
        "2 tsp",
    );
    await expect(live(page)).toHaveText("Showing Normal, 4 servings.");
});

test("the shopping list adds up the plate and follows it", async ({ page }) => {
    await openMeal(page);
    const butter = shopping(page).filter({ hasText: "unsalted butter" });
    await expect(butter).toHaveCount(1);
    await expect(butter).toContainText("6 tbsp");
    await expect(shopping(page).filter({ hasText: "dijon mustard" })).toContainText("1 tsp + 1 tbsp");
    await pick(page, word(plateLine(page), "mash"), "Starch", "Plain steamed rice");
    await expect(shopping(page).filter({ hasText: "potatoes" })).toHaveCount(0);
    await expect(shopping(page).filter({ hasText: "jasmine rice" })).toHaveCount(1);
});

test("the game plan and the details follow the plate", async ({ page }) => {
    await openMeal(page);
    await pick(page, word(plateLine(page), "mash"), "Starch", "Plain steamed rice");
    await expect(plan(page)).toHaveText([
        "start the rice, 25 min before the steak",
        "sear the steak",
        "veg goes in the steak pan while it rests",
        "sauce last, plate it all",
    ]);
    // Rice has no hands-on time or cost tier, so neither does the meal, and its total time is an estimate.
    await expect(page.locator(".kick")).toContainText("bougie~1 hr 20 min");
    await expect(page.locator(".kick")).not.toContainText("$");
    await expect(page.locator(".details")).not.toContainText("hands-on");
});

test.describe("the photo", () => {
    // Both sizes in every project: a mouse and a popover, or a finger and a sheet.
    test.beforeEach(async ({ page, isMobile }) => {
        await page.setViewportSize(isMobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    });

    test("the mash's spot opens the starch menu; rice shows on it, and swapping back takes it off", async ({
        page,
        isMobile,
    }) => {
        await openMeal(page);
        const hint = page.getByText("Tap a spot on the photo to swap that dish.");
        await expect(hint).toBeVisible();
        await expect(insets(page)).toHaveCount(0);
        await expect(spot(page, "starch")).toHaveAccessibleName("Mash, starch: Restaurant mash (in the photo). Change");
        await spot(page, "starch").click();
        await expect(menu(page, "Starch").locator(".mi-name")).toHaveText(["Restaurant mash", "Plain steamed rice"]);
        if (isMobile) await expect(menu(page, "Starch")).toHaveAttribute("data-sheet", "");
        else await expect(menu(page, "Starch")).not.toHaveAttribute("data-sheet");
        await item(page, "Starch", "Plain steamed rice").click();

        await expect(insets(page)).toHaveCount(1);
        await expect(inset(page, "plain-steamed-rice").locator("img")).toHaveAttribute("src", /rice\.webp/);
        await expect(spot(page, "starch")).toHaveAccessibleName(
            "Rice, starch: Plain steamed rice (not in the photo, shown on top). Change",
        );
        await expect(spot(page, "starch")).toBeFocused();
        await expect(live(page)).toHaveText(
            "Starch is now Plain steamed rice, shown on top of the photo. Showing Normal, 2 servings.",
        );
        await expect(hint).toBeHidden();
        await expect(page.locator(".thumb .inset")).toHaveCount(1);

        await pick(page, spot(page, "starch"), "Starch", "Restaurant mash");
        await expect(page.locator(".shot .inset")).toHaveCount(0);
        await expect(page.locator(".thumb .inset")).toHaveCount(0);
        await expect(hint).toBeHidden();
    });

    test("the steak's spot opens Richness, and the veg's isn't a control", async ({ page }) => {
        await openMeal(page);
        await expect(page.locator(".shot .spot")).toHaveCount(4);
        await expect(page.locator(".shot").getByRole("button")).toHaveCount(3);
        await expect(spot(page, "main")).toHaveAccessibleName("Steak, main: Pan-seared steak. Change richness");
        await pick(page, spot(page, "main"), "Richness", "Fat-ass");
        await expect(title(page)).toHaveText("Steak night, fat-ass, for 2.");
        await expect(spot(page, "main")).toBeFocused();
        // No level changes a picture.
        await expect(insets(page)).toHaveCount(0);
        await expect(page.locator(".shot-photo")).toHaveAttribute("src", /steak-night\.webp/);
    });

    test("spots sit where the owner put them", async ({ page }) => {
        await openMeal(page);
        const photo = (await page.locator(".shot-photo").boundingBox())!;
        for (const [slot, x, y] of [
            ["main", 30, 66],
            ["starch", 41, 18],
            ["sauce", 20, 22],
        ] as const) {
            const box = (await spot(page, slot).boundingBox())!;
            expect((100 * (box.x + box.width / 2 - photo.x)) / photo.width).toBeCloseTo(x, 0);
            expect((100 * (box.y + box.height / 2 - photo.y)) / photo.height).toBeCloseTo(y, 0);
        }
    });

    test("rice and gochujang glaze don't cover each other: the glaze is smaller, moved aside, with a line back", async ({
        page,
    }) => {
        await openMeal(page, RICE_GLAZE);
        await expect(insets(page)).toHaveCount(2);
        const rice = await placeOf(page, "plain-steamed-rice");
        const glaze = await placeOf(page, "gochujang-glaze");
        expect(rice.size).toBeCloseTo(0.23, 2);
        expect(glaze.size).toBeCloseTo(0.18, 2);
        expect(rice.x).toBeCloseTo(0.41, 2);
        expect(rice.y).toBeCloseTo((0.18 * 1067) / 1600, 2);
        expect(Math.hypot(rice.x - glaze.x, rice.y - glaze.y)).toBeGreaterThan((rice.size + glaze.size) / 2);
        // Their boxes don't meet either.
        expect(glaze.x + glaze.size / 2).toBeLessThan(rice.x - rice.size / 2);
        await expect(page.locator(".leader")).toHaveCount(1);
        await expect(spot(page, "sauce").locator(".leader")).toBeVisible();
        const dot = (await spot(page, "sauce").locator(".spot-dot").boundingBox())!;
        const photo = (await page.locator(".shot").boundingBox())!;
        expect((dot.x + dot.width / 2 - photo.x) / photo.width).toBeCloseTo(0.2, 2);

        // Tapping the moved inset, off its spot, opens the sauce menu.
        const box = (await inset(page, "gochujang-glaze").boundingBox())!;
        await page.mouse.click(box.x + box.width * 0.15, box.y + box.height / 2);
        await expect(menu(page, "Sauce")).toBeVisible();
    });

    test("is the same whichever dish is swapped first, and from the address", async ({ page }) => {
        const places = async () => {
            await expect(insets(page)).toHaveCount(2);
            // Once nothing's moving.
            await page
                .locator(".shot")
                .evaluate((el) =>
                    Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))),
                );
            return [await placeOf(page, "plain-steamed-rice"), await placeOf(page, "gochujang-glaze")];
        };
        await openMeal(page, RICE_GLAZE);
        const shared = await places();
        for (const order of ["starch first", "sauce first"]) {
            await openMeal(page);
            const steps = [
                () => pick(page, spot(page, "starch"), "Starch", "Plain steamed rice"),
                () => pick(page, spot(page, "sauce"), "Sauce", "Gochujang glaze"),
            ];
            for (const step of order === "starch first" ? steps : steps.toReversed()) await step();
            for (const [i, at] of (await places()).entries()) {
                expect(at.x, order).toBeCloseTo(shared[i].x, 2);
                expect(at.y, order).toBeCloseTo(shared[i].y, 2);
            }
        }
    });

    /** The properties animated on the photo in the frame after `act`, by the element animated. */
    const animated = (page: Page, menuName: string, choice: string) =>
        item(page, menuName, choice).evaluate(async (button: HTMLElement) => {
            button.click();
            await new Promise(requestAnimationFrame);
            const skip = new Set(["offset", "computedOffset", "easing", "composite"]);
            return [...document.querySelectorAll(".shot .inset, .shot .inset-pic")].flatMap((el) =>
                el.getAnimations().map((a) => ({
                    on: el.classList.contains("inset") ? el.getAttribute("data-inset") : "photo",
                    duration: (a.effect as KeyframeEffect).getTiming().duration,
                    properties: Object.keys((a.effect as KeyframeEffect).getKeyframes()[0])
                        .filter((k) => !skip.has(k))
                        .sort(),
                })),
            );
        });

    test("a swap scales and un-blurs into place, and glides an inset it moves aside", async ({ page }) => {
        await openMeal(page, `${MEAL}?with=gochujang-glaze`);
        await spot(page, "starch").click();
        expect(await animated(page, "Starch", "Plain steamed rice")).toEqual([
            { on: "photo", duration: 260, properties: ["filter", "opacity", "transform"] },
            { on: "gochujang-glaze", duration: 220, properties: ["transform"] },
        ]);
    });

    test("with reduced motion, insets only fade, in place", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await openMeal(page, `${MEAL}?with=plain-steamed-rice`);
        await spot(page, "sauce").click();
        expect(await animated(page, "Sauce", "Gochujang glaze")).toEqual([
            { on: "photo", duration: 160, properties: ["opacity"] },
        ]);
        await expect(page.locator(".leader")).toHaveCount(1);
        // And one moved aside by another swap doesn't glide.
        await openMeal(page, `${MEAL}?with=gochujang-glaze`);
        await spot(page, "starch").click();
        const fades = { on: "photo", duration: 160, properties: ["opacity"] };
        expect(await animated(page, "Starch", "Plain steamed rice")).toEqual([fades, fades]);
    });

    test("a shared address shows its insets without animating them", async ({ page }) => {
        await page.addInitScript(() => {
            const animate = Element.prototype.animate;
            const w = window as unknown as { animated: number };
            w.animated = 0;
            Element.prototype.animate = function (...args) {
                if (this.closest(".shot")) w.animated++;
                return animate.apply(this, args);
            };
        });
        await openMeal(page, RICE_GLAZE);
        await expect(insets(page)).toHaveCount(2);
        expect(await page.evaluate(() => (window as unknown as { animated: number }).animated)).toBe(0);
    });
});

test.describe("the address", () => {
    test("opens the plate, levels and servings it names", async ({ page }) => {
        await openMeal(page, `${RICE_GLAZE}&richness=fat-ass&serves=4`);
        await expect(title(page)).toHaveText("Steak night with rice and gochujang glaze, fat-ass and mild, for 4.");
        await expect(insets(page)).toHaveCount(2);
        await expect(dish(page, "Pan-seared steak")).toContainText("bone-in ribeye");
    });

    test("follows the picks, and is bare on the default plate", async ({ page }) => {
        await openMeal(page);
        await pick(page, word(plateLine(page), "dijon sauce"), "Sauce", "Gochujang glaze");
        await pick(page, word(plateLine(page), "mash"), "Starch", "Plain steamed rice");
        await pick(page, word(title(page), "normal"), "Richness", "Fat-ass");
        await pick(page, word(title(page), "2"), "Servings", "4");
        await expect(page).toHaveURL(/\?with=plain-steamed-rice,gochujang-glaze&richness=fat-ass&serves=4$/);
        await page.reload();
        await expect(title(page)).toHaveText("Steak night with rice and gochujang glaze, fat-ass and mild, for 4.");
    });

    test("ignores mapo tofu, which isn't an option, and other bad values", async ({ page }) => {
        await openMeal(page, `${MEAL}?with=mapo-tofu&richness=obscene&serves=99`);
        await expect(title(page)).toHaveText("Steak night, normal, for 2.");
        await expect(insets(page)).toHaveCount(0);
    });
});

test.describe("keyboard", () => {
    test("picking the default from the title moves focus to the slot's word in the plate line", async ({ page }) => {
        await openMeal(page, `${MEAL}?with=plain-steamed-rice`);
        await word(title(page), "rice").focus();
        await page.keyboard.press("Enter");
        await expect(item(page, "Starch", "Plain steamed rice")).toBeFocused();
        await page.keyboard.press("r");
        await expect(item(page, "Starch", "Restaurant mash")).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(title(page)).toHaveText("Steak night, normal, for 2.");
        await expect(word(plateLine(page), "mash")).toBeFocused();
    });

    test("a title word keeps focus when another dish joins the sentence before it", async ({ page }) => {
        await openMeal(page, `${MEAL}?with=gochujang-glaze`);
        const glaze = await word(title(page), "gochujang glaze").elementHandle();
        await pick(page, word(plateLine(page), "mash"), "Starch", "Plain steamed rice");
        expect(await glaze!.evaluate((el) => el.isConnected && el.textContent)).toBe("gochujang glaze");
    });

    test("tabs through the title, the plate line and the spots, and swaps from a spot", async ({ page }) => {
        await openMeal(page);
        await page.locator(".kick a").focus();
        const stops: (string | null)[] = [];
        for (let i = 0; i < 7; i++) {
            await page.keyboard.press("Tab");
            stops.push(await page.evaluate(() => document.activeElement!.getAttribute("data-where")));
        }
        expect(stops).toEqual(["title", "title", "line", "line", "photo:main", "photo:starch", "photo:sauce"]);

        await spot(page, "starch").focus();
        // Its label shows while it has focus.
        await expect(spot(page, "starch").locator(".spot-tag")).toHaveCSS("opacity", "1");
        await page.keyboard.press("ArrowDown");
        await expect(item(page, "Starch", "Restaurant mash")).toBeFocused();
        await page.keyboard.press("End");
        await page.keyboard.press("Enter");
        await expect(title(page)).toHaveText("Steak night with rice, normal, for 2.");
        await expect(spot(page, "starch")).toBeFocused();
        await page.keyboard.press("Enter");
        await page.keyboard.press("Escape");
        await expect(menu(page, "Starch")).toBeHidden();
        await expect(spot(page, "starch")).toBeFocused();
    });
});

test.describe("accessibility", () => {
    const check = async (page: Page) => {
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations).toEqual([]);
    };

    test("the default plate has no axe violations", async ({ page }) => {
        await openMeal(page);
        await check(page);
    });

    test("a rice plate at Fat-ass with the starch menu open has none", async ({ page }) => {
        await openMeal(page, `${MEAL}?with=plain-steamed-rice&richness=fat-ass`);
        await spot(page, "starch").click();
        await expect(item(page, "Starch", "Plain steamed rice")).toBeFocused();
        await menu(page, "Starch").evaluate((m) => Promise.all(m.getAnimations().map((a) => a.finished)));
        await check(page);
    });

    test("a rice plate at Fat-ass with the bar showing and its menu open has none", async ({ page }) => {
        await openMeal(page, `${RICE_GLAZE}&richness=fat-ass`);
        await showBar(page);
        await check(page);
        await word(bar(page), "rice").click();
        await expect(item(page, "Starch", "Plain steamed rice")).toBeFocused();
        await menu(page, "Starch").evaluate((m) => Promise.all(m.getAnimations().map((a) => a.finished)));
        await check(page);
    });
});
