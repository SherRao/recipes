import type { SectionRead } from "../../../src/lib/admin-contract";
import type { Recipe } from "../../../src/content/types";
import { expect, test } from "../test";
import { callApi } from "./content-api";

type Recipes = { recipes: Recipe[] };
type Estimates = { details: { ref: string; name: string; estimated: boolean }[] };

/* This server makes its estimates with ESTIMATES_AI=fake: 40 min, 15 hands-on, $$, travels well, holds 3 hours. */

test("a save's estimates show on the next load everywhere, until the owner confirms or fills them in", async ({
    page,
    request,
    baseURL,
}) => {
    const api = (method: "GET" | "PUT", path: string, body?: unknown) =>
        callApi(request, baseURL!, method, path, { body });
    const section = async <T>(key: string) =>
        (await (await api("GET", `/sections/${key}`)).json()) as SectionRead & { data: T; version: string };
    const original = (await section<Recipes>("recipes")).data;
    const save = async (edit: (recipe: Recipe) => Recipe) => {
        const { version } = await section("recipes");
        const res = await api("PUT", "/sections/recipes", {
            data: { recipes: original.recipes.map((r) => edit(structuredClone(r))) },
            version,
        });
        expect(res.status()).toBe(200);
    };

    // Rice in a category, so it has a card, with new steps; steak with no cost of its own but its Fat-ass one.
    const steps = [{ text: "A new way to make rice.", levels: [] }];
    await save((r) => {
        if (r.slug === "plain-steamed-rice") return { ...r, category: "mid", steps };
        if (r.slug === "pan-seared-steak") delete r.details.cost;
        return r;
    });
    const line = page.locator(".kick");
    await expect(async () => {
        await page.goto("/recipes/plain-steamed-rice");
        await expect(line).toContainText("~40 min", { timeout: 500 });
    }).toPass();
    await expect(line).toContainText("about 40 minutes, estimated");
    await expect(page.locator(".est-note")).toHaveText("~ is our best guess from the recipe, not measured.");

    await page.goto("/categories/mid");
    const card = page.getByRole("article").filter({ hasText: "Plain steamed rice" });
    await expect(card.locator(".meta")).toContainText("~$$");
    await expect(page.locator(".est-note")).toHaveCount(1);

    // Changing steak's level from its title: an estimate where the owner gave no cost, their own at Fat-ass.
    await expect(async () => {
        await page.goto("/recipes/pan-seared-steak");
        await expect(line).toContainText("~$$", { timeout: 500 });
    }).toPass();
    await page.locator(".hero").getByRole("button", { name: "normal" }).click();
    await page.getByRole("menuitemradio", { name: /fat-ass/i }).click();
    await expect(line).toContainText("$$$");
    await expect(line).not.toContainText("~");
    await expect(line).toContainText("45 min");

    // Confirming rice's time makes it the owner's, and leaves its cost an estimate.
    const { data, version } = await section<Estimates>("estimates");
    const time = "recipe:plain-steamed-rice:totalMinutes";
    expect(data.details.find((d) => d.ref === time)?.name).toBe("Plain steamed rice: total time ~40 min");
    const confirmed = { details: data.details.map((d) => (d.ref === time ? { ...d, estimated: false } : d)) };
    expect((await api("PUT", "/sections/estimates", { data: confirmed, version })).status()).toBe(200);
    await page.goto("/recipes/plain-steamed-rice");
    await expect(line).toContainText("40 min");
    await expect(line).not.toContainText("~40 min");
    await expect(line).toContainText("~$$");

    await save((r) => r);
});
