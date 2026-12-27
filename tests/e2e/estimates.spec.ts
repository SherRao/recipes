import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./test";

/* Estimated details, from src/content/seed/estimates.json: rice's total time, and how mapo tofu travels. */

const NOTE = "~ is our best guess from the recipe, not measured.";

test("rice's dish page marks its estimated time and explains the mark", async ({ page }) => {
    await page.goto("/recipes/plain-steamed-rice");
    await expect(page.locator(".kick").getByText("~25 min")).toBeVisible();
    await expect(page.locator(".kick .sr-only")).toHaveText("about 25 minutes, estimated");
    await expect(page.getByText(NOTE)).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
});

test("a page with no estimates doesn't explain them", async ({ page }) => {
    await page.goto("/recipes/pan-seared-steak");
    await expect(page.locator(".kick")).toContainText("30 min");
    await expect(page.locator(".est-note")).toHaveCount(0);
});

test("changing the level from the title keeps the owner's values plain and the estimates marked", async ({ page }) => {
    await page.goto("/recipes/mapo-tofu");
    const [kick, details] = [page.locator(".kick"), page.locator(".details")];
    await expect(details).toContainText("~travels well");
    await expect(details).toContainText("~holds 2 hours");
    await expect(kick).not.toContainText("~");
    await page.locator(".hero").getByRole("button", { name: "normal", exact: true }).click();
    await page.getByRole("menuitemradio", { name: /^fat-ass/i }).click();
    await expect(kick).toContainText("35 min");
    await expect(kick).not.toContainText("~");
    await expect(details).toContainText("25 min hands-on");
    await expect(details).not.toContainText("~25 min");
    await expect(details).toContainText("~holds 2 hours");
});

test("Steak night with rice works its time out from the estimate, and marks it", async ({ page }) => {
    await page.goto("/meals/steak-night");
    await expect(page.locator(".kick")).toContainText("1 hr 40 min");
    await expect(page.locator(".est-note")).toHaveCount(0);
    await page.goto("/meals/steak-night?with=plain-steamed-rice");
    await expect(page.locator(".kick")).toContainText("~1 hr 20 min");
    await expect(page.locator(".kick")).toContainText("about 1 hour 20 minutes, estimated");
    await expect(page.getByText(NOTE)).toBeVisible();
});

test("an answer marks estimates on the pick and the other cards", async ({ page }) => {
    await page.goto("/?via=kw&time=30&kw=rice");
    const rice = page.locator(".find").filter({ hasText: "Plain steamed rice" });
    await expect(rice.locator(".dl")).toContainText("~25 min");
    await expect(page.locator(".search-view").getByText(NOTE)).toBeVisible();
});

test("matches while typing mark estimates too", async ({ page }) => {
    await page.goto("/");
    await page.locator("#q").pressSequentially("steamed rice");
    const typing = page.locator(".typing");
    await expect(typing.locator(".find").first()).toContainText("~25 min");
    await expect(typing.getByText(NOTE)).toBeVisible();
});
