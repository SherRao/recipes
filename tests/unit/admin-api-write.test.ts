import { revalidateTag, updateTag } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as restore } from "@/app/api/admin/v1/sections/[key]/revisions/[id]/restore/route";
import { PUT as save } from "@/app/api/admin/v1/sections/[key]/route";
import * as consistency from "@/content/consistency";
import {
    createFixturesRepository,
    READ_ONLY_MESSAGE,
    setRepository,
    type ContentRepository,
} from "@/content/repository";
import { fixtures } from "@/content/seed";
import type { Recipe } from "@/content/types";
import { call, jsonBody, spyOn, TEST_SECRET, untouched } from "./admin-api-client";

type Recipes = typeof fixtures.recipes;

let repo: ReturnType<typeof spyOn>;
const use = (store: ContentRepository) => {
    repo = spyOn(store);
    setRepository(repo);
};

beforeEach(() => {
    vi.stubEnv("ADMIN_API_SECRETS", TEST_SECRET);
    vi.stubEnv("CONTENT_SOURCE", "fixtures");
    vi.stubEnv("VERCEL", "");
    use(createFixturesRepository());
});
afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    setRepository(undefined);
    vi.mocked(revalidateTag).mockClear();
    vi.mocked(updateTag).mockClear();
});

const put = (key: string, body: unknown, opts: Parameters<typeof call>[2] = {}) =>
    call(save, `/sections/${key}`, { method: "PUT", params: { key }, ...jsonBody(body), ...opts });

const restoreRevision = (key: string, id: number | string, opts: Parameters<typeof call>[2] = {}) =>
    call(restore, `/sections/${key}/revisions/${id}/restore`, {
        method: "POST",
        params: { key, id: String(id) },
        ...opts,
    });

const storedRecipes = async () => (await repo.get("recipes")) as Recipes;
const at = (slug: string) => fixtures.recipes.recipes.findIndex((r) => r.slug === slug);
const STEAK = at("pan-seared-steak");
const MAPO = at("mapo-tofu");

/** The recipes with steak changed by `edit`. */
const withSteak = (edit: (steak: Recipe) => void) => {
    const recipes = structuredClone(fixtures.recipes);
    edit(recipes.recipes[STEAK]);
    return recipes;
};

/** Checks that nothing was invalidated, by either API. */
const nothingExpired = () => {
    expect(revalidateTag).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
};

describe("the write routes' signature check", () => {
    const routes = [
        {
            name: "PUT /sections/:key",
            send: (opts = {}) => put("recipes", { data: fixtures.recipes, version: "0" }, opts),
        },
        { name: "POST /sections/:key/revisions/:id/restore", send: (opts = {}) => restoreRevision("recipes", 1, opts) },
    ];

    describe.each(routes)("$name", ({ send }) => {
        it.each(["none", "expired", "future", { secret: "someone-else" }] as const)(
            "refuses a request signed %o with a bare 401, without touching the store",
            async (signature) => {
                const res = await send({ signature });
                expect(res.status).toBe(401);
                expect(await res.json()).toEqual({ ok: false, message: "Unauthorized", fieldErrors: [] });
                expect(untouched(repo)).toBe(true);
                nothingExpired();
            },
        );

        it("refuses a signature made for another path", async () => {
            expect((await send({ signedPath: "/sections/site" })).status).toBe(401);
            expect(untouched(repo)).toBe(true);
        });
    });

    it("refuses a save whose body was changed after signing, and keeps the stored content", async () => {
        const signed = JSON.stringify({ data: fixtures.recipes, version: "0" });
        const res = await put(
            "recipes",
            { data: withSteak((s) => (s.story = "swapped in")), version: "0" },
            { signedBody: signed },
        );
        expect(res.status).toBe(401);
        expect(untouched(repo)).toBe(true);
        expect(await storedRecipes()).toEqual(fixtures.recipes);
        nothingExpired();
    });
});

describe("PUT /sections/:key", () => {
    it("saves steak's story, answers the new version with no warnings, and expires the tag at once", async () => {
        const res = await put("recipes", { data: withSteak((s) => (s.story = "from the api")), version: "0" });
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ ok: true, version: "1", warnings: [] });
        expect((await storedRecipes()).recipes[STEAK].story).toBe("from the api");
        expect((await repo.listRevisions("recipes"))[0].data).toEqual(fixtures.recipes);
        expect(revalidateTag).toHaveBeenCalledExactlyOnceWith("content:recipes", { expire: 0 });
        expect(updateTag).not.toHaveBeenCalled();
    });

    it("returns warnings from warnContent on an accepted save, which is still live", async () => {
        const warning = { path: `recipes.${STEAK}.photo.focus`, message: "Look at this." };
        vi.spyOn(consistency, "warnContent").mockReturnValue([warning]);
        const res = await put("recipes", { data: withSteak((s) => (s.story = "warned")), version: "0" });
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ ok: true, version: "1", warnings: [warning] });
        expect((await storedRecipes()).recipes[STEAK].story).toBe("warned");
        expect(revalidateTag).toHaveBeenCalledExactlyOnceWith("content:recipes", { expire: 0 });
    });

    it("refuses a save based on an old version with 409 and keeps the newer content", async () => {
        expect((await put("recipes", { data: withSteak((s) => (s.story = "first")), version: "0" })).status).toBe(200);
        vi.mocked(revalidateTag).mockClear();
        const res = await put("recipes", { data: withSteak((s) => (s.story = "second")), version: "0" });
        expect(res.status).toBe(409);
        expect(await res.json()).toMatchObject({
            ok: false,
            message: expect.stringMatching(/reload/),
            fieldErrors: [],
        });
        expect((await storedRecipes()).recipes[STEAK].story).toBe("first");
        nothingExpired();
    });

    it("refuses a recipe with no name with 422, flagging it, and stores nothing", async () => {
        const res = await put("recipes", { data: withSteak((s) => (s.name = "")), version: "0" });
        expect(res.status).toBe(422);
        const body = await res.json();
        expect(body).toMatchObject({ ok: false, message: expect.stringMatching(/Nothing was saved/) });
        expect(body.fieldErrors).toEqual([{ path: `recipes.${STEAK}.name`, message: "Required" }]);
        expect(body).not.toHaveProperty("reason");
        expect(body).not.toHaveProperty("warnings");
        expect(await storedRecipes()).toEqual(fixtures.recipes);
        nothingExpired();
    });

    it("refuses a focal point stored as a single number, flagging it", async () => {
        const recipes = structuredClone(fixtures.recipes);
        (recipes.recipes[MAPO].photo as Record<string, unknown>).focus = 42;
        const res = await put("recipes", { data: recipes, version: "0" });
        expect(res.status).toBe(422);
        expect((await res.json()).fieldErrors.map((e: { path: string }) => e.path)).toEqual([
            `recipes.${MAPO}.photo.focus`,
        ]);
        expect(await storedRecipes()).toEqual(fixtures.recipes);
    });

    it("stores a cleared focal point as no focal point", async () => {
        const recipes = structuredClone(fixtures.recipes);
        delete recipes.recipes[MAPO].photo.focus;
        expect((await put("recipes", { data: recipes, version: "0" })).status).toBe(200);
        expect((await storedRecipes()).recipes[MAPO].photo).not.toHaveProperty("focus");
    });

    it("stores ticked levels as the editor sends them, and an untagged line as []", async () => {
        const recipes = withSteak((s) => {
            s.ingredients.find((l) => l.id === "oil")!.levels = ["richness:normal", "richness:fat-ass"];
            s.ingredients.find((l) => l.id === "ribeye")!.levels = [];
        });
        expect((await put("recipes", { data: recipes, version: "0" })).status).toBe(200);
        const steak = (await storedRecipes()).recipes[STEAK];
        expect(steak.ingredients.find((l) => l.id === "oil")!.levels).toEqual(["richness:normal", "richness:fat-ass"]);
        expect(steak.ingredients.find((l) => l.id === "ribeye")!.levels).toEqual([]);
    });

    it("refuses a line whose tags repeat a value or name a level that doesn't exist, flagging its tags", async () => {
        for (const levels of [["richness:normal", "richness:normal"], ["richness:obscene"]]) {
            const res = await put("recipes", {
                data: withSteak((s) => (s.ingredients[0].levels = levels)),
                version: "0",
            });
            expect(res.status).toBe(422);
            expect((await res.json()).fieldErrors.map((e: { path: string }) => e.path)).toEqual([
                `recipes.${STEAK}.ingredients.0.levels`,
            ]);
        }
        expect(await storedRecipes()).toEqual(fixtures.recipes);
        nothingExpired();
    });

    it("refuses a scales save that drops Unhinged while mapo tofu uses it, naming mapo tofu", async () => {
        const scales = structuredClone(fixtures.scales);
        scales.scales[1].levels = scales.scales[1].levels.filter((l) => l.id !== "unhinged");
        const res = await put("scales", { data: scales, version: "0" });
        expect(res.status).toBe(422);
        const body = await res.json();
        expect(body.message).toMatch(/Heat: Unhinged is still used by Mapo tofu/);
        expect(body.fieldErrors).toEqual([{ path: "scales.1.levels", message: expect.stringMatching(/Mapo tofu/) }]);
        expect(await repo.get("scales")).toEqual(fixtures.scales);
        nothingExpired();
    });

    it("renames a level everywhere, and expires the scales tag", async () => {
        const scales = structuredClone(fixtures.scales);
        scales.scales[0].levels[2].name = "Unreasonable";
        const res = await put("scales", { data: scales, version: "0" });
        expect(res.status).toBe(200);
        expect(revalidateTag).toHaveBeenCalledExactlyOnceWith("content:scales", { expire: 0 });
    });

    it.each([
        ["not JSON", "{"],
        ["no version", JSON.stringify({ data: fixtures.recipes })],
        ["a numeric version", JSON.stringify({ data: fixtures.recipes, version: 0 })],
        ["no data", JSON.stringify({ version: "0" })],
    ])("refuses a body with %s with 422", async (_, raw) => {
        const res = await call(save, "/sections/recipes", { method: "PUT", params: { key: "recipes" }, body: raw });
        expect(res.status).toBe(422);
        expect(await storedRecipes()).toEqual(fixtures.recipes);
        nothingExpired();
    });

    it("creates a section that was never saved, from a save based on it being missing", async () => {
        const { site: _, ...rest } = fixtures;
        use(createFixturesRepository(rest));
        const res = await put("site", { data: fixtures.site, version: null });
        expect(res.status).toBe(200);
        expect(revalidateTag).toHaveBeenCalledExactlyOnceWith("content:site", { expire: 0 });
    });

    it("refuses with 503 on a deployment that can't save, and says why", async () => {
        vi.stubEnv("VERCEL", "1");
        const res = await put("recipes", { data: withSteak((s) => (s.story = "lost")), version: "0" });
        expect(res.status).toBe(503);
        expect(await res.json()).toEqual({ ok: false, message: READ_ONLY_MESSAGE, fieldErrors: [] });
        expect(await storedRecipes()).toEqual(fixtures.recipes);
        nothingExpired();
    });

    it("answers an unknown section with 404", async () => {
        const res = await put("drafts", { data: {}, version: null });
        expect(res.status).toBe(404);
        expect(untouched(repo)).toBe(true);
        nothingExpired();
    });
});

describe("POST /sections/:key/revisions/:id/restore", () => {
    /** Saves an edit of steak's story through the store, so the fixture recipes become a revision. */
    const edit = async () => {
        await repo.save(
            "recipes",
            withSteak((s) => (s.story = "edited")),
        );
        return (await repo.listRevisions("recipes"))[0];
    };

    it("restores a revision as a new save, keeps what it replaced, and expires the tag at once", async () => {
        const revision = await edit();
        const res = await restoreRevision("recipes", revision.id);
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ ok: true, version: expect.any(String), warnings: [] });
        expect(await storedRecipes()).toEqual(fixtures.recipes);
        expect(((await repo.listRevisions("recipes"))[0].data as Recipes).recipes[STEAK].story).toBe("edited");
        expect(revalidateTag).toHaveBeenCalledExactlyOnceWith("content:recipes", { expire: 0 });
        expect(updateTag).not.toHaveBeenCalled();
    });

    it("refuses a recipes revision that puts a recipe in a category since removed, and changes nothing", async () => {
        const categories = structuredClone(fixtures.categories);
        categories.categories.push({ slug: "potluck", name: "Potluck stuff.", short: "potluck", blurb: "bring it." });
        await repo.save("categories", categories);
        await repo.save(
            "recipes",
            withSteak((s) => s.alsoIn.push("potluck")),
        );
        await repo.save("recipes", fixtures.recipes);
        await repo.save("categories", fixtures.categories);
        const [old] = await repo.listRevisions("recipes");

        const res = await restoreRevision("recipes", old.id);
        expect(res.status).toBe(422);
        expect(await res.json()).toMatchObject({
            ok: false,
            message: expect.stringMatching(/can't be restored/),
            fieldErrors: [{ path: `recipes.${STEAK}.alsoIn`, message: expect.stringMatching(/potluck/) }],
        });
        expect(await storedRecipes()).toEqual(fixtures.recipes);
        nothingExpired();
    });

    it("won't restore another section's revision, a missing one, or a nonsense id", async () => {
        const revision = await edit();
        for (const [key, id] of [
            ["site", revision.id],
            ["recipes", 9999],
            ["recipes", "abc"],
            ["recipes", "1.5"],
            ["recipes", "99999999999999999999"],
        ] as const) {
            const res = await restoreRevision(key, id);
            expect(res.status).toBe(404);
            expect(await res.json()).toMatchObject({ ok: false });
        }
        expect((await storedRecipes()).recipes[STEAK].story).toBe("edited");
        nothingExpired();
    });

    it("refuses with 422 a revision that no longer fits the schema, and keeps the current content", async () => {
        await repo.save(
            "recipes",
            withSteak((s) => (s.name = "")),
        );
        await repo.save("recipes", fixtures.recipes);
        const [invalid] = await repo.listRevisions("recipes");
        const res = await restoreRevision("recipes", invalid.id);
        expect(res.status).toBe(422);
        expect(await res.json()).toMatchObject({ ok: false, message: expect.stringMatching(/schema/) });
        expect(await storedRecipes()).toEqual(fixtures.recipes);
        nothingExpired();
    });

    it("refuses with 503 on a deployment that can't save", async () => {
        const revision = await edit();
        vi.stubEnv("VERCEL", "1");
        const res = await restoreRevision("recipes", revision.id);
        expect(res.status).toBe(503);
        expect((await storedRecipes()).recipes[STEAK].story).toBe("edited");
        nothingExpired();
    });

    it("answers an unknown section with 404", async () => {
        expect((await restoreRevision("drafts", 1)).status).toBe(404);
        expect(untouched(repo)).toBe(true);
    });
});
