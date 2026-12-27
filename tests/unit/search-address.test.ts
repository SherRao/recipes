import { describe, expect, it } from "vitest";
import { RESERVED_ADDRESS_WORDS } from "@/content/schema";
import { fixtures } from "@/content/seed";
import { ADDRESS_KEYS, chipsFor, decodeAddress, encodeAddress, searchHref, sentenceLead } from "@/search/address";
import { buildVocab, emptyFilters, type SearchFilters } from "@/search/filters";

const vocab = buildVocab(fixtures.categories.categories, fixtures.scales.scales);
const filters = (f: Partial<SearchFilters>): SearchFilters => ({ ...emptyFilters(), ...f });

/** Encodes, then decodes as the home page would. */
const roundTrip = (search: Parameters<typeof encodeAddress>[0]) =>
    decodeAddress(new URLSearchParams(encodeAddress(search)), vocab);

describe("search addresses", () => {
    it.each<[string, Partial<SearchFilters>]>([
        ["kind", { kind: "meal" }],
        ["categories", { categories: ["bougie", "crowd"] }],
        ["total time", { maxTotalMinutes: 30 }],
        ["hands-on time", { maxHandsOnMinutes: 20 }],
        ["$ only", { costMax: 1 }],
        ["$$ only", { costMin: 2, costMax: 2 }],
        ["$$$ only", { costMin: 3 }],
        ["$$ at least", { costMin: 2 }],
        ["ingredients to include", { include: ["instant ramen", "egg"] }],
        ["ingredients to exclude", { exclude: ["mushrooms"] }],
        ["serves at least", { minServes: 6 }],
        ["travels", { travelsHours: 1.5 }],
        ["levels", { levels: ["richness:fat-ass", "heat:spicy"] }],
        ["keywords", { keywords: ["steak", "night"] }],
    ])("round-trip %s", (_, f) => {
        expect(roundTrip({ q: "a request", via: "ai", filters: filters(f) })).toEqual({
            mode: "filters",
            q: "a request",
            via: "ai",
            filters: filters(f),
        });
    });

    it("cut a long request to 200 characters", () => {
        const long = "steak ".repeat(100);
        expect(decodeAddress(new URLSearchParams({ q: long }), vocab)).toEqual({
            mode: "request",
            q: long.slice(0, 200).trim(),
        });
        const filtered = decodeAddress(new URLSearchParams({ q: long, time: "30" }), vocab);
        expect(filtered.mode === "filters" && filtered.q?.length).toBeLessThanOrEqual(200);
    });

    it("round-trip every filter at once", () => {
        const all = filters({
            kind: "recipe",
            categories: ["instant"],
            maxTotalMinutes: 360,
            maxHandsOnMinutes: 45,
            costMax: 2,
            include: ["instant ramen"],
            exclude: ["butter"],
            minServes: 4,
            travelsHours: 2,
            levels: ["richness:healthy"],
            keywords: ["ramen"],
        });
        expect(roundTrip({ via: "kw", filters: all })).toEqual({
            mode: "filters",
            q: undefined,
            via: "kw",
            filters: all,
        });
    });

    it("write levels the way dish pages do", () => {
        expect(encodeAddress({ filters: filters({ levels: ["richness:fat-ass"] }) })).toBe("richness=fat-ass");
    });

    it("write the documented format", () => {
        expect(
            encodeAddress({
                q: "cheap ramen with egg",
                via: "kw",
                filters: filters({ costMax: 1, include: ["egg"], keywords: ["ramen"], maxTotalMinutes: 30 }),
            }),
        ).toBe("q=cheap+ramen+with+egg&via=kw&time=30&cost=1&has=egg&kw=ramen");
    });

    it("never use a dish page word for something else, and only reserved words as fixed keys", () => {
        expect(ADDRESS_KEYS).not.toContain("with");
        expect(ADDRESS_KEYS).not.toContain("serves");
        for (const key of ADDRESS_KEYS) expect(RESERVED_ADDRESS_WORDS).toContain(key);
    });

    it("ignore a cost of 7 and keep the rest", () => {
        const address = decodeAddress(new URLSearchParams("cost=7&time=30&cat=bougie"), vocab);
        expect(address).toEqual({
            mode: "filters",
            q: undefined,
            via: undefined,
            filters: filters({ maxTotalMinutes: 30, categories: ["bougie"] }),
        });
    });

    it("ignore other invalid values", () => {
        const address = decodeAddress(
            new URLSearchParams(
                "via=gpt&kind=dessert&cat=fancy&time=soon&feeds=-2&travels=2h&richness=extra&heat=mild",
            ),
            vocab,
        );
        expect(address).toEqual({
            mode: "filters",
            q: undefined,
            via: undefined,
            filters: filters({ levels: ["heat:mild"] }),
        });
    });

    it("read Next's searchParams object too", () => {
        expect(decodeAddress({ q: "steak", cat: ["bougie", "crowd"], time: "45" }, vocab)).toEqual({
            mode: "filters",
            q: "steak",
            via: undefined,
            filters: filters({ categories: ["bougie", "crowd"], maxTotalMinutes: 45 }),
        });
    });

    it("tell an idle page, a bare request and a filtered search apart", () => {
        expect(decodeAddress({}, vocab)).toEqual({ mode: "idle" });
        expect(decodeAddress({ q: "  " }, vocab)).toEqual({ mode: "idle" });
        expect(decodeAddress({ q: "steak" }, vocab)).toEqual({ mode: "request", q: "steak" });
        expect(decodeAddress({ q: "steak", via: "kw" }, vocab).mode).toBe("filters");
        expect(decodeAddress({ richness: "fat-ass" }, vocab).mode).toBe("filters");
        // Words that aren't search keys (like a dish page's servings) don't make it a search.
        expect(decodeAddress({ serves: "4" }, vocab)).toEqual({ mode: "idle" });
    });

    it("go back to / when nothing is set", () => {
        expect(searchHref({ filters: emptyFilters() })).toBe("/");
        expect(searchHref({ filters: filters({ maxTotalMinutes: 30 }) })).toBe("/?time=30");
    });
});

describe("chips", () => {
    const labels = (f: Partial<SearchFilters>) => chipsFor(filters(f), vocab).map((c) => c.label);

    it("say each filter in plain words", () => {
        expect(labels({ maxTotalMinutes: 30 })).toEqual(["under 30 min"]);
        expect(labels({ maxTotalMinutes: 360 })).toEqual(["under 6 hr"]);
        expect(labels({ maxTotalMinutes: 75 })).toEqual(["under 1 hr 15 min"]);
        expect(labels({ costMax: 1 })).toEqual(["$ only"]);
        expect(labels({ costMin: 3 })).toEqual(["$$$ only"]);
        expect(labels({ costMax: 2 })).toEqual(["$ to $$"]);
        expect(labels({ levels: ["richness:fat-ass"] })).toEqual(["Richness: Fat-ass"]);
        expect(labels({ kind: "meal" })).toEqual(["meals only"]);
        expect(labels({ categories: ["mid"] })).toEqual(["mid but slaps"]);
        expect(labels({ include: ["instant ramen"], exclude: ["mushrooms"] })).toEqual([
            "with instant ramen",
            "no mushrooms",
        ]);
        expect(labels({ minServes: 6, travelsHours: 2 })).toEqual(["feeds 6+", "travels 2 hr"]);
        expect(labels({ maxHandsOnMinutes: 20 })).toEqual(["hands-on under 20 min"]);
        expect(labels({ keywords: ["steak"] })).toEqual(["steak"]);
    });

    it("read as part of the answer's sentence", () => {
        const sentence = (f: Partial<SearchFilters>) => {
            const chips = chipsFor(filters(f), vocab);
            return `${sentenceLead(chips)} ${chips.map((c) => c.phrase).join(", ")}`;
        };
        expect(sentence({ categories: ["bougie"], maxTotalMinutes: 30 })).toBe("looking for bougie, under 30 min");
        expect(sentence({ maxTotalMinutes: 30 })).toBe("looking for something under 30 min");
        expect(sentence({ costMax: 1 })).toBe("looking for something $ only");
        expect(sentence({ include: ["rice"] })).toBe("looking for something with rice");
        expect(sentence({ minServes: 6 })).toBe("looking for something that feeds 6+");
        expect(sentence({ kind: "meal", travelsHours: 2 })).toBe("looking for meals, travels 2 hr");
        expect(sentence({ levels: ["richness:fat-ass"], keywords: ["steak"] })).toBe("looking for fat-ass, “steak”");
    });

    it("come in a fixed order", () => {
        expect(labels({ keywords: ["steak"], maxTotalMinutes: 45, levels: ["richness:fat-ass"] })).toEqual([
            "Richness: Fat-ass",
            "under 45 min",
            "steak",
        ]);
    });

    it("each know the filters left without them", () => {
        const f = filters({ categories: ["bougie"], maxTotalMinutes: 30, costMax: 1 });
        const [bougie, time, cost] = chipsFor(f, vocab);
        expect(bougie.without).toEqual(filters({ maxTotalMinutes: 30, costMax: 1 }));
        expect(time.without).toEqual(filters({ categories: ["bougie"], costMax: 1 }));
        expect(cost.without).toEqual(filters({ categories: ["bougie"], maxTotalMinutes: 30 }));
        expect(new Set(chipsFor(f, vocab).map((c) => c.id)).size).toBe(3);
    });
});
