import { describe, expect, it } from "vitest";
import { scalesOf } from "@/content/scales";
import { fixtures } from "@/content/seed";
import { titleParts, titleText } from "@/content/title";

const scales = fixtures.scales.scales;
const recipe = (slug: string) => fixtures.recipes.recipes.find((r) => r.slug === slug)!;
const title = (slug: string, chosen: Record<string, string>, serves: number, from = scales) => {
    const r = recipe(slug);
    return titleText(titleParts(r.name, scalesOf(r, from), chosen, serves));
};

describe("titleParts", () => {
    it("names mapo tofu at its defaults", () => {
        expect(title("mapo-tofu", { richness: "normal", heat: "mild" }, 2)).toBe("Mapo tofu, normal and mild, for 2.");
    });

    it("names mapo tofu at Fat-ass and Unhinged for 4", () => {
        expect(title("mapo-tofu", { richness: "fat-ass", heat: "unhinged" }, 4)).toBe(
            "Mapo tofu, fat-ass and unhinged, for 4.",
        );
    });

    it("names one scale", () => {
        expect(title("pan-seared-steak", { richness: "fat-ass" }, 4)).toBe("Pan-seared steak, fat-ass, for 4.");
    });

    it("reads plainly with no scales", () => {
        expect(title("plain-steamed-rice", {}, 2)).toBe("Plain steamed rice, for 2.");
    });

    it("joins three scales as a, b and c", () => {
        const three = [
            ...scales,
            {
                id: "texture",
                name: "Texture",
                levels: [
                    { id: "crispy", name: "Crispy", default: true },
                    { id: "soft", name: "Soft", default: false },
                ],
            },
        ];
        expect(
            titleText(titleParts("Fries", three, { richness: "healthy", heat: "spicy", texture: "crispy" }, 3)),
        ).toBe("Fries, healthy, spicy and crispy, for 3.");
    });

    it("shows a renamed level's new name", () => {
        const renamed = structuredClone(scales);
        renamed[0].levels[2].name = "Unreasonable";
        expect(title("pan-seared-steak", { richness: "fat-ass" }, 2, renamed)).toBe(
            "Pan-seared steak, unreasonable, for 2.",
        );
    });

    it("marks the level words and the servings as controls", () => {
        const r = recipe("mapo-tofu");
        const controls = titleParts(r.name, scalesOf(r, scales), { richness: "normal", heat: "mild" }, 2).filter(
            (p) => p.kind !== "text",
        );
        expect(controls).toEqual([
            { kind: "level", text: "normal", scale: "richness", level: "normal" },
            { kind: "level", text: "mild", scale: "heat", level: "mild" },
            { kind: "serves", text: "2" },
        ]);
    });
});
