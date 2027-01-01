import { describe, expect, it } from "vitest";
import { fill, plural } from "@/content/template";

describe("fill", () => {
    it("fills each named placeholder", () => {
        expect(fill("{a} and {b}, {a}", { a: "rice", b: 2 })).toBe("rice and 2, rice");
    });

    it("leaves values and other text as they are", () => {
        expect(fill("%s · {name}", { name: "$& {name}" })).toBe("%s · $& {name}");
    });

    it("throws on a placeholder with no value", () => {
        expect(() => fill("hi {name}", {})).toThrow("{name}");
    });
});

describe("plural", () => {
    const forms = { one: "match", other: "matches" };

    it("takes `one` for exactly one, `other` otherwise", () => {
        expect([0, 1, 2].map((n) => plural(n, forms))).toEqual(["matches", "match", "matches"]);
    });
});
