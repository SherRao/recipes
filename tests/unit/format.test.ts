import { describe, expect, it } from "vitest";
import { formatHours, formatMinutes, NBSP } from "@/content/format";

describe("formatMinutes", () => {
    it("keeps each number with its unit", () => {
        expect(formatMinutes(30)).toBe(`30${NBSP}min`);
        expect(formatMinutes(60)).toBe(`1${NBSP}hr`);
        expect(formatMinutes(75)).toBe(`1${NBSP}hr 15${NBSP}min`);
    });
});

describe("formatHours", () => {
    it("keeps the number with its unit", () => {
        expect(formatHours(1)).toBe(`1${NBSP}hour`);
        expect(formatHours(3)).toBe(`3${NBSP}hours`);
    });
});
