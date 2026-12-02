import { describe, expect, it } from "vitest";
import { fixtures } from "@/content/seed";
import { readVersion, servingsRange, versionAnnouncement, writeVersion } from "@/content/version";

const [richness, heat] = fixtures.scales.scales;

describe("readVersion", () => {
    it("opens at the defaults and the recipe's servings", () => {
        expect(readVersion("", [richness, heat], 2)).toEqual({
            chosen: { richness: "normal", heat: "mild" },
            serves: 2,
        });
    });

    it("reads the levels and servings an address asks for", () => {
        expect(readVersion("?richness=fat-ass&serves=4", [richness], 2)).toEqual({
            chosen: { richness: "fat-ass" },
            serves: 4,
        });
    });

    it("falls back to the defaults for anything unknown or invalid", () => {
        for (const search of [
            "?richness=obscene&serves=9",
            "?richness=&serves=0",
            "?serves=2.5",
            "?serves=-1",
            "?heat=spicy",
        ]) {
            expect(readVersion(search, [richness], 2), search).toEqual({ chosen: { richness: "normal" }, serves: 2 });
        }
    });
});

describe("writeVersion", () => {
    it("writes only what differs from the defaults, and keeps other parameters", () => {
        const version = { chosen: { richness: "fat-ass", heat: "mild" }, serves: 4 };
        expect(writeVersion("", [richness, heat], 2, version)).toBe("?richness=fat-ass&serves=4");
        expect(writeVersion("?with=rice&richness=healthy", [richness, heat], 2, version)).toBe(
            "?with=rice&richness=fat-ass&serves=4",
        );
        expect(
            writeVersion("?richness=fat-ass&serves=4", [richness, heat], 2, {
                chosen: { richness: "normal", heat: "mild" },
                serves: 2,
            }),
        ).toBe("");
    });

    it("round-trips through readVersion", () => {
        const version = { chosen: { richness: "healthy", heat: "unhinged" }, serves: 7 };
        expect(readVersion(writeVersion("", [richness, heat], 2, version), [richness, heat], 2)).toEqual(version);
    });
});

describe("servings and announcements", () => {
    it("offers 1 to four times the servings", () => {
        expect(servingsRange(2)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    });

    it("names the version shown", () => {
        expect(versionAnnouncement([richness], { chosen: { richness: "fat-ass" }, serves: 2 })).toBe(
            "Showing Fat-ass, 2 servings.",
        );
        expect(
            versionAnnouncement([richness, heat], { chosen: { richness: "normal", heat: "unhinged" }, serves: 1 }),
        ).toBe("Showing Normal and Unhinged, 1 serving.");
        expect(versionAnnouncement([], { chosen: {}, serves: 3 })).toBe("Showing 3 servings.");
    });
});
