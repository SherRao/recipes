import { expect, test, type APIRequestContext } from "@playwright/test";
import type { SectionRead } from "../../../src/lib/admin-contract";
import type { Meal } from "../../../src/content/types";
import { callApi } from "./content-api";

/*
 * Meals saved through the signed content API show on the next load, with no build or database (fixtures mode):
 * add-meals tasks 7.1 and 7.3. Each test puts the meals section back as it found it.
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

test("a new meal that offers rice is listed under Part of on rice's page", async ({ page, request, baseURL }) => {
    const meals = mealsApi(request, baseURL!);
    const { data, version } = await meals.read();
    const [steakNight] = data.meals;
    const riceNight: Meal = {
        ...steakNight,
        slug: "rice-night",
        name: "Rice night",
        category: "",
        alsoIn: [],
        gamePlan: [],
        // Steak and a starch only, so no pairings or clashes reach a sauce that isn't in it.
        slots: [
            steakNight.slots[0],
            {
                ...steakNight.slots[1],
                spot: undefined,
                options: steakNight.slots[1].options.map((o) => ({ ...o, pairsWith: [], clashesWith: [] })),
            },
        ],
    };
    const next = await meals.save([...data.meals, riceNight], version);
    try {
        await page.goto("/recipes/plain-steamed-rice");
        await expect(page.locator(".part-of")).toHaveText("Part of: Steak night and Rice night");
        await expect(page.locator(".part-of").getByRole("link", { name: "Rice night" })).toHaveAttribute(
            "href",
            "/meals/rice-night?with=plain-steamed-rice",
        );
    } finally {
        await meals.save(data.meals, next);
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
