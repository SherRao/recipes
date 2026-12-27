import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "./test";

const STEAK = "/recipes/pan-seared-steak";
const MAPO = "/recipes/mapo-tofu";
const RICE = "/recipes/plain-steamed-rice";
const FAT_ASS_NOTE = "this is a bone-in ribeye basted in way too much garlic, thyme and rosemary butter. no regrets.";

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const ingredients = (page: Page) => page.locator(".ing li");
const steps = (page: Page) => page.locator(".steps li");
const bar = (page: Page) => page.getByRole("region", { name: "This version" });
const word = (scope: Locator, name: string) => scope.getByRole("button", { name, exact: true });
const menu = (page: Page, name: string) => page.getByRole("menu", { name });
const item = (page: Page, menuName: string, name: string) =>
    menu(page, menuName).getByRole("menuitemradio", { name: new RegExp(`^${name}`) });

/** Opens a word's menu in the title and picks an item. */
const pick = async (page: Page, from: string, menuName: string, choice: string, scope: Locator = title(page)) => {
    await word(scope, from).click();
    await item(page, menuName, choice).click();
    await expect(menu(page, menuName)).toBeHidden();
};

/** Waits for the page's scripts: the title's words become buttons. */
const ready = async (page: Page) => {
    await expect(title(page).getByRole("button").first()).toBeVisible();
};

test.describe("a recipe's dish page", () => {
    test("shows steak: photo, story, time and cost, ingredients, numbered steps and its category", async ({ page }) => {
        await page.goto(STEAK);
        await expect(page).toHaveTitle("Pan-seared steak · recipes");
        await expect(title(page)).toHaveText("Pan-seared steak, normal, for 2.");
        await expect(page.getByRole("img", { name: /seared strip steak/ }).first()).toBeVisible();
        await expect(page.getByText(/^the dinner i make when i want someone to think/)).toBeVisible();
        const kick = page.locator(".kick");
        await expect(kick.getByRole("link", { name: "bougie" })).toHaveAttribute("href", "/categories/bougie");
        await expect(kick).toContainText("30 min");
        await expect(kick).toContainText("$$");
        // Each fact once: time and cost above the title, only the rest in the details line.
        await expect(page.locator(".details")).toHaveText("20 min hands-on");
        // At its own servings, no sub lines repeat the title's "for 2".
        await expect(page.locator(".sec-sub")).toHaveCount(0);
        await expect(ingredients(page).first()).toContainText("striploin steaks");
        await expect(steps(page)).toHaveCount(5);
        await expect(steps(page).first()).toContainText("Pat the steak bone dry");
    });

    test("shows plain steamed rice with no category link and a plain title", async ({ page }) => {
        await page.goto(RICE);
        await ready(page);
        await expect(title(page)).toHaveText("Plain steamed rice, for 2.");
        // The owner gave it no time: the one shown is an estimate (estimates.spec.ts).
        await expect(page.locator(".kick").getByRole("link")).toHaveCount(0);
        await expect(page.locator(".kick")).toContainText("~25 min");
        await expect(ingredients(page)).toHaveCount(3);
        await expect(title(page).getByRole("button")).toHaveText(["2"]);
    });

    test("says a recipe travels well and how long it holds", async ({ page }) => {
        await page.goto("/recipes/cucumber-tomato-salad");
        await expect(page.locator(".details")).toContainText("travels well");
        await expect(page.locator(".details")).toContainText("holds 3 hours");
    });

    test("curls the owner's quotes and keeps numbers with their units", async ({ page }) => {
        await page.goto("/recipes/cucumber-tomato-salad");
        await expect(page.locator(".story")).toContainText("someone says “just bring something” and");
        await expect(page.locator(".story")).toContainText("it’s the only step that matters.");
        const text = (selector: string) =>
            page
                .locator(selector)
                .first()
                .evaluate((el) => el.textContent);
        expect(await text(".details")).toContain("holds 3 hours");
        await page.goto("/recipes/mapo-tofu");
        expect(await text(".kick")).toMatch(/\d min/);
        const amounts = await page.locator(".ing .q").allTextContents();
        expect(amounts).toContain("400 g");
        expect(amounts.filter((a) => / [a-z]+$/.test(a))).toEqual([]);
        // Units in the owner's own words too: "about 8 oz each".
        await page.goto(`${STEAK}?richness=healthy`);
        await expect(page.locator(".ing .n").first()).toContainText("8 oz");
        expect(await text(".ing .n")).toContain("8 oz");
    });

    test("preloads its photo, and only its photo", async ({ page }) => {
        await page.goto(MAPO);
        const preloads = page.locator('link[rel="preload"][as="image"]');
        await expect(preloads).toHaveCount(1);
        await expect(preloads).toHaveAttribute("imagesrcset", /mapo/);
        await expect(page.locator(".solo img")).toHaveAttribute("fetchpriority", "high");
        await expect(page.locator(".thumb img")).toHaveAttribute("loading", "lazy");
    });

    test("crops mapo tofu's photo around its focal point, with nothing tappable on it", async ({ page }) => {
        await page.goto(MAPO);
        const photo = page.locator(".solo img");
        await expect(photo).toHaveCSS("object-position", "42% 46%");
        await expect(page.locator(".solo").locator("button, a, [tabindex]")).toHaveCount(0);
    });

    test("is not found for an unknown slug, or the reserved one", async ({ page }) => {
        for (const slug of ["does-not-exist", "_"]) {
            const res = await page.goto(`/recipes/${slug}`);
            expect(res?.status()).toBe(404);
            await expect(page.getByRole("heading", { name: "nothing cooking here." })).toBeVisible();
        }
    });

    test("has the recipe's name, the start of its story and its photo for link previews", async ({ page }) => {
        await page.goto(STEAK);
        await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "Pan-seared steak");
        await expect(page.locator('meta[name="description"]')).toHaveAttribute(
            "content",
            /^the dinner i make when i want someone to think i have my life together\./,
        );
        await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
            "content",
            "https://recipes.sherrao.tech/fixtures/steak.webp",
        );
    });
});

test.describe("part of", () => {
    test("steak links to Steak night, on a quiet line under its story", async ({ page }) => {
        await page.goto(STEAK);
        await expect(page.locator(".part-of")).toHaveText("Part of: Steak night");
        await expect(page.locator(".part-of a")).toHaveAttribute("href", "/meals/steak-night");
    });

    test("rice, an alternative, opens Steak night with rice picked", async ({ page }) => {
        await page.goto(RICE);
        await expect(page.locator(".part-of a")).toHaveAttribute("href", "/meals/steak-night?with=plain-steamed-rice");
        await page.locator(".part-of a").click();
        await expect(page).toHaveURL(/\/meals\/steak-night\?with=plain-steamed-rice$/);
        await expect(title(page).filter({ visible: true })).toHaveText("Steak night with rice, normal, for 2.");
    });

    test("mapo tofu is part of nothing, and the veg's own page doesn't have Steak night's note", async ({ page }) => {
        await page.goto(MAPO);
        await expect(page.locator(".part-of")).toHaveCount(0);
        await page.goto("/recipes/seared-mixed-veg");
        await expect(page.locator(".part-of")).toHaveText("Part of: Steak night");
        await expect(page.getByText(/In Steak night/)).toHaveCount(0);
        await expect(page.locator(".ing del, .ing ins")).toHaveCount(0);
    });
});

test.describe("the title's words", () => {
    test("steak at Healthy: sirloin, 1 tsp of oil, a basic sear, no butter, $$", async ({ page }) => {
        await page.goto(STEAK);
        await pick(page, "normal", "Richness", "Healthy");
        await expect(title(page)).toHaveText("Pan-seared steak, healthy, for 2.");
        await expect(ingredients(page)).toContainText(["sirloin steaks", "1 tsp olive oil"]);
        await expect(page.locator(".ing")).not.toContainText("butter");
        await expect(page.locator(".steps")).toContainText("Basic sear");
        await expect(page.locator(".steps")).not.toContainText("baste");
        await expect(page.locator(".kick")).toContainText("$$");
        await expect(page.locator(".lvl-notes")).toHaveText(
            "Healthy: lean cut, barely any oil. still a steak, not a punishment.",
        );
    });

    test("steak at Fat-ass: ribeye, butter, garlic and herbs, the baste, the note and $$$", async ({ page }) => {
        await page.goto(STEAK);
        await expect(page.locator(".kick [aria-hidden]")).toHaveText("$$");
        await expect(page.locator(".lvl-notes")).toHaveCount(0);
        await pick(page, "normal", "Richness", "Fat-ass");
        await expect(title(page)).toHaveText("Pan-seared steak, fat-ass, for 2.");
        for (const line of ["bone-in ribeye", "oil", "unsalted butter", "garlic", "thyme", "rosemary"]) {
            await expect(page.locator(".ing")).toContainText(line);
        }
        await expect(page.locator(".steps")).toContainText("Sear the ribeye in the oil");
        await expect(page.locator(".steps")).toContainText("baste the steak in the infused butter");
        await expect(page.locator(".lvl-notes")).toHaveText(`Fat-ass: ${FAT_ASS_NOTE}`);
        await expect(page.locator(".kick [aria-hidden]")).toHaveText("$$$");
        await expect(page).toHaveURL(/\?richness=fat-ass$/);
        await expect(page.locator("[aria-live=polite]")).toHaveText("Showing Fat-ass, 2 servings.");
    });

    test("steak's Richness menu lists the levels in order, marks Normal and shows the Fat-ass note", async ({
        page,
    }) => {
        await page.goto(STEAK);
        await word(title(page), "normal").click();
        const items = menu(page, "Richness").getByRole("menuitemradio");
        await expect(items).toHaveCount(3);
        await expect(items.nth(0)).toContainText("Healthy");
        await expect(items.nth(1)).toContainText("Normal");
        await expect(items.nth(2)).toContainText(`Fat-ass${FAT_ASS_NOTE}`);
        await expect(items.nth(1)).toHaveAttribute("aria-checked", "true");
        await expect(items.nth(0)).toHaveAttribute("aria-checked", "false");
    });

    test("mapo tofu at Healthy and Unhinged shows matching lines, with steps numbered without gaps", async ({
        page,
    }) => {
        await page.goto(MAPO);
        await expect(title(page)).toHaveText("Mapo tofu, normal and mild, for 2.");
        await pick(page, "normal", "Richness", "Healthy");
        await pick(page, "mild", "Heat", "Unhinged");
        await expect(title(page)).toHaveText("Mapo tofu, healthy and unhinged, for 2.");
        await expect(page.locator(".ing")).toContainText("shiitake mushrooms");
        await expect(page.locator(".ing")).toContainText("chili flakes");
        await expect(page.locator(".ing")).not.toContainText("ground pork");
        await expect(page.locator(".steps")).toContainText("Toss in the dried chilies");
        await expect(page.locator(".steps")).not.toContainText("chili crisp");
        // One ordered list of the shown steps only, so its numbers run 1 to 8 with no gaps.
        await expect(page.locator("ol.steps")).toHaveCount(1);
        await expect(steps(page)).toHaveCount(8);
        await expect(page.locator(".steps > :not(li)")).toHaveCount(0);
    });

    test("the servings word: 1 to 8 for steak, and 4 doubles the amounts", async ({ page }) => {
        await page.goto(STEAK);
        await word(title(page), "2").click();
        await expect(menu(page, "Servings").locator(".mi-name")).toHaveText(["1", "2", "3", "4", "5", "6", "7", "8"]);
        await item(page, "Servings", "4").click();
        await expect(title(page)).toHaveText("Pan-seared steak, normal, for 4.");
        await expect(ingredients(page).filter({ hasText: "oil" })).toContainText("4 tbsp");
        await expect(ingredients(page).filter({ hasText: "salt, to taste" })).toHaveText(/^\s*salt, to taste$/);
        await expect(page.locator(".sec-sub")).toHaveText(["Scaled from 2.", "Cook times stay the same."]);
        await expect(page).toHaveURL(/\?serves=4$/);
    });

    test("are the only controls: underlined words, no other level or servings controls", async ({ page }) => {
        await page.goto(STEAK);
        await ready(page);
        const main = page.getByRole("main");
        // Every button on the page is a title word (the bar's are hidden until it shows).
        await expect(main.getByRole("button")).toHaveText(["normal", "2"]);
        await expect(main.getByRole("radio")).toHaveCount(0);
        await expect(main.getByRole("combobox")).toHaveCount(0);
        await expect(main.getByRole("spinbutton")).toHaveCount(0);
        const style = await word(title(page), "normal").evaluate((el) => {
            const s = getComputedStyle(el);
            return {
                line: s.textDecorationLine,
                style: s.textDecorationStyle,
                bg: s.backgroundColor,
                border: s.borderTopWidth,
            };
        });
        expect(style).toEqual({ line: "underline", style: "dotted", bg: "rgba(0, 0, 0, 0)", border: "0px" });
    });
});

test.describe("the address", () => {
    test("opens the version it names", async ({ page }) => {
        await page.goto(`${STEAK}?richness=fat-ass&serves=4`);
        await expect(title(page)).toHaveText("Pan-seared steak, fat-ass, for 4.");
        await expect(page.locator(".ing")).toContainText("bone-in ribeye");
        await expect(ingredients(page).filter({ hasText: "unsalted butter" })).toContainText("12 tbsp");
    });

    test("falls back to the defaults for a bad value", async ({ page }) => {
        await page.goto(`${STEAK}?richness=obscene&serves=99`);
        await ready(page);
        await expect(title(page)).toHaveText("Pan-seared steak, normal, for 2.");
    });

    test.describe("without JavaScript", () => {
        test.use({ javaScriptEnabled: false });

        test("shows the default version with a plain-sentence title", async ({ page }) => {
            await page.goto(`${MAPO}?heat=unhinged`);
            await expect(title(page)).toHaveText("Mapo tofu, normal and mild, for 2.");
            await expect(title(page).getByRole("button")).toHaveCount(0);
            await expect(page.locator(".ing")).toContainText("ground pork");
            await expect(page.locator(".steps")).not.toContainText("dried chilies");
            await expect(steps(page)).toHaveCount(6);
        });
    });
});

test.describe("the bar", () => {
    test("shows while the title is out of view, at the top on wide screens and the bottom on phones", async ({
        page,
    }) => {
        await page.goto(MAPO);
        await ready(page);
        await expect(bar(page)).toHaveCount(0); // Hidden from the accessibility tree.
        await page.locator(".steps").scrollIntoViewIfNeeded();
        await page.mouse.wheel(0, 300);
        await expect(bar(page)).toBeVisible();
        await expect(bar(page).locator(".say")).toHaveText("Mapo tofu, normal and mild, for 2.");
        const viewport = page.viewportSize()!;
        await expect
            .poll(async () => {
                const box = (await bar(page).boundingBox())!;
                return viewport.width >= 768 ? Math.round(box.y) : Math.round(box.y + box.height);
            })
            .toBe(viewport.width >= 768 ? 0 : viewport.height);

        // Picking Spicy from the bar changes the steps and both titles, and the reader stays at the steps.
        const stepsTop = async () => (await page.locator(".steps").boundingBox())!.y;
        const before = await stepsTop();
        await word(bar(page), "mild").click();
        await item(page, "Heat", "Spicy").click();
        await expect(bar(page).locator(".say")).toHaveText("Mapo tofu, normal and spicy, for 2.");
        await expect(title(page)).toHaveText("Mapo tofu, normal and spicy, for 2.");
        await expect(page.locator(".steps")).toContainText("Spoon the chili oil");
        expect(Math.abs((await stepsTop()) - before)).toBeLessThan(8);
        await expect(word(bar(page), "spicy")).toBeFocused();

        await page.evaluate(() => window.scrollTo(0, 0));
        await expect(bar(page)).toHaveCount(0);
        await expect(page.locator(".hbar")).toHaveAttribute("inert", "");
    });
});

test.describe("the sheet on a phone", () => {
    test.skip(({ isMobile }) => !isMobile, "menus are bottom sheets on phones");

    /** Presses at a point of the sheet, moves `dy` down, waits `hold` ms and lets go. */
    const drag = async (page: Page, at: Locator, dy: number, hold = 0) => {
        // Where the sheet comes to rest, not where it is while it slides in.
        await settled(page);
        const box = (await at.boundingBox())!;
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x, y + dy, { steps: 4 });
        if (hold) await page.waitForTimeout(hold);
        const moved = await page.locator(".menu:not([hidden])").evaluate((m) => m.style.transform);
        await page.mouse.up();
        return moved;
    };
    const label = (page: Page) => page.locator(".menu:not([hidden]) .menu-label");
    const settled = (page: Page) =>
        page.locator(".menu:not([hidden])").evaluate((m) => Promise.all(m.getAnimations().map((a) => a.finished)));

    test("drags down to dismiss, and gives focus back to the word", async ({ page }) => {
        await page.goto(STEAK);
        await ready(page);
        await word(title(page), "normal").click();
        await expect(menu(page, "Richness")).toBeVisible();
        expect(await drag(page, label(page), 200)).toBe("translateY(200px)");
        await expect(menu(page, "Richness")).toBeHidden();
        await expect(word(title(page), "normal")).toBeFocused();
        await expect(title(page)).toHaveText("Pan-seared steak, normal, for 2.");
    });

    test("dims the page behind it gradually as it slides up", async ({ page }) => {
        await page.goto(STEAK);
        await ready(page);
        const fades = await word(title(page), "normal").evaluate(async (button: HTMLElement) => {
            button.click();
            await new Promise(requestAnimationFrame);
            return document
                .querySelector(".scrim")!
                .getAnimations()
                .map((a) => [(a as CSSTransition).transitionProperty, (a.effect as KeyframeEffect).getKeyframes()]);
        });
        expect(fades).toEqual([
            ["opacity", [expect.objectContaining({ opacity: "0" }), expect.objectContaining({ opacity: "1" })]],
        ]);
        await expect.poll(() => page.locator(".scrim").evaluate((s) => getComputedStyle(s).opacity)).toBe("1");
    });

    test("a flick dismisses it, a short slow drag springs back", async ({ page }) => {
        await page.goto(STEAK);
        await ready(page);
        await word(title(page), "normal").click();
        await drag(page, label(page), 40, 600);
        await page.waitForTimeout(400);
        await expect(menu(page, "Richness")).toBeVisible();
        expect(await menu(page, "Richness").evaluate((m) => getComputedStyle(m).transform)).toBe("none");

        await drag(page, label(page), 40);
        await expect(menu(page, "Richness")).toBeHidden();
        await expect(word(title(page), "normal")).toBeFocused();
    });

    test("resists a drag up, and a drag that ends over a row doesn't pick it", async ({ page }) => {
        await page.goto(STEAK);
        await ready(page);
        await word(title(page), "normal").click();
        const moved = await drag(page, item(page, "Richness", "Fat-ass"), -100, 300);
        expect(Number(/-?[\d.]+/.exec(moved)![0])).toBeGreaterThan(-25);
        await page.waitForTimeout(400);
        await expect(menu(page, "Richness")).toBeVisible();
        await expect(title(page)).toHaveText("Pan-seared steak, normal, for 2.");
        // A tap still picks.
        await item(page, "Richness", "Fat-ass").click();
        await expect(title(page)).toHaveText("Pan-seared steak, fat-ass, for 2.");
    });
});

test.describe("keyboard", () => {
    test("keeps focus clear of the bar, at the top on wide screens and the bottom on phones", async ({ page }) => {
        await page.goto(MAPO);
        await ready(page);
        await page.locator(".steps").scrollIntoViewIfNeeded();
        await page.mouse.wheel(0, 300);
        await expect(bar(page)).toBeVisible();
        const height = (await bar(page).boundingBox())!.height;
        const wide = page.viewportSize()!.width >= 768;
        const padding = await page.evaluate(
            (side) => parseFloat(getComputedStyle(document.documentElement)[side]),
            wide ? ("scrollPaddingTop" as const) : ("scrollPaddingBottom" as const),
        );
        expect(padding).toBeGreaterThanOrEqual(height);
    });

    test("opens the normal word, picks Fat-ass, and returns focus to the word", async ({ page }) => {
        await page.goto(STEAK);
        await ready(page);
        const normal = word(title(page), "normal");
        await normal.focus();
        await page.keyboard.press("Enter");
        await expect(item(page, "Richness", "Normal")).toBeFocused();
        await page.keyboard.press("ArrowDown");
        await expect(item(page, "Richness", "Fat-ass")).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(word(title(page), "fat-ass")).toBeFocused();
        await expect(page.locator(".lvl-notes")).toContainText("Fat-ass:");
        await expect(page.locator("[aria-live=polite]")).toHaveText("Showing Fat-ass, 2 servings.");
    });

    test("moves with Home, End, the arrows and type-ahead, and wraps", async ({ page }) => {
        await page.goto(MAPO);
        await ready(page);
        await word(title(page), "mild").focus();
        await page.keyboard.press("ArrowDown");
        await expect(item(page, "Heat", "Mild")).toBeFocused();
        await page.keyboard.press("End");
        await expect(item(page, "Heat", "Unhinged")).toBeFocused();
        await page.keyboard.press("ArrowDown");
        await expect(item(page, "Heat", "Mild")).toBeFocused();
        await page.keyboard.press("u");
        await expect(item(page, "Heat", "Unhinged")).toBeFocused();
        await page.keyboard.press("Home");
        await expect(item(page, "Heat", "Mild")).toBeFocused();
        await page.keyboard.press("s");
        await page.keyboard.press(" ");
        await expect(title(page)).toHaveText("Mapo tofu, normal and spicy, for 2.");
        await expect(word(title(page), "spicy")).toBeFocused();
    });

    test("Escape closes the servings menu, changes nothing and returns focus", async ({ page }) => {
        await page.goto(STEAK);
        await ready(page);
        await word(title(page), "2").focus();
        await page.keyboard.press("ArrowUp");
        await expect(item(page, "Servings", "8")).toBeFocused();
        await page.keyboard.press("ArrowUp");
        await page.keyboard.press("Escape");
        await expect(menu(page, "Servings")).toBeHidden();
        await expect(word(title(page), "2")).toBeFocused();
        await expect(word(title(page), "2")).toHaveAttribute("aria-expanded", "false");
        await expect(title(page)).toHaveText("Pan-seared steak, normal, for 2.");
    });

    test("a word says it opens a menu and whether it's open", async ({ page }) => {
        await page.goto(STEAK);
        await ready(page);
        const normal = word(title(page), "normal");
        await expect(normal).toHaveAttribute("aria-haspopup", "menu");
        await expect(normal).toHaveAttribute("aria-expanded", "false");
        await normal.click();
        await expect(normal).toHaveAttribute("aria-expanded", "true");
        await expect(normal).toHaveAttribute("aria-controls", (await menu(page, "Richness").getAttribute("id"))!);
    });
});

test.describe("closing a menu", () => {
    test("takes effect at once, and the menu is hidden once it has animated out", async ({ page }) => {
        await page.goto(STEAK);
        await ready(page);
        await word(title(page), "normal").click();
        await expect(item(page, "Richness", "Fat-ass")).toBeVisible();
        const during = await item(page, "Richness", "Fat-ass").evaluate(async (button: HTMLElement) => {
            button.click();
            await new Promise(requestAnimationFrame);
            const menu = button.closest<HTMLElement>("[role=menu]")!;
            return {
                focus: document.activeElement?.textContent,
                search: location.search,
                hidden: menu.hidden,
                inert: menu.inert,
            };
        });
        // Focus and the address change straight away, while the menu animates out, inert.
        expect(during).toEqual({ focus: "fat-ass", search: "?richness=fat-ass", hidden: false, inert: true });
        await expect(menu(page, "Richness")).toBeHidden();
        await expect(page.locator(".menu[hidden]")).toHaveCount(2);
        await expect(page.locator(".menu[inert], .scrim")).toHaveCount(0);
        await expect(word(title(page), "fat-ass")).toHaveAttribute("aria-controls", /menu-richness$/);
    });

    test("and opening it again while it animates out brings it back", async ({ page }) => {
        await page.goto(STEAK);
        await ready(page);
        await word(title(page), "normal").click();
        await expect(item(page, "Richness", "Normal")).toBeFocused();
        const during = await word(title(page), "normal").evaluate(async (button: HTMLElement) => {
            document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
            await new Promise(requestAnimationFrame);
            const menu = document.getElementById(button.getAttribute("aria-controls")!)!;
            const closing = menu.inert && !menu.hidden;
            button.click();
            return closing;
        });
        expect(during).toBe(true);
        await page.waitForTimeout(400);
        await expect(menu(page, "Richness")).toBeVisible();
        await expect(page.locator(".menu[inert]")).toHaveCount(0);
        await expect(item(page, "Richness", "Normal")).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(menu(page, "Richness")).toBeHidden();
    });

    test("only fades with reduced motion", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto(STEAK);
        await ready(page);
        await word(title(page), "normal").click();
        await expect(item(page, "Richness", "Normal")).toBeFocused();
        const frames = await menu(page, "Richness").evaluate(async (m) => {
            // Once it has faded in.
            await Promise.all(m.getAnimations().map((a) => a.finished));
            document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
            await new Promise(requestAnimationFrame);
            return m.getAnimations().flatMap((a) => (a.effect as KeyframeEffect).getKeyframes());
        });
        expect(frames.map((f) => f.opacity)).toEqual(["1", "0"]);
        expect(frames.some((f) => "transform" in f)).toBe(false);
        await expect(menu(page, "Richness")).toBeHidden();
    });

    test("from the bar, when the bar hides", async ({ page }) => {
        await page.goto(MAPO);
        await ready(page);
        await page.locator(".steps").scrollIntoViewIfNeeded();
        await page.mouse.wheel(0, 300);
        await expect(bar(page)).toBeVisible();
        await word(bar(page), "mild").click();
        await expect(menu(page, "Heat")).toBeVisible();
        await page.evaluate(() => window.scrollTo(0, 0));
        await expect(menu(page, "Heat")).toBeHidden();
        await expect(page.locator(".menu[inert], .scrim")).toHaveCount(0);
    });
});

test.describe("accessibility", () => {
    const check = async (page: Page) => {
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations).toEqual([]);
    };

    test("steak at its default has no axe violations", async ({ page }) => {
        await page.goto(STEAK);
        await ready(page);
        await check(page);
    });

    test("steak at Fat-ass with a menu open has no axe violations", async ({ page }) => {
        await page.goto(`${STEAK}?richness=fat-ass`);
        await ready(page);
        await word(title(page), "fat-ass").click();
        await expect(menu(page, "Richness")).toBeVisible();
        await check(page);
    });

    test("steak with the bar showing has no axe violations", async ({ page }) => {
        await page.goto(STEAK);
        await ready(page);
        await page.locator(".steps").scrollIntoViewIfNeeded();
        await page.mouse.wheel(0, 300);
        await expect(bar(page)).toBeVisible();
        await check(page);
    });
});
