import { revalidateTag, updateTag } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RevisionsPage, SectionRead } from "@sherrao/admin-contract";
import { POST as restore } from "@/app/api/admin/v1/sections/[key]/revisions/[id]/restore/route";
import { GET as revisions } from "@/app/api/admin/v1/sections/[key]/revisions/route";
import { GET as section, PUT as save } from "@/app/api/admin/v1/sections/[key]/route";
import { getMeals } from "@/content";
import { createFixturesRepository, READ_ONLY_MESSAGE, setRepository } from "@/content/repository";
import { fixtures } from "@/content/seed";
import { call, jsonBody, spyOn, TEST_SECRET } from "./admin-api-client";

/* The meals section through the signed content API (add-meals specs/content-api). */

type Meals = typeof fixtures.meals;

let repo: ReturnType<typeof spyOn>;

beforeEach(() => {
    vi.stubEnv("ADMIN_API_SECRETS", TEST_SECRET);
    vi.stubEnv("CONTENT_SOURCE", "fixtures");
    vi.stubEnv("VERCEL", "");
    repo = spyOn(createFixturesRepository());
    setRepository(repo);
});
afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    setRepository(undefined);
    vi.mocked(revalidateTag).mockClear();
    vi.mocked(updateTag).mockClear();
});

const put = (key: string, body: unknown) =>
    call(save, `/sections/${key}`, { method: "PUT", params: { key }, ...jsonBody(body) });
const restoreRevision = (key: string, id: number) =>
    call(restore, `/sections/${key}/revisions/${id}/restore`, { method: "POST", params: { key, id: String(id) } });

const storedMeals = async () => (await repo.get("meals")) as Meals;

/** The meals with Steak night changed by `edit`. */
const withSteakNight = (edit: (meal: Meals["meals"][number]) => void) => {
    const meals = structuredClone(fixtures.meals);
    edit(meals.meals[0]);
    return meals;
};

const SPOT_WARNING = {
    path: "meals.0.slots.3.spot",
    message: "Close to the starch spot: if both are swapped, the page moves this inset aside.",
};

const nothingExpired = () => {
    expect(revalidateTag).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
};

describe("GET /sections/meals", () => {
    it("returns the meals with their version", async () => {
        const res = await call(section, "/sections/meals", { params: { key: "meals" } });
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({
            data: fixtures.meals,
            issues: [],
            missing: false,
            version: "0",
        } satisfies SectionRead);
    });

    it("reports a meals section that was never saved as missing, so the admin can create it", async () => {
        const { meals: _, ...rest } = fixtures;
        setRepository(createFixturesRepository(rest));
        expect(await (await call(section, "/sections/meals", { params: { key: "meals" } })).json()).toEqual({
            data: null,
            issues: [],
            missing: true,
            version: null,
        });
    });
});

describe("PUT /sections/meals", () => {
    it("saves Steak night's story with the spot warning at the sauce's spot, stores it, makes it live and expires the tag", async () => {
        const meals = withSteakNight((m) => (m.story = "from the api"));
        const res = await put("meals", { data: meals, version: "0" });
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ ok: true, version: "1", warnings: [SPOT_WARNING] });
        expect(await storedMeals()).toEqual(meals);
        expect((await getMeals())[0].story).toBe("from the api");
        expect(revalidateTag).toHaveBeenCalledExactlyOnceWith("content:meals", { expire: 0 });
        expect(updateTag).not.toHaveBeenCalled();
    });

    it("answers 200 with no warnings once the spots are far apart", async () => {
        const res = await put("meals", {
            data: withSteakNight((m) => (m.slots[3].spot = { x: 85, y: 85 })),
            version: "0",
        });
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ ok: true, version: "1", warnings: [] });
    });

    it("refuses a save based on an old version with 409 and keeps the newer meals", async () => {
        expect((await put("meals", { data: withSteakNight((m) => (m.story = "first")), version: "0" })).status).toBe(
            200,
        );
        vi.mocked(revalidateTag).mockClear();
        const res = await put("meals", { data: withSteakNight((m) => (m.story = "second")), version: "0" });
        expect(res.status).toBe(409);
        expect((await storedMeals()).meals[0].story).toBe("first");
        nothingExpired();
    });

    it("refuses with 422 a veg skip of pan-seared-steak/butter, flagging it, and keeps the meals", async () => {
        const res = await put("meals", {
            data: withSteakNight((m) => (m.slots[2].options[0].skip = [{ ingredient: "pan-seared-steak/butter" }])),
            version: "0",
        });
        expect(res.status).toBe(422);
        expect(await res.json()).toMatchObject({
            ok: false,
            fieldErrors: [{ path: "meals.0.slots.2.options.0.skip.0.ingredient" }],
        });
        expect(await storedMeals()).toEqual(fixtures.meals);
        nothingExpired();
    });

    it("refuses with 422 a total time with no hands-on time, flagging the blank one", async () => {
        const res = await put("meals", {
            data: withSteakNight((m) => (m.details = { totalMinutes: 50 })),
            version: "0",
        });
        expect(res.status).toBe(422);
        expect(await res.json()).toMatchObject({
            ok: false,
            fieldErrors: [{ path: "meals.0.details.handsOnMinutes" }],
        });
        expect(await storedMeals()).toEqual(fixtures.meals);
        nothingExpired();
    });

    it("refuses with 422 a game-plan step tagged with mapo tofu, flagging its tags", async () => {
        const res = await put("meals", {
            data: withSteakNight((m) => (m.gamePlan[2].when = ["mapo-tofu"])),
            version: "0",
        });
        expect(res.status).toBe(422);
        expect(await res.json()).toMatchObject({ ok: false, fieldErrors: [{ path: "meals.0.gamePlan.2.when" }] });
        expect(await storedMeals()).toEqual(fixtures.meals);
        nothingExpired();
    });

    it("refuses with 503 on a deployment that can't save, and says why", async () => {
        vi.stubEnv("VERCEL", "1");
        const res = await put("meals", { data: withSteakNight((m) => (m.story = "lost")), version: "0" });
        expect(res.status).toBe(503);
        expect(await res.json()).toEqual({ ok: false, message: READ_ONLY_MESSAGE, fieldErrors: [] });
        expect(await storedMeals()).toEqual(fixtures.meals);
        nothingExpired();
    });

    it("creates the meals section from a save based on it being missing", async () => {
        const { meals: _, ...rest } = fixtures;
        repo = spyOn(createFixturesRepository(rest));
        setRepository(repo);
        const res = await put("meals", { data: { meals: [] }, version: null });
        expect(res.status).toBe(200);
        expect(await storedMeals()).toEqual({ meals: [] });
    });
});

describe("a recipes save that would break a meal", () => {
    it("removing the veg's olive oil is answered 422 naming Steak night, and the recipes are unchanged", async () => {
        const recipes = structuredClone(fixtures.recipes);
        const veg = recipes.recipes.find((r) => r.slug === "seared-mixed-veg")!;
        veg.ingredients = veg.ingredients.filter((l) => l.id !== "olive-oil");
        const res = await put("recipes", { data: recipes, version: "0" });
        expect(res.status).toBe(422);
        const body = await res.json();
        expect(body.message).toMatch(/seared-mixed-veg\/olive-oil is still skipped by Steak night/);
        expect(body.fieldErrors).toEqual([
            {
                path: `recipes.${fixtures.recipes.recipes.indexOf(fixtures.recipes.recipes.find((r) => r.slug === "seared-mixed-veg")!)}.ingredients`,
                message: expect.stringMatching(/Steak night/),
            },
        ]);
        expect(await repo.get("recipes")).toEqual(fixtures.recipes);
        nothingExpired();
    });
});

describe("meals revisions and restores", () => {
    it("lists the previous meals as a revision, and restores it with its warning, expiring the tag", async () => {
        await repo.save(
            "meals",
            withSteakNight((m) => (m.story = "edited")),
        );
        const page = (await (
            await call(revisions, "/sections/meals/revisions", { params: { key: "meals" } })
        ).json()) as RevisionsPage;
        expect((page.current as Meals).meals[0].story).toBe("edited");
        expect(page.revisions.map((r) => r.data)).toEqual([fixtures.meals]);

        const res = await restoreRevision("meals", page.revisions[0].id);
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ ok: true, version: expect.any(String), warnings: [SPOT_WARNING] });
        expect(await storedMeals()).toEqual(fixtures.meals);
        expect(revalidateTag).toHaveBeenCalledExactlyOnceWith("content:meals", { expire: 0 });
    });

    it("refuses a meals revision that uses a recipe since removed, and changes nothing", async () => {
        const meals = withSteakNight((m) =>
            m.slots[1].options.push({
                recipe: "truffle-fries",
                default: false,
                skip: [],
                add: [],
                pairsWith: [],
                clashesWith: [],
            }),
        );
        await repo.save("meals", meals);
        await repo.save("meals", fixtures.meals);
        const [old] = await repo.listRevisions("meals");
        const res = await restoreRevision("meals", old.id);
        expect(res.status).toBe(422);
        expect(await res.json()).toMatchObject({ fieldErrors: [{ path: "meals.0.slots.1.options.2.recipe" }] });
        expect(await storedMeals()).toEqual(fixtures.meals);
        nothingExpired();
    });
});
