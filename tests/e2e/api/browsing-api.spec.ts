import { expect, test } from "@playwright/test";
import type { SectionRead } from "../../../src/lib/admin-contract";
import type { Category } from "../../../src/content/types";
import { callApi } from "./content-api";

test("a category with no recipes has no tile, chip or header, and its own page says so", async ({
    page,
    request,
    baseURL,
}) => {
    const api = (method: "GET" | "PUT", path: string, body?: unknown) =>
        callApi(request, baseURL!, method, path, { body });
    const { data, version } = (await (await api("GET", "/sections/categories")).json()) as SectionRead & {
        data: { categories: Category[] };
    };
    const drinks: Category = { slug: "drinks", name: "Drinks, mostly.", short: "drinks", blurb: "soon, probably." };
    const saved = await api("PUT", "/sections/categories", {
        data: { categories: [...data.categories, drinks] },
        version,
    });
    expect(saved.status()).toBe(200);
    const { version: next } = (await saved.json()) as { version: string };

    try {
        await page.goto("/");
        await page.getByRole("button", { name: "browse by vibe" }).click();
        await expect(page.getByRole("dialog").getByRole("link")).toHaveCount(6);
        await expect(page.getByRole("dialog").getByRole("link", { name: "drinks" })).toHaveCount(0);

        await page.goto("/recipes");
        await expect(page.getByRole("navigation", { name: "browse by vibe" }).getByRole("link")).toHaveCount(6);
        await expect(page.getByRole("heading", { name: "Drinks, mostly." })).toHaveCount(0);

        await page.goto("/categories/drinks");
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Drinks, mostly.");
        await expect(page.getByText("nothing here yet")).toBeVisible();
        await expect(page.locator(".card:visible")).toHaveCount(0);
    } finally {
        expect((await api("PUT", "/sections/categories", { data, version: next })).status()).toBe(200);
    }
});
