import { expect, test, type APIRequestContext } from "@playwright/test";
import type { SectionRead } from "../../../src/lib/admin-contract";
import type { Category, Meal } from "../../../src/content/types";
import { callApi } from "./content-api";

/*
 * Meals saved through the signed content API show on the next load, with no build or database (fixtures mode):
 * add-meals tasks 7.1, 7.2 and 7.3. Each test puts the meals section back as it found it.
 */

type MealsRead = SectionRead & { data: { meals: Meal[] } };

const mealsApi = (request: APIRequestContext, baseURL: string) => {
    const api = (method: "GET" | "PUT", body?: unknown) =>
        callApi(request, baseURL, method, "/sections/meals", { body });
    return {
        read: async () => (await (await api("GET")).json()) as MealsRead,
        /** Saves the meals and returns the new version. */
        save: async (meals: Meal[], version: string) => {
            const res = await api("PUT", { data: { meals }, version });
            expect(res.status(), await res.text()).toBe(200);
            return ((await res.json()) as { version: string }).version;
        },
    };
};

/** A new meal made from Steak night's steak and starch, so no pairings or clashes reach a sauce that isn't in it. */
const steakAndStarch = (steakNight: Meal, slug: string, name: string, category: string): Meal => ({
    ...steakNight,
    slug,
    name,
    category,
    alsoIn: [],
    gamePlan: [],
    slots: [
        steakNight.slots[0],
        {
            ...steakNight.slots[1],
            spot: undefined,
            options: steakNight.slots[1].options.map((o) => ({ ...o, pairsWith: [], clashesWith: [] })),
        },
    ],
});

test("a new meal that offers rice is listed under Part of on rice's page", async ({ page, request, baseURL }) => {
    const meals = mealsApi(request, baseURL!);
    const { data, version } = await meals.read();
    const riceNight = steakAndStarch(data.meals[0], "rice-night", "Rice night", "");
    const next = await meals.save([...data.meals, riceNight], version);
    try {
        await page.goto("/recipes/plain-steamed-rice");
        await expect(page.locator(".part-of")).toHaveText("Part of: Steak night and Rice night");
        await expect(page.locator(".part-of").getByRole("link", { name: "Rice night" })).toHaveAttribute(
            "href",
            "/meals/rice-night?with=plain-steamed-rice",
        );
        // With no category it isn't browsed, but its own page works.
        await page.goto("/");
        await expect(page.getByRole("link", { name: "Rice night" })).toHaveCount(0);
        await page.goto("/meals/rice-night");
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rice night, normal, for 2.");
    } finally {
        await meals.save(data.meals, next);
    }
});

test("a category with only a meal gets a chip, and a header on the home page with the meal", async ({
    page,
    request,
    baseURL,
}) => {
    const categoriesApi = (method: "GET" | "PUT", body?: unknown) =>
        callApi(request, baseURL!, method, "/sections/categories", { body });
    const cats = (await (await categoriesApi("GET")).json()) as SectionRead & { data: { categories: Category[] } };
    const drinks: Category = { slug: "drinks", name: "Drinks, mostly.", short: "drinks", blurb: "soon, probably." };
    const savedCats = await categoriesApi("PUT", {
        data: { categories: [...cats.data.categories, drinks] },
        version: cats.version,
    });
    expect(savedCats.status()).toBe(200);
    const catsNext = ((await savedCats.json()) as { version: string }).version;

    const meals = mealsApi(request, baseURL!);
    const { data, version } = await meals.read();
    const next = await meals.save(
        [...data.meals, steakAndStarch(data.meals[0], "drinks-night", "Drinks night", "drinks")],
        version,
    );
    try {
        await page.goto("/");
        const chips = page.getByRole("navigation", { name: "browse by vibe" });
        await expect(chips.getByRole("link", { name: "drinks" })).toHaveAttribute("href", "/categories/drinks");
        const group = page.locator('.idle section[aria-labelledby="group-drinks"]');
        await expect(group.getByRole("heading", { level: 2 })).toHaveText("Drinks, mostly.");
        await expect(group.locator(".card")).toHaveCount(1);
        await expect(group.locator(".card")).toHaveAttribute("data-kind", "meal");
        await page.goto("/categories/drinks");
        await expect(page.locator(".card[data-kind=meal]")).toHaveCount(1);
        await expect(page.getByText("nothing here yet")).toHaveCount(0);
    } finally {
        // Meals first: a category a meal uses can't be removed.
        await meals.save(data.meals, next);
        expect((await categoriesApi("PUT", { data: cats.data, version: catsNext })).status()).toBe(200);
    }
});

test("a signed save of Steak night's story shows on the meal's next load", async ({ page, request, baseURL }) => {
    const meals = mealsApi(request, baseURL!);
    const { data, version } = await meals.read();
    const story = "Edited from the admin: a steak, a starch, some veg and a sauce.";
    const next = await meals.save(
        data.meals.map((m) => (m.slug === "steak-night" ? { ...m, story } : m)),
        version,
    );
    try {
        await page.goto("/meals/steak-night");
        await expect(page.locator(".story p").first()).toHaveText(story);
    } finally {
        await meals.save(data.meals, next);
    }
});
