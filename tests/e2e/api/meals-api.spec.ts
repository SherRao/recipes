import { type APIRequestContext } from "@playwright/test";
import { expect, test } from "../test";
import type { SectionRead } from "../../../src/lib/admin-contract";
import type { Category, Meal } from "../../../src/content/types";
import { callApi } from "./content-api";

/* Meals saved through the signed content API show on the next load (add-meals). */

type Meals = { meals: Meal[] };

/** Saves an edited section, runs `check`, then puts the section back as it was. */
const withEdit = async <T>(
    request: APIRequestContext,
    baseURL: string,
    key: string,
    edit: (data: T) => T,
    check: (saved: { version: string; warnings: { path: string }[] }) => Promise<void>,
) => {
    const api = (method: "GET" | "PUT", body?: unknown) =>
        callApi(request, baseURL, method, `/sections/${key}`, { body });
    const { data, version } = (await (await api("GET")).json()) as SectionRead & { data: T };
    const res = await api("PUT", { data: edit(structuredClone(data)), version });
    expect(res.status()).toBe(200);
    const saved = (await res.json()) as { version: string; warnings: { path: string }[] };
    try {
        await check(saved);
    } finally {
        expect((await api("PUT", { data, version: saved.version })).status()).toBe(200);
    }
};

test("a signed save of Steak night's story shows on the next load, with the spot warning in the answer", async ({
    page,
    request,
    baseURL,
}) => {
    await page.goto("/meals/steak-night");
    await expect(page.getByText(/^this is the meal i make/)).toBeVisible();
    const story = `a meal story from the content api, ${Date.now()}.`;
    await withEdit<Meals>(
        request,
        baseURL!,
        "meals",
        ({ meals: [steakNight, ...rest] }) => ({ meals: [{ ...steakNight, story }, ...rest] }),
        async ({ warnings }) => {
            expect(warnings.map((w) => w.path)).toEqual(["meals.0.slots.3.spot"]);
            await page.goto("/meals/steak-night");
            await expect(page.getByText(story)).toBeVisible();
        },
    );
    await page.goto("/meals/steak-night");
    await expect(page.getByText(story)).toHaveCount(0);
});

test("a new meal shows under Part of on rice's page, at its own address, and in its category", async ({
    page,
    request,
    baseURL,
}) => {
    await page.goto("/recipes/plain-steamed-rice");
    await expect(page.locator(".part-of a")).toHaveText(["Steak night"]);

    const drinks: Category = { slug: "bowls", name: "Bowls, mostly.", short: "bowls", blurb: "soon, probably." };
    const option = { default: true, skip: [], add: [], pairsWith: [], clashesWith: [] };
    const bowl = (from: Meal): Meal => ({
        ...from,
        slug: "rice-bowl",
        name: "Rice bowl",
        category: "bowls",
        gamePlan: [],
        slots: [{ id: "base", name: "Base", options: [{ ...option, recipe: "plain-steamed-rice" }] }],
    });
    await withEdit<{ categories: Category[] }>(
        request,
        baseURL!,
        "categories",
        ({ categories }) => ({ categories: [...categories, drinks] }),
        () =>
            withEdit<Meals>(
                request,
                baseURL!,
                "meals",
                ({ meals }) => ({
                    meals: [
                        ...meals,
                        bowl(meals[0]),
                        { ...bowl(meals[0]), slug: "hidden", name: "Hidden", category: "" },
                    ],
                }),
                async () => {
                    await page.goto("/recipes/plain-steamed-rice");
                    await expect(page.locator(".part-of")).toHaveText("Part of: Steak night, Rice bowl, Hidden");
                    // Its default, so nothing to pick.
                    await expect(page.locator(".part-of a").nth(1)).toHaveAttribute("href", "/meals/rice-bowl");

                    // One dish with no scales and no game plan: no levels in the title, no game plan, no spots.
                    await page.goto("/meals/rice-bowl");
                    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rice bowl, for 2.");
                    await expect(page.locator(".plate-line")).toHaveText("On the plate: rice.");
                    await expect(page.getByRole("heading", { name: "Game plan" })).toHaveCount(0);
                    await expect(page.locator(".spot, .spot-hint")).toHaveCount(0);

                    // A category with only a meal: a tile, a chip and a header, a page that isn't empty, its photo.
                    await page.goto("/");
                    await page.getByRole("button", { name: "browse by vibe" }).click();
                    await expect(page.getByRole("dialog").getByRole("link", { name: "bowls" })).toBeVisible();
                    await page.goto("/recipes");
                    await expect(
                        page.getByRole("navigation", { name: "browse by vibe" }).getByRole("link", { name: "bowls" }),
                    ).toBeVisible();
                    const group = page.getByRole("region", { name: "Bowls, mostly." });
                    await expect(group.locator(".card")).toHaveCount(1);
                    await expect(group.getByRole("link", { name: "Rice bowl" })).toBeVisible();
                    await expect(page.getByRole("link", { name: "Hidden" })).toHaveCount(0);
                    await page.goto("/categories/bowls");
                    await expect(page.getByRole("link", { name: "Rice bowl" })).toBeVisible();
                    await expect(page.getByText("nothing here yet")).toHaveCount(0);
                    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
                        "content",
                        /steak-night\.webp$/,
                    );
                    // A meal with no category still has its page.
                    await page.goto("/meals/hidden");
                    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hidden, for 2.");
                },
            ),
    );
});
