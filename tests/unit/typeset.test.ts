import { describe, expect, it } from "vitest";
import { fixtures } from "@/content/seed";
import { typeset } from "@/content/typeset";

describe("typeset", () => {
    it("curls apostrophes", () => {
        expect(typeset("Salads and stuff that doesn't involve any actual cooking cooking.")).toBe(
            "Salads and stuff that doesn’t involve any actual cooking cooking.",
        );
        expect(typeset("nobody's posting these. everybody's going back for seconds.")).toBe(
            "nobody’s posting these. everybody’s going back for seconds.",
        );
    });

    it("curls double quotes around a phrase", () => {
        expect(typeset('when someone says "just bring something" and i')).toBe(
            "when someone says “just bring something” and i",
        );
        expect(typeset('"quoted," she said.')).toBe("“quoted,” she said.");
        expect(typeset('("in brackets")')).toBe("(“in brackets”)");
    });

    it("curls single quotes around a phrase", () => {
        expect(typeset("the 'pixian' kind")).toBe("the ‘pixian’ kind");
        expect(typeset("'hi.'")).toBe("‘hi.’");
    });

    it("uses an apostrophe for a dropped letter or digits at the start of a word", () => {
        expect(typeset("rock 'n' roll")).toBe("rock ’n’ roll");
        expect(typeset("give 'em a stir")).toBe("give ’em a stir");
        expect(typeset("my '90s staple")).toBe("my ’90s staple");
        expect(typeset("the 90's")).toBe("the 90’s");
    });

    it("leaves feet and inches alone", () => {
        expect(typeset('a 12" cast iron')).toBe('a 12" cast iron');
        expect(typeset("a 5' table")).toBe("a 5' table");
        expect(typeset(`5'6" tall`)).toBe(`5'6" tall`);
        expect(typeset('a 10", or 12"')).toBe('a 10", or 12"');
        expect(typeset("cut into 1-inch cubes")).toBe("cut into 1-inch cubes");
    });

    it("closes a quote that ends in a number", () => {
        expect(typeset('set it to "4"')).toBe("set it to “4”");
    });

    it("turns three dots into an ellipsis, and leaves other runs of dots", () => {
        expect(typeset("wait for it...")).toBe("wait for it…");
        expect(typeset("so... yeah")).toBe("so… yeah");
        expect(typeset("one. two.. four....")).toBe("one. two.. four....");
    });

    it("keeps a number with its unit", () => {
        expect(typeset("about 8 oz each")).toBe("about 8 oz each");
        expect(typeset("1¼ inches thick")).toBe("1¼ inches thick");
        expect(typeset("Sear 3 minutes a side, rest 5 min.")).toBe("Sear 3 minutes a side, rest 5 min.");
        expect(typeset("400 g, 2 tbsp and 1 cup")).toBe("400 g, 2 tbsp and 1 cup");
        expect(typeset("bake at 400 °F")).toBe("bake at 400 °F");
    });

    it("leaves a number before an ordinary word alone", () => {
        expect(typeset("2 garlic cloves, 1 lemon, 3 goes")).toBe("2 garlic cloves, 1 lemon, 3 goes");
        expect(typeset("for 2 in the pan")).toBe("for 2 in the pan");
    });

    it("leaves text with nothing to change, or already curly, as it is", () => {
        expect(typeset("")).toBe("");
        expect(typeset("knife, bowl, done.")).toBe("knife, bowl, done.");
        expect(typeset("it’s “fine”…")).toBe("it’s “fine”…");
    });

    it("leaves no straight quotes in the seed's prose", () => {
        const prose = [
            ...fixtures.categories.categories.flatMap((c) => [c.name, c.blurb]),
            ...fixtures.recipes.recipes.flatMap((r) => [
                r.name,
                r.story,
                ...r.steps.map((s) => s.text),
                ...r.ingredients.flatMap((i) => [i.item, i.note ?? ""]),
            ]),
        ];
        for (const text of prose) expect(typeset(text)).not.toMatch(/['"]/);
    });
});
