import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";

/*
 * A meal's dish page (add-meals specs/dish-page): Steak night. Slots: main (steak, fixed), starch (mash*, rice), veg
 * (seared veg*, fixed), sauce (dijon sauce*, soy-butter sauce, gochujang glaze).
 */

const MEAL = "/meals/steak-night";
const RICE = "plain-steamed-rice";
const GOCHU = "gochujang-glaze";
const VEG_NOTE =
    "In Steak night: once the steak is resting, cook the veg in the same pan with the drippings, then deglaze with the dijon and worcestershire for a pan sauce";

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const plateLine = (page: Page) => page.locator(".plate-line");
const nudge = (page: Page) => page.locator(".nudge");
const bar = (page: Page) => page.getByRole("region", { name: "Your plate" });
const word = (scope: Locator, name: string) => scope.getByRole("button", { name, exact: true });
const menu = (page: Page, name: string) => page.getByRole("menu", { name });
const items = (page: Page, menuName: string) => menu(page, menuName).getByRole("menuitemradio");
const item = (page: Page, menuName: string, name: string) =>
    menu(page, menuName).getByRole("menuitemradio", { name: new RegExp(`^${name}`) });
const spot = (page: Page, slot: string) => page.locator(`.plate .spot[data-slot="${slot}"]`);
const inset = (page: Page, slot: string) => spot(page, slot).locator(".inset");
const dish = (page: Page, name: string) => page.locator("article.dish", { has: page.getByRole("heading", { name }) });
const shopping = (page: Page) => page.locator(".shop li");
const live = (page: Page) => page.locator("[aria-live=polite]");

/** Waits for the page's scripts: the title's words become buttons. */
const ready = async (page: Page) => {
    await expect(title(page).getByRole("button").first()).toBeVisible();
};

/** Opens a word's menu and picks an item. */
const pick = async (page: Page, scope: Locator, from: string, menuName: string, choice: string) => {
    await word(scope, from).click();
    await item(page, menuName, choice).click();
    await expect(menu(page, menuName)).toBeHidden();
};

/** Waits until nothing on the page is animating, so boxes are where they end up. */
const settled = (page: Page) =>
    page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));

/** An inset's box relative to the photo, in percent of the photo's width, so it compares across screen widths. */
const insetBox = async (page: Page, slot: string) => {
    const photo = (await page.locator(".plate").boundingBox())!;
    const box = (await inset(page, slot).boundingBox())!;
    const pct = (n: number) => Math.round((n / photo.width) * 1000) / 10;
    return { x: pct(box.x - photo.x), y: pct(box.y - photo.y), w: pct(box.width) };
};

const intersects = (
    a: { x: number; y: number; width: number; height: number },
    b: { x: number; y: number; width: number; height: number },
) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test.describe("a meal's dish page without JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    test("shows the default plate, its photo without spots, the adjusted dishes and links to the alternatives", async ({
        page,
    }) => {
        await page.goto(MEAL);
        await expect(title(page)).toHaveText("Steak night, normal, for 2.");
        await expect(plateLine(page)).toHaveText("On the plate: steak, mash, seared veg and dijon sauce.");
        await expect(page.getByRole("img", { name: /steak/i }).first()).toBeVisible();
        await expect(page.locator(".spot")).toHaveCount(0);
        await expect(page.locator("article.dish h3")).toHaveText([
            "Pan-seared steak",
            "Restaurant mash",
            "Seared mixed veg",
            "Dijon-worcestershire pan sauce",
        ]);
        const veg = dish(page, "Seared mixed veg");
        await expect(veg.locator("li[data-s=skip] del").last()).toHaveText("olive oil");
        await expect(veg.locator("li[data-s=add]")).toHaveCount(2);
        await expect(shopping(page).first()).toBeVisible();
        await expect(page.locator(".steps.plan li")).toHaveCount(4);
        for (const [name, href] of [
            ["Plain steamed rice", `/recipes/${RICE}`],
            ["Soy-butter pan sauce", "/recipes/soy-butter-pan-sauce"],
            ["Gochujang glaze", `/recipes/${GOCHU}`],
        ]) {
            await expect(page.locator(".alts").getByRole("link", { name })).toHaveAttribute("href", href);
        }
    });
});

test.describe("a meal's dish page", () => {
    test("opens on the default plate with its photo, story, details, category and game plan", async ({ page }) => {
        await page.goto(MEAL);
        await ready(page);
        await expect(title(page)).toHaveText("Steak night, normal, for 2.");
        await expect(plateLine(page)).toHaveText("On the plate: steak, mash, seared veg and dijon sauce.");
        await expect(page.locator(".kick").getByRole("link", { name: "bougie" })).toHaveAttribute(
            "href",
            "/categories/bougie",
        );
        await expect(page.locator(".kick")).toContainText("$$");
        await expect(page.locator(".story p").first()).toBeVisible();
        await expect(page.locator(".steps.plan li")).toHaveCount(4);
        await expect(page.locator(".steps.plan li").first()).toHaveText(/^start the mash/);
        await expect(page.locator(".steps.plan")).not.toContainText("start the rice");
        await expect(nudge(page)).toHaveCount(0);
        await expect(page.locator(".clash")).toHaveCount(0);
    });

    test("answers an unknown meal and the reserved slug with not found", async ({ page }) => {
        for (const slug of ["does-not-exist", "_"]) {
            const res = await page.goto(`/meals/${slug}`);
            expect(res?.status()).toBe(404);
            await expect(page.getByRole("heading", { name: "nothing cooking here." })).toBeVisible();
        }
    });

    test("keeps the photo's place before it loads, so nothing shifts", async ({ page }) => {
        // Photos never arrive: the box is laid out from the size the server read.
        await page.route(/\/_next\/image|steak-night\.webp/, (route) => route.abort());
        await page.goto(MEAL);
        const box = (await page.locator(".plate").boundingBox())!;
        expect(box.height).toBeGreaterThan(0);
        expect(Math.abs(box.width / box.height - 1600 / 1067)).toBeLessThan(0.01);
    });

    test("has the meal's name, story and photo for link previews", async ({ page }) => {
        await page.goto(MEAL);
        await expect(page).toHaveTitle("Steak night · recipes");
        const meta = (selector: string) => page.locator(selector).getAttribute("content");
        expect(await meta('meta[name="description"]')).toMatch(/^This is the meal I make/i);
        expect(await meta('meta[property="og:title"]')).toBe("Steak night");
        expect(await meta('meta[property="og:description"]')).toMatch(/^This is the meal I make/i);
        expect(await meta('meta[property="og:image"]')).toMatch(/\/fixtures\/steak-night\.webp$/);
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/meals\/steak-night$/);
    });

    test("swaps the mash from the plate line, and the title names the rice", async ({ page }) => {
        await page.goto(MEAL);
        await ready(page);
        await expect(word(plateLine(page), "steak")).toHaveCount(0);
        await expect(word(plateLine(page), "seared veg")).toHaveCount(0);
        await pick(page, plateLine(page), "mash", "Starch", "Plain steamed rice");
        await expect(plateLine(page)).toHaveText("On the plate: steak, rice, seared veg and dijon sauce.");
        await expect(title(page)).toHaveText("Steak night with rice, normal, for 2.");
        await expect(page.locator("article.dish h3")).toHaveText([
            "Pan-seared steak",
            "Plain steamed rice",
            "Seared mixed veg",
            "Dijon-worcestershire pan sauce",
        ]);
        await expect(page).toHaveURL(`${MEAL}?with=${RICE}`);
        // The title's word opens the same menu, and swapping back drops it from the title.
        await pick(page, title(page), "rice", "Starch", "Restaurant mash");
        await expect(title(page)).toHaveText("Steak night, normal, for 2.");
        await expect(word(plateLine(page), "mash")).toBeFocused();
        await expect(page).toHaveURL(MEAL);
    });

    test("lists the sauces that go with rice first, and keeps the dijon sauce pickable", async ({ page }) => {
        await page.goto(`${MEAL}?with=${RICE}`);
        await ready(page);
        await word(plateLine(page), "dijon sauce").click();
        await expect(items(page, "Sauce")).toHaveText([
            /Soy-butter pan saucegoes with rice$/,
            /Gochujang glazegoes with rice$/,
            /Dijon-worcestershire pan sauce$/,
        ]);
        await expect(item(page, "Sauce", "Dijon")).toHaveAttribute("aria-checked", "true");
    });

    test("ranks rice first for gochujang glaze, and labels the mash as not really working with it", async ({
        page,
    }) => {
        await page.goto(`${MEAL}?with=${GOCHU}`);
        await ready(page);
        await word(plateLine(page), "mash").click();
        await expect(items(page, "Starch")).toHaveText([
            /Plain steamed ricegoes with gochujang glaze$/,
            /Restaurant mashdoesn’t really work with gochujang glaze$/,
        ]);
    });

    test("labels gochujang glaze as not really working with the mash, from the sauce menu", async ({ page }) => {
        await page.goto(MEAL);
        await ready(page);
        await word(plateLine(page), "dijon sauce").click();
        await expect(item(page, "Sauce", "Gochujang glaze")).toHaveText(
            /Gochujang glazedoesn’t really work with mash$/,
        );
        await item(page, "Sauce", "Gochujang glaze").click();
        await expect(page.locator(".clash")).toHaveText("mash doesn’t really work with gochujang glaze");
        await expect(plateLine(page)).toHaveText("On the plate: steak, mash, seared veg and gochujang glaze.");
    });

    test("nudges rice toward its sauces in one sentence, with one-tap picks", async ({ page }) => {
        await page.goto(MEAL);
        await ready(page);
        await pick(page, plateLine(page), "mash", "Starch", "Plain steamed rice");
        await expect(nudge(page)).toHaveText(
            "Going with rice? Try soy-butter sauce or gochujang glaze for the sauce instead.",
        );
        // The dijon sauce stays picked, and carries the dot.
        await expect(plateLine(page)).toContainText("dijon sauce");
        await expect(word(plateLine(page), "dijon sauce").locator(".dot")).toHaveCount(1);
        await expect(spot(page, "sauce").locator(".pflag")).toHaveCount(1);
        await nudge(page).getByRole("button", { name: "soy-butter sauce" }).click();
        await expect(title(page)).toHaveText("Steak night with rice and soy-butter sauce, normal, for 2.");
        await expect(nudge(page)).toHaveCount(0);
        await expect(word(plateLine(page), "soy-butter sauce")).toBeFocused();
    });

    test("nudges gochujang glaze toward rice, the other way round", async ({ page }) => {
        await page.goto(`${MEAL}?with=${GOCHU}`);
        await ready(page);
        await expect(nudge(page)).toHaveText("Going with gochujang glaze? Try rice for the starch instead.");
        await expect(plateLine(page)).toContainText("mash");
    });

    test("brings in Heat with gochujang glaze, and keeps its level when it comes back", async ({ page }) => {
        await page.goto(MEAL);
        await ready(page);
        await pick(page, plateLine(page), "dijon sauce", "Sauce", "Gochujang glaze");
        await expect(title(page)).toHaveText("Steak night with gochujang glaze, normal and mild, for 2.");
        await pick(page, title(page), "mild", "Heat", "Spicy");
        await pick(page, plateLine(page), "gochujang glaze", "Sauce", "Dijon");
        await expect(title(page)).toHaveText("Steak night, normal, for 2.");
        await pick(page, plateLine(page), "dijon sauce", "Sauce", "Gochujang glaze");
        await expect(title(page)).toHaveText("Steak night with gochujang glaze, normal and spicy, for 2.");
    });

    test("sets every dish that uses Richness at once", async ({ page }) => {
        await page.goto(MEAL);
        await ready(page);
        const veg = await dish(page, "Seared mixed veg").locator(".ing").innerText();
        await pick(page, title(page), "normal", "Richness", "Fat-ass");
        await expect(title(page)).toHaveText("Steak night, fat-ass, for 2.");
        const steak = dish(page, "Pan-seared steak");
        await expect(steak.locator(".ing")).toContainText("bone-in ribeye");
        await expect(steak.locator(".ing")).toContainText("unsalted butter");
        await expect(steak.locator(".lvl-notes")).toContainText("Fat-ass:");
        await expect(dish(page, "Restaurant mash").locator(".ing")).toContainText("heavy cream");
        await expect(dish(page, "Restaurant mash").locator(".lvl-notes")).toContainText("Fat-ass:");
        expect(await dish(page, "Seared mixed veg").locator(".ing").innerText()).toBe(veg);
        // One butter entry for the plate: 6 for the steak, 8 for the mash, 2 for the sauce.
        await expect(shopping(page).filter({ hasText: "unsalted butter" })).toHaveText(["unsalted butter16 tbsp"]);
        await expect(page.locator(".kick")).toContainText("$$$");
        await expect(live(page)).toHaveText("Showing Fat-ass, 2 servings.");
    });

    test("strikes the veg's olive oil, marks the added dijon and worcestershire, and shows the meal's note", async ({
        page,
    }) => {
        await page.goto(MEAL);
        await ready(page);
        const veg = dish(page, "Seared mixed veg");
        const skipped = veg.locator("li[data-s=skip]");
        await expect(skipped).toHaveCount(1);
        await expect(skipped.locator("del")).toHaveText(["2 tbsp", "olive oil"]);
        await expect(skipped).toContainText("skipped in Steak night");
        const added = veg.locator("li[data-s=add]");
        await expect(added.locator(".q")).toHaveText(["1 tsp", "1 tsp"]);
        await expect(added.locator("ins")).toHaveText(["dijon mustard", "worcestershire sauce"]);
        await expect(added.first()).toContainText("added for Steak night");
        await expect(veg.locator(".ing")).not.toContainText("drippings");
        await expect(veg.locator(".in-meal")).toHaveText(VEG_NOTE);
        await expect(dish(page, "Pan-seared steak").locator(".in-meal")).toHaveCount(0);
        // The veg's own steps, as written, and a link to its dish page.
        await expect(veg.getByRole("link", { name: "Seared mixed veg" })).toHaveAttribute(
            "href",
            "/recipes/seared-mixed-veg",
        );
        await expect(veg.locator(".dish-slot")).toHaveText("Veg");
        // Skipped olive oil isn't bought for the veg; the added lines are.
        await expect(shopping(page).filter({ hasText: /^dijon mustard/ })).toHaveText(["dijon mustard1 tsp + 1 tbsp"]);
        await expect(shopping(page).filter({ hasText: /^olive oil/ })).toHaveCount(0);
    });

    test("scales every dish by its own servings", async ({ page }) => {
        await page.goto(MEAL);
        await ready(page);
        const potatoes = dish(page, "Restaurant mash").locator("li", { hasText: "Yukon gold potatoes" });
        await expect(potatoes.locator(".q")).toHaveText("450 g");
        await pick(page, title(page), "2", "Servings", "4");
        await expect(title(page)).toHaveText("Steak night, normal, for 4.");
        await expect(potatoes.locator(".q")).toHaveText("900 g");
        await expect(
            dish(page, "Pan-seared steak")
                .locator("li", { has: page.locator(".t", { hasText: /^oil/ }) })
                .locator(".q"),
        ).toHaveText("4 tbsp");
        await expect(dish(page, "Seared mixed veg").locator("li[data-s=add] .q").first()).toHaveText("2 tsp");
        await expect(page).toHaveURL(`${MEAL}?serves=4`);
    });

    test("follows the plate: the shopping list, the game plan and the time", async ({ page }) => {
        await page.goto(MEAL);
        await ready(page);
        await expect(shopping(page).filter({ hasText: "Yukon gold potatoes" })).toHaveCount(1);
        await expect(page.locator(".kick")).toContainText("1 hr");
        await pick(page, plateLine(page), "mash", "Starch", "Plain steamed rice");
        await expect(shopping(page).filter({ hasText: "Yukon gold potatoes" })).toHaveCount(0);
        await expect(shopping(page).filter({ hasText: "jasmine rice" })).toHaveCount(1);
        const plan = page.locator(".steps.plan li");
        await expect(plan).toHaveCount(4);
        await expect(plan.first()).toHaveText("start the rice, 25 min before the steak");
        await expect(plan.nth(1)).toHaveText(/^sear the steak/);
        // Rice has no time, so the plate's time is blank.
        await expect(page.locator(".kick")).not.toContainText("hr");
    });

    test("swaps from the bar without moving the page", async ({ page }) => {
        await page.goto(`${MEAL}?with=${RICE}`);
        await ready(page);
        await page.locator("#shop-h").scrollIntoViewIfNeeded();
        await expect(bar(page)).toHaveAttribute("data-shown");
        // The mash's lines are longer than the rice's, above the list: the list stays where the reader is looking.
        const top = async () => Math.round((await page.locator("#shop-h").boundingBox())!.y);
        const before = await top();
        await pick(page, bar(page), "rice", "Starch", "Restaurant mash");
        await expect(bar(page).locator(".say")).toHaveText("Steak night, normal, for 2.");
        await expect(dish(page, "Restaurant mash")).toHaveCount(1);
        expect(await top()).toBe(before);
    });

    test("reads a shared plate from the address, and ignores a recipe that isn't an option", async ({ page }) => {
        await page.goto(`${MEAL}?with=${RICE},${GOCHU}&richness=fat-ass&serves=4`);
        await ready(page);
        await expect(title(page)).toHaveText("Steak night with rice and gochujang glaze, fat-ass and mild, for 4.");
        await expect(inset(page, "starch")).toHaveCount(1);
        await expect(inset(page, "sauce")).toHaveCount(1);
        await page.goto(`${MEAL}?with=mapo-tofu`);
        await ready(page);
        await expect(title(page)).toHaveText("Steak night, normal, for 2.");
        await expect(page.locator(".plate .inset")).toHaveCount(0);
    });

    test("writes picks, levels and servings to the address", async ({ page }) => {
        await page.goto(MEAL);
        await ready(page);
        await pick(page, plateLine(page), "dijon sauce", "Sauce", "Gochujang glaze");
        await pick(page, plateLine(page), "mash", "Starch", "Plain steamed rice");
        await pick(page, title(page), "normal", "Richness", "Fat-ass");
        await pick(page, title(page), "2", "Servings", "4");
        await expect(page).toHaveURL(`${MEAL}?with=${RICE},${GOCHU}&richness=fat-ass&serves=4`);
    });
});

test.describe("the photo is the plate", () => {
    /** The second size the tests are written for: a 390-pixel-wide phone, in the mobile project. */
    test.beforeEach(async ({ page }, info: TestInfo) => {
        if (info.project.name === "mobile") await page.setViewportSize({ width: 390, height: 844 });
    });

    test("tapping the mash spot opens the starch menu, as a sheet on a phone", async ({ page }, info) => {
        await page.goto(MEAL);
        await ready(page);
        await expect(page.locator(".fig-note")).toContainText("a spot on the photo to swap that dish.");
        await spot(page, "starch").click();
        await expect(items(page, "Starch")).toHaveText([/Restaurant mash$/, /Plain steamed rice$/]);
        if (info.project.name === "mobile") await expect(menu(page, "Starch")).toHaveAttribute("data-sheet", "");
        else await expect(menu(page, "Starch")).not.toHaveAttribute("data-sheet", "");
    });

    test("tapping the steak opens Richness; the veg is a marker, not a control", async ({ page }) => {
        await page.goto(MEAL);
        await ready(page);
        await expect(spot(page, "main")).toHaveAccessibleName(
            "Steak, main: Pan-seared steak (in the photo). Change richness",
        );
        await spot(page, "main").click();
        await expect(menu(page, "Richness")).toBeVisible();
        await expect(page.locator('.plate button.spot[data-slot="veg"]')).toHaveCount(0);
        await expect(spot(page, "veg")).toHaveCount(1);
    });

    test("swapping to rice shows its inset, swapping back removes it, and the hint goes", async ({ page }) => {
        await page.goto(MEAL);
        await ready(page);
        await expect(spot(page, "starch")).toHaveAccessibleName("Mash, starch: Restaurant mash (in the photo). Change");
        await spot(page, "starch").click();
        await item(page, "Starch", "Plain steamed rice").click();
        await expect(inset(page, "starch")).toBeVisible();
        await expect(page.locator(".plate .inset")).toHaveCount(1);
        await expect(spot(page, "starch")).toHaveAccessibleName(
            "Rice, starch: Plain steamed rice (not in the photo, shown on top). Change",
        );
        await expect(spot(page, "starch")).toBeFocused();
        await expect(page.locator(".fig-note")).toHaveCount(0);
        await spot(page, "starch").click();
        await item(page, "Starch", "Restaurant mash").click();
        await expect(page.locator(".plate .inset")).toHaveCount(0);
    });

    test("Fat-ass changes no picture", async ({ page }) => {
        await page.goto(`${MEAL}?with=${RICE}`);
        await ready(page);
        await settled(page);
        const before = {
            src: await page.locator(".plate > img").getAttribute("src"),
            rice: await insetBox(page, "starch"),
        };
        await pick(page, title(page), "normal", "Richness", "Fat-ass");
        await settled(page);
        expect({
            src: await page.locator(".plate > img").getAttribute("src"),
            rice: await insetBox(page, "starch"),
        }).toEqual(before);
    });

    test("rice and gochujang glaze: two insets apart, a leader to the sauce's spot, and the moved inset opens the sauce menu", async ({
        page,
    }) => {
        await page.goto(MEAL);
        await ready(page);
        await pick(page, plateLine(page), "mash", "Starch", "Plain steamed rice");
        await pick(page, plateLine(page), "dijon sauce", "Sauce", "Gochujang glaze");
        await settled(page);
        const rice = (await inset(page, "starch").boundingBox())!;
        const glaze = (await inset(page, "sauce").boundingBox())!;
        expect(intersects(rice, glaze)).toBe(false);
        await expect(spot(page, "sauce")).toHaveAttribute("data-leader"); // moved aside: its spot stays marked
        await expect(spot(page, "sauce").locator(".ring")).toBeVisible();
        await expect(spot(page, "starch")).not.toHaveAttribute("data-leader");
        await inset(page, "sauce").click();
        await expect(items(page, "Sauce").first()).toHaveText(/Soy-butter pan saucegoes with rice$/);
    });

    test("the same plate looks the same whichever order it was made in, or from its address", async ({ page }) => {
        await page.goto(MEAL);
        await ready(page);
        await pick(page, plateLine(page), "dijon sauce", "Sauce", "Gochujang glaze");
        await pick(page, plateLine(page), "mash", "Starch", "Plain steamed rice");
        await settled(page);
        const swapped = { rice: await insetBox(page, "starch"), glaze: await insetBox(page, "sauce") };
        await page.goto(`${MEAL}?with=${RICE},${GOCHU}`);
        await ready(page);
        await settled(page);
        expect({ rice: await insetBox(page, "starch"), glaze: await insetBox(page, "sauce") }).toEqual(swapped);
    });

    test("under reduced motion, a moved inset appears in place without gliding", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto(`${MEAL}?with=${GOCHU}`);
        await ready(page);
        await settled(page);
        // Rice comes first in slot order, so adding it moves the glaze aside.
        await pick(page, plateLine(page), "mash", "Starch", "Plain steamed rice");
        const glaze = inset(page, "sauce");
        const right = await glaze.boundingBox();
        // Nothing on the photo moves: the insets only fade.
        const transforms = await page.evaluate(() =>
            document
                .getAnimations()
                .filter((a) => ((a.effect as KeyframeEffect | null)?.target as Element | null)?.closest(".plate"))
                .flatMap((a) => ((a.effect as KeyframeEffect | null)?.getKeyframes() ?? []).map((k) => k.transform))
                .filter(Boolean),
        );
        expect(transforms).toEqual([]);
        await settled(page);
        expect(await glaze.boundingBox()).toEqual(right);
        await expect(spot(page, "sauce")).toHaveAttribute("data-leader"); // moved aside: its spot stays marked
        await expect(spot(page, "sauce").locator(".ring")).toBeVisible();
    });
});

test.describe("by keyboard and screen reader", () => {
    test("moves to the mash's spot, picks rice, and hears it's shown on top", async ({ page }) => {
        await page.goto(MEAL);
        await ready(page);
        await word(plateLine(page), "dijon sauce").focus();
        await page.keyboard.press("Tab");
        await expect(spot(page, "main")).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(spot(page, "starch")).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(item(page, "Starch", "Restaurant mash")).toBeFocused();
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("Enter");
        await expect(spot(page, "starch")).toBeFocused();
        await expect(title(page)).toHaveText("Steak night with rice, normal, for 2.");
        await expect(live(page)).toHaveText(
            "Starch: Plain steamed rice, shown on top of the photo. Going with rice? Try soy-butter sauce or gochujang glaze for the sauce instead.",
        );
    });

    test("opens the title's level word and the plate line's dish word with the keyboard", async ({ page }) => {
        await page.goto(MEAL);
        await ready(page);
        await word(title(page), "normal").focus();
        await page.keyboard.press("ArrowDown");
        await expect(item(page, "Richness", "Normal")).toBeFocused();
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("Enter");
        await expect(word(title(page), "fat-ass")).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(word(title(page), "2")).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(word(plateLine(page), "mash")).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(item(page, "Starch", "Restaurant mash")).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(menu(page, "Starch")).toBeHidden();
        await expect(word(plateLine(page), "mash")).toBeFocused();
    });
});

test.describe("accessibility", () => {
    const check = async (page: Page) => {
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations).toEqual([]);
    };

    test("Steak night's default plate has no axe violations", async ({ page }) => {
        await page.goto(MEAL);
        await ready(page);
        await check(page);
    });

    test("a rice plate at Fat-ass, with the bar showing and the starch menu open, has none", async ({ page }) => {
        await page.goto(`${MEAL}?with=${RICE}&richness=fat-ass`);
        await ready(page);
        await page.locator("#dishes-h").scrollIntoViewIfNeeded();
        await expect(bar(page)).toHaveAttribute("data-shown");
        await word(bar(page), "rice").click();
        await expect(menu(page, "Starch")).toBeVisible();
        await settled(page);
        await check(page);
    });
});

test.describe("a recipe's dish page links to its meals", () => {
    const partOf = (page: Page) => page.locator(".part-of");

    test("steak is part of Steak night", async ({ page }) => {
        await page.goto("/recipes/pan-seared-steak");
        await expect(partOf(page)).toHaveText("Part of: Steak night");
        await expect(partOf(page).getByRole("link", { name: "Steak night" })).toHaveAttribute("href", MEAL);
    });

    test("rice, an alternative, opens Steak night with rice picked", async ({ page }) => {
        await page.goto(`/recipes/${RICE}`);
        const link = partOf(page).getByRole("link", { name: "Steak night" });
        await expect(link).toHaveAttribute("href", `${MEAL}?with=${RICE}`);
        await link.click();
        await expect(page).toHaveURL(`${MEAL}?with=${RICE}`);
        await expect(title(page)).toHaveText("Steak night with rice, normal, for 2.");
    });

    test("mapo tofu is in no meal, and the veg's own page has no Steak night note", async ({ page }) => {
        await page.goto("/recipes/mapo-tofu");
        await expect(title(page)).toBeVisible();
        await expect(partOf(page)).toHaveCount(0);
        await page.goto("/recipes/seared-mixed-veg");
        await expect(partOf(page)).toHaveText("Part of: Steak night");
        await expect(page.getByText(/In Steak night/)).toHaveCount(0);
        await expect(page.getByText(/drippings/)).toHaveCount(0);
    });
});

test.describe("meals in the Gallery", () => {
    const steakNight = (scope: Locator) =>
        scope.locator(".card", { has: scope.page().getByRole("link", { name: "Steak night" }) });

    /** Steak night's card: its photo, the marker, its default plate's dishes, time and cost, and its link. */
    const expectCard = async (card: Locator) => {
        await expect(card).toHaveCount(1);
        await expect(card).toHaveAttribute("data-kind", "meal");
        await expect(card.getByRole("img", { name: /steak/i })).toBeVisible();
        await expect(card.getByRole("link", { name: "Steak night" })).toHaveAttribute("href", MEAL);
        await expect(card.locator(".card-dishes")).toHaveText(
            "pan-seared steak, restaurant mash, seared mixed veg and dijon-worcestershire pan sauce",
        );
        await expect(card.locator(".meta")).toHaveText(/^meal\s*bougie\s*1\shr\s*\$\$mid-priced$/);
    };

    test("Steak night comes first on the bougie category's page, as a meal card", async ({ page }) => {
        await page.goto("/categories/bougie");
        await expect(page.locator(".card").first()).toHaveAttribute("data-kind", "meal");
        await expectCard(steakNight(page.locator("main")));
        await expect(page.locator(".card").nth(1)).not.toHaveAttribute("data-kind", "meal");
    });

    test("Steak night shows once on the home page, first under bougie", async ({ page }) => {
        await page.goto("/");
        const bougie = page.locator('.idle section[aria-labelledby="group-bougie"]');
        await expect(bougie.locator(".card").first()).toHaveAttribute("data-kind", "meal");
        await expectCard(steakNight(bougie));
        await expect(page.locator(".idle .card[data-kind=meal]")).toHaveCount(1);
        await bougie.getByRole("link", { name: "Steak night" }).click();
        await expect(page).toHaveURL(MEAL);
    });

    test("the home page and the bougie page have no axe violations with a meal card", async ({ page }) => {
        for (const path of ["/", "/categories/bougie"]) {
            await page.goto(path);
            await expect(page.locator(".card[data-kind=meal]").first()).toBeVisible();
            const { violations } = await new AxeBuilder({ page }).analyze();
            expect(violations, path).toEqual([]);
        }
    });
});
