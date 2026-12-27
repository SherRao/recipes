import { expect, test } from "@playwright/test";
import { sign, type RevisionsPage, type SectionRead } from "../../../src/lib/admin-contract";
import { typeset } from "../../../src/content/typeset";
import type { Recipe, Site } from "../../../src/content/types";
import { callApi, TEST_API_ENV } from "./content-api";

type Recipes = { recipes: Recipe[] };
const STEAK = "/recipes/pan-seared-steak";

test("a signed save of steak's story through the content API shows on the next page load", async ({
    page,
    request,
    baseURL,
}) => {
    const api = (method: "GET" | "PUT" | "POST", path: string, opts?: { body?: unknown; secret?: string | null }) =>
        callApi(request, baseURL!, method, path, opts);

    expect((await api("GET", "/sections/recipes", { secret: null })).status()).toBe(401);
    expect((await api("GET", "/sections/recipes", { secret: "not-the-secret" })).status()).toBe(401);

    const read = await api("GET", "/sections/recipes");
    expect(read.status()).toBe(200);
    const { data, version } = (await read.json()) as SectionRead & { data: Recipes };
    const steak = data.recipes.find((r) => r.slug === "pan-seared-steak")!;
    const before = steak.story;
    // The API returns the story as typed ("that's"); the page shows it typeset ("that’s").
    expect(before).toContain("that's");
    const shown = typeset(before.split("\n")[0]);
    const story = `a story from the content api, ${Date.now()}.`;

    await page.goto(STEAK);
    await expect(page.getByText(shown)).toBeVisible();

    const edited = { recipes: data.recipes.map((r) => (r === steak ? { ...r, story } : r)) };
    const saved = await api("PUT", "/sections/recipes", { body: { data: edited, version } });
    expect(saved.status()).toBe(200);
    expect(await saved.json()).toEqual({ ok: true, version: expect.any(String), warnings: [] });

    await page.goto(STEAK);
    await expect(page.getByText(story)).toBeVisible();

    // The same save again is based on a version that's no longer current.
    expect((await api("PUT", "/sections/recipes", { body: { data, version } })).status()).toBe(409);

    // Restoring the version the save replaced brings the old story back, on the next page load too.
    const history = (await (await api("GET", "/sections/recipes/revisions?limit=1")).json()) as RevisionsPage;
    const restored = await api("POST", `/sections/recipes/revisions/${history.revisions[0].id}/restore`);
    expect(restored.status()).toBe(200);

    await page.goto(STEAK);
    await expect(page.getByText(shown)).toBeVisible();
    await expect(page.getByText(story)).toHaveCount(0);
});

test("the home page's words, saved through the content API, show on the next page load", async ({
    page,
    request,
    baseURL,
}) => {
    const api = (method: "GET" | "PUT", path: string, body?: unknown) =>
        callApi(request, baseURL!, method, path, { body });
    const { data, version } = (await (await api("GET", "/sections/site")).json()) as SectionRead & { data: Site };
    await page.goto("/");
    await expect(page.locator(".big")).toHaveCount(3);

    const story = `it's a new story, ${Date.now()}.\n\nwith two paragraphs.`;
    const edited = { ...data, headline: "what's for dinner?", lede: "it's all here.", story, asks: ["mash"] };
    const saved = await api("PUT", "/sections/site", { data: edited, version });
    expect(saved.status()).toBe(200);
    const { version: next } = (await saved.json()) as { version: string };
    try {
        await page.goto("/");
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("what’s for dinner?");
        await expect(page.locator(".lede")).toContainText("it’s all here.");
        await expect(page.locator(".big")).toHaveText(story.split("\n\n").map(typeset));
        await expect(page.locator(".try").getByRole("link")).toHaveText(["mash"]);
        await expect(page.getByRole("search").getByRole("textbox")).toHaveAttribute("placeholder", "mash");
    } finally {
        expect((await api("PUT", "/sections/site", { data, version: next })).status()).toBe(200);
    }
});

test("a photo uploaded through the signed content API is served by the site", async ({ request, baseURL }) => {
    const form = new FormData();
    // A 1×1 GIF.
    const gif = Buffer.from("R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==", "base64");
    form.set("kind", "photo");
    form.set("file", new File([gif], "dot.gif", { type: "image/gif" }));
    // Signed over the exact bytes sent, as the admin app forwards a multipart body.
    const encoded = new Request(baseURL!, { method: "POST", body: form });
    const body = Buffer.from(await encoded.arrayBuffer());
    const url = new URL("/api/admin/v1/uploads", baseURL).href;
    const contentType = encoded.headers.get("Content-Type")!;

    const unsigned = await request.post(url, { headers: { "Content-Type": contentType }, data: body });
    expect(unsigned.status()).toBe(401);

    const res = await request.post(url, {
        headers: {
            ...sign({ secret: TEST_API_ENV.ADMIN_API_SECRETS, method: "POST", url, body: new Uint8Array(body) }),
            "Content-Type": contentType,
        },
        data: body,
    });
    expect(res.status()).toBe(200);
    const { url: uploaded } = (await res.json()) as { url: string };
    expect(uploaded).toMatch(/^\/uploads\/photos\/[0-9a-f-]{36}\.gif$/);

    const served = await request.get(uploaded);
    expect(served.status()).toBe(200);
    expect(served.headers()["content-type"]).toBe("image/gif");
    expect(Buffer.from(await served.body())).toEqual(gif);
});

test("a level renamed through the content API shows on the next load of every dish page using it", async ({
    page,
    request,
    baseURL,
}) => {
    const api = (method: "GET" | "PUT", path: string, body?: unknown) =>
        callApi(request, baseURL!, method, path, { body });
    type Scales = { scales: { id: string; levels: { id: string; name: string }[] }[] };
    const { data, version } = (await (await api("GET", "/sections/scales")).json()) as SectionRead & { data: Scales };
    const renamed = structuredClone(data);
    renamed.scales[0].levels.find((l) => l.id === "fat-ass")!.name = "Unreasonable";
    const saved = await api("PUT", "/sections/scales", { data: renamed, version });
    expect(saved.status()).toBe(200);
    const { version: next } = (await saved.json()) as { version: string };

    try {
        for (const [path, sentence] of [
            ["/recipes/pan-seared-steak?richness=fat-ass", "Pan-seared steak, unreasonable, for 2."],
            ["/recipes/mapo-tofu?richness=fat-ass", "Mapo tofu, unreasonable and mild, for 2."],
        ]) {
            await page.goto(path);
            await expect(page.getByRole("heading", { level: 1 })).toHaveText(sentence);
        }
        await page.getByRole("heading", { level: 1 }).getByRole("button", { name: "unreasonable" }).click();
        await expect(page.getByRole("menu", { name: "Richness" }).getByRole("menuitemradio")).toContainText([
            "Healthy",
            "Normal",
            "Unreasonable",
        ]);
    } finally {
        expect((await api("PUT", "/sections/scales", { data, version: next })).status()).toBe(200);
    }
});

test("very long names and words from the content API never make a page scroll sideways", async ({
    page,
    request,
    baseURL,
}) => {
    const api = (method: "GET" | "PUT", path: string, body?: unknown) =>
        callApi(request, baseURL!, method, path, { body });
    const LONG = "grandmothersichuanpeppercornnumbingspicysauceversion";
    type Named = { slug?: string; id?: string; name: string; short?: string };
    type Categories = { categories: Named[] };
    type Scales = { scales: { id: string; levels: Named[] }[] };
    type Recipes = { recipes: (Named & { ingredients: { unit?: string; note?: string }[] })[] };
    const edits: [string, (d: never) => void][] = [
        [
            "categories",
            (d: Categories) => {
                const mid = d.categories.find((c) => c.slug === "mid")!;
                mid.name = `Foods that are mid but slap, ${LONG}.`;
                mid.short = "midbutslapsreallyreally1";
            },
        ],
        [
            "scales",
            (d: Scales) => {
                d.scales[0].levels.find((l) => l.id === "fat-ass")!.name = "Fatassbutterbombextraordinaire";
            },
        ],
        [
            "recipes",
            (d: Recipes) => {
                const mapo = d.recipes.find((r) => r.slug === "mapo-tofu")!;
                mapo.name = `Mapo tofu, the ${LONG} one`;
                mapo.ingredients[0].unit = "tablespoonfulsish";
                mapo.ingredients[0].note = LONG;
            },
        ],
    ];
    const restore: [string, unknown, string][] = [];
    try {
        for (const [key, edit] of edits) {
            const { data, version } = (await (await api("GET", `/sections/${key}`)).json()) as SectionRead;
            const changed = structuredClone(data);
            edit(changed as never);
            const saved = await api("PUT", `/sections/${key}`, { data: changed, version });
            expect(saved.status()).toBe(200);
            restore.unshift([key, data, ((await saved.json()) as { version: string }).version]);
        }
        const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        for (const width of [390, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            await page.goto("/");
            expect(await sideways()).toBe(0);
            for (const path of ["/recipes", "/categories/mid"]) {
                await page.goto(path);
                await expect(page.getByText(LONG).first()).toBeVisible();
                expect(await sideways()).toBe(0);
            }
            await page.goto("/recipes/mapo-tofu?richness=fat-ass");
            const title = page.getByRole("heading", { level: 1 });
            await title.getByRole("button", { name: "fatassbutterbombextraordinaire" }).click();
            await expect(page.getByRole("menu", { name: "Richness" })).toBeVisible();
            expect(await sideways()).toBe(0);
            await page.keyboard.press("Escape");
            await page.locator(".steps").scrollIntoViewIfNeeded();
            await page.mouse.wheel(0, 300);
            await expect(page.getByRole("region", { name: "This version" })).toBeVisible();
            expect(await sideways()).toBe(0);
        }
    } finally {
        for (const [key, data, version] of restore) {
            expect((await api("PUT", `/sections/${key}`, { data, version })).status()).toBe(200);
        }
    }
});
