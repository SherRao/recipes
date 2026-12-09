import { describe, expect, it } from "vitest";
import { MAX_REQUEST, normalizeRequest, normalizeText } from "@/search/normalize";

describe("normalizeRequest", () => {
    it("reads two spellings of one request alike", () => {
        expect(normalizeRequest("Bougie recipes in 30 mins!")).toBe(normalizeRequest("bougie recipes in 30 mins"));
        expect(normalizeRequest("Bougie recipes in 30 mins!")).toBe("bougie recipes in 30 mins");
    });

    it("folds case, accents and spaces", () => {
        expect(normalizeRequest("  CRÈME   brûlée\n for\t4 ")).toBe("creme brulee for 4");
        expect(normalizeRequest("ｆａｔ-ass steak")).toBe("fat-ass steak");
    });

    it("drops trailing punctuation but keeps it inside the request", () => {
        expect(normalizeRequest("cheap AND fancy?!...")).toBe("cheap and fancy");
        expect(normalizeRequest("$$ fat-ass steak")).toBe("$$ fat-ass steak");
        expect(normalizeRequest("i’d make that")).toBe("i'd make that");
    });

    it("uses only the first 200 characters", () => {
        const long = "steak ".repeat(60);
        expect(long.length).toBeGreaterThan(MAX_REQUEST);
        expect(normalizeRequest(long).length).toBeLessThanOrEqual(MAX_REQUEST);
        expect(normalizeRequest(`${"a".repeat(MAX_REQUEST)}b`)).toBe("a".repeat(MAX_REQUEST));
    });

    it("reads blank as empty", () => {
        expect(normalizeRequest("  ?! ")).toBe("");
    });
});

describe("normalizeText", () => {
    it("turns punctuation into spaces except inside numbers", () => {
        expect(normalizeText("Fat-ass")).toBe("fat ass");
        expect(normalizeText("Instant ramen noodles, 1 pack")).toBe("instant ramen noodles 1 pack");
        expect(normalizeText("1.5 cups of 2% milk")).toBe("1.5 cups of 2 milk");
        expect(normalizeText("Shin ramyun, but fancy")).toBe("shin ramyun but fancy");
        expect(normalizeText("Jalapeño")).toBe("jalapeno");
    });
});
