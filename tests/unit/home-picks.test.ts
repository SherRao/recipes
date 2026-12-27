import { cacheLife, cacheTag } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFixturesRepository, setRepository } from "@/content/repository";
import { fixtures } from "@/content/seed";
import type { Recipe } from "@/content/types";
import { getTodaysPicks, siteDate, todaysPicks } from "@/home/picks";

const { categories } = fixtures.categories;
const { recipes } = fixtures.recipes;
const slugs = (list: Recipe[]) => list.map((r) => r.slug);
const picks = (list: Recipe[], date: string) => slugs(todaysPicks(list, categories, date));
const days = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10));

/** `n` recipes, spread over the categories in uneven lots. */
const many = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
        ...recipes[0],
        slug: `dish-${i}`,
        category: categories[Math.floor(Math.sqrt(i)) % categories.length].slug,
    }));

describe("today's picks", () => {
    it("are the same all day, and different the next, for any number of recipes past one", () => {
        for (const list of [recipes, many(2), many(5), many(8), many(40)]) {
            for (const [i, date] of days.slice(0, -1).entries()) {
                expect(picks(list, date)).toEqual(picks(list, date));
                expect(picks(list, date)).not.toEqual(picks(list, days[i + 1]));
            }
        }
    });

    it("are at most eight, never one twice, and only recipes with a category", () => {
        for (const date of days) {
            const today = picks(recipes, date);
            expect(today).toHaveLength(7);
            expect(new Set(today).size).toBe(7);
            expect(today).not.toContain("plain-steamed-rice");
            const full = picks(many(40), date);
            expect(new Set(full).size).toBe(8);
        }
    });

    it("mix the categories", () => {
        for (const date of days) {
            const main = todaysPicks(many(40), categories, date).map((r) => r.category);
            expect(new Set(main).size).toBe(categories.length);
        }
    });

    it("get round to every recipe", () => {
        expect(new Set(days.flatMap((date) => picks(many(40), date))).size).toBe(40);
    });

    it("show fewer than eight, or none, once each", () => {
        expect(picks(many(5), days[0]).sort()).toEqual(slugs(many(5)).sort());
        expect(picks(many(1), days[0])).toEqual(["dish-0"]);
        expect(picks([], days[0])).toEqual([]);
        expect(
            picks(
                recipes.filter((r) => !r.category),
                days[0],
            ),
        ).toEqual([]);
    });
});

describe("the site's date", () => {
    it("turns over at midnight in Toronto, in winter and summer", () => {
        expect(siteDate(new Date("2026-12-26T04:59:00Z"))).toBe("2026-12-25");
        expect(siteDate(new Date("2026-12-26T05:01:00Z"))).toBe("2026-12-26");
        expect(siteDate(new Date("2026-07-02T03:59:00Z"))).toBe("2026-07-01");
        expect(siteDate(new Date("2026-07-02T04:01:00Z"))).toBe("2026-07-02");
    });
});

describe("the cached picks", () => {
    beforeEach(() => setRepository(createFixturesRepository()));
    afterEach(() => {
        setRepository(undefined);
        vi.useRealTimers();
    });

    it("follow the clock, are kept at most an hour, and expire with the content", async () => {
        vi.useFakeTimers({ now: new Date("2026-12-26T04:59:00Z") });
        expect(slugs(await getTodaysPicks())).toEqual(picks(recipes, "2026-12-25"));
        vi.setSystemTime(new Date("2026-12-26T05:01:00Z"));
        expect(slugs(await getTodaysPicks())).toEqual(picks(recipes, "2026-12-26"));
        expect(cacheLife).toHaveBeenCalledWith({ stale: 300, revalidate: 900, expire: 3600 });
        expect(cacheTag).toHaveBeenCalledWith("content:recipes", "content:categories");
    });
});
