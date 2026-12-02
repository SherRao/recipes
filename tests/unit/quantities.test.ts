import { describe, expect, it } from "vitest";
import { formatAmount, formatQuantity, ingredientText, scaleQuantity } from "@/content/quantities";

describe("scaleQuantity", () => {
    it("multiplies by the servings shown over the servings written", () => {
        expect(scaleQuantity(2, 2, 4)).toBe(4);
        expect(scaleQuantity(1, 2, 1)).toBe(0.5);
        expect(scaleQuantity(900, 4, 3)).toBe(675);
    });
});

describe("formatQuantity", () => {
    it.each([
        [4, "4"],
        [0.5, "½"],
        [1.333, "1⅓"],
        [0.37, "0.37"],
        [0.25, "¼"],
        [2.75, "2¾"],
        [0.125, "⅛"],
        [0.667, "⅔"],
        [1.99, "2"],
        [3.01, "3"],
        [1.1, "1.1"],
        [0.3333333, "⅓"],
        [12.5, "12½"],
    ])("%d reads %s", (n, text) => {
        expect(formatQuantity(n)).toBe(text);
    });
});

describe("ingredient lines", () => {
    it("2 tbsp oil for 2 is 4 tbsp at 4 servings", () => {
        expect(ingredientText({ quantity: 2, unit: "tbsp", item: "oil", note: "avocado or canola" }, 2, 4)).toBe(
            "4 tbsp oil, avocado or canola",
        );
    });

    it("a 2 to 3 range doubles to 4 to 6", () => {
        expect(formatAmount({ quantity: 2, quantityMax: 3 }, 2, 4)).toBe("4 to 6");
        expect(ingredientText({ quantity: 2, quantityMax: 3, unit: "cloves", item: "garlic" }, 2, 4)).toBe(
            "4 to 6 cloves garlic",
        );
    });

    it("1 cup halved is ½ cup", () => {
        expect(ingredientText({ quantity: 1, unit: "cup", item: "milk" }, 2, 1)).toBe("½ cup milk");
    });

    it("lines without a quantity are unchanged", () => {
        expect(formatAmount({}, 2, 8)).toBe("");
        expect(ingredientText({ item: "salt", note: "to taste" }, 2, 8)).toBe("salt, to taste");
    });

    it("keep the unit as written, with no conversion", () => {
        expect(ingredientText({ quantity: 400, unit: "g", item: "soft tofu" }, 2, 2)).toBe("400 g soft tofu");
    });
});
