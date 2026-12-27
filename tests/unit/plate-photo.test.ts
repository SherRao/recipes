import { describe, expect, it } from "vitest";
import { dishesOf, resolvePlate, usableMeal, withPick, type Plate } from "@/content/meals";
import {
    closeSpots,
    INSET,
    INSET_GAP,
    placeInsets,
    plateSpots,
    SMALL_INSET,
    spotDistance,
    toPercent,
    type InsetSpot,
    type PlacedInset,
} from "@/content/plate-photo";
import { fixtures } from "@/content/seed";

/* The photo plate (add-meals design.md Decision 11) on Steak night's 1600×1067 photo. */

const { recipes } = fixtures.recipes;
const { scales } = fixtures.scales;
const meal = usableMeal(fixtures.meals.meals[0], recipes);
const dishes = dishesOf(meal, recipes);
const ASPECT = 1600 / 1067;
const RICE = "plain-steamed-rice";
const GOCHU = "gochujang-glaze";

const spots = (plate: Plate) => plateSpots(meal, plate, dishes, scales);
/** The insets of a plate's swapped spots, placed. */
const placed = (plate: Plate) =>
    placeInsets(
        spots(plate).filter((s) => s.inset),
        ASPECT,
    );
const overlapping = (a: PlacedInset, b: PlacedInset) =>
    Math.hypot(a.x - b.x, a.y - b.y) < a.diameter / 2 + b.diameter / 2 + INSET_GAP - 1e-9;
const insidePhoto = (p: PlacedInset, aspect: number) =>
    p.x - p.diameter / 2 >= -1e-9 &&
    p.x + p.diameter / 2 <= 1 + 1e-9 &&
    p.y - p.diameter / 2 >= -1e-9 &&
    p.y + p.diameter / 2 <= 1 / aspect + 1e-9;

describe("plateSpots", () => {
    it("gives default Steak night four spots and no insets", () => {
        const result = spots(resolvePlate(meal));
        expect(result.map((s) => [s.slot, s.x, s.y, s.inset])).toEqual([
            ["main", 30, 66, null],
            ["starch", 41, 18, null],
            ["veg", 73, 42, null],
            ["sauce", 20, 22, null],
        ]);
    });

    it("says what each spot opens: the steak's opens Richness, the fixed veg's nothing, the others their slot's menu", () => {
        expect(spots(resolvePlate(meal)).map((s) => [s.slot, s.opens])).toEqual([
            ["main", { kind: "scale", scale: "richness" }],
            ["starch", { kind: "slot" }],
            ["veg", null],
            ["sauce", { kind: "slot" }],
        ]);
    });

    it("adds one inset on the starch spot for rice, its photo cropped at its focal point (the centre if none)", () => {
        const result = spots(resolvePlate(meal, [RICE]));
        expect(result.filter((s) => s.inset).map((s) => [s.slot, s.recipe, s.inset])).toEqual([
            [
                "starch",
                RICE,
                { src: "/fixtures/rice.webp", alt: "A bowl of plain white steamed rice.", focus: { x: 50, y: 50 } },
            ],
        ]);
        expect(spots(resolvePlate(meal, [GOCHU])).find((s) => s.inset)?.inset?.focus).toEqual({ x: 52, y: 52 });
    });

    it("gives each spot its inset's size: 18% of the width for the sauce, 23% for the rest", () => {
        expect(spots(resolvePlate(meal)).map((s) => s.diameter)).toEqual([0.23, 0.23, 0.23, 0.18]);
    });

    it("leaves out a slot with no spot", () => {
        const m = structuredClone(meal);
        delete m.slots[3].spot;
        expect(plateSpots(m, resolvePlate(m, [GOCHU]), dishes, scales).map((s) => s.slot)).toEqual([
            "main",
            "starch",
            "veg",
        ]);
    });

    it("is the same at every level: it doesn't take levels at all, and a recipe has one photo", () => {
        expect(plateSpots.length).toBe(4);
        expect(spots(resolvePlate(meal, [RICE]))).toEqual(spots(resolvePlate(meal, [RICE])));
    });
});

describe("placeInsets", () => {
    it("keeps rice on its spot and moves the gochujang glaze aside with a leader, so they don't overlap", () => {
        const [rice, glaze] = placed(resolvePlate(meal, [RICE, GOCHU]));
        expect(rice.slot).toBe("starch");
        expect(toPercent(rice, ASPECT).x).toBeCloseTo(41);
        expect(toPercent(rice, ASPECT).y).toBeCloseTo(18);
        expect(rice.leader).toBe(false);
        expect(glaze.slot).toBe("sauce");
        expect(glaze.leader).toBe(true);
        expect([rice.diameter, glaze.diameter]).toEqual([INSET, SMALL_INSET]);
        expect(overlapping(rice, glaze)).toBe(false);
        expect([rice, glaze].every((p) => insidePhoto(p, ASPECT))).toBe(true);
        // Moved away from the rice (to its left), by the nearest candidate: a quarter of its diameter.
        expect(toPercent(glaze, ASPECT).x).toBeLessThan(20);
        expect(Math.hypot(glaze.x - 0.2, glaze.y - 0.22 / ASPECT)).toBeCloseTo(SMALL_INSET / 4);
    });

    it("places a single swap on its spot with no leader", () => {
        const [glaze] = placed(resolvePlate(meal, [GOCHU]));
        expect(toPercent(glaze, ASPECT).x).toBeCloseTo(20);
        expect(glaze.leader).toBe(false);
    });

    it("gives the same result whichever order the swaps were made in", () => {
        const sauceFirst = withPick(meal, withPick(meal, resolvePlate(meal), GOCHU), RICE);
        const starchFirst = withPick(meal, withPick(meal, resolvePlate(meal), RICE), GOCHU);
        expect(placed(sauceFirst)).toEqual(placed(starchFirst));
        expect(placed(sauceFirst)).toEqual(placed(resolvePlate(meal, [GOCHU, RICE])));
    });

    it("keeps an inset near the edge wholly inside the photo, nudged in without a leader if it's only a little", () => {
        const [corner] = placeInsets([{ slot: "a", x: 2, y: 98 }], ASPECT);
        expect(insidePhoto(corner, ASPECT)).toBe(true);
        expect(corner.x).toBeCloseTo(INSET / 2);
        expect(corner.y).toBeCloseTo(1 / ASPECT - INSET / 2);
        const [near] = placeInsets([{ slot: "a", x: 10, y: 50 }], ASPECT);
        expect(near.x).toBeCloseTo(INSET / 2);
        expect(near.leader).toBe(false);
    });

    it("returns the same positions every time for four swaps crowded on one spot, all inside the photo", () => {
        const crowded: InsetSpot[] = ["a", "b", "c", "d"].map((slot) => ({ slot, x: 50, y: 50 }));
        const first = placeInsets(crowded, ASPECT);
        expect(placeInsets(structuredClone(crowded), ASPECT)).toEqual(first);
        expect(first.map((p) => p.slot)).toEqual(["a", "b", "c", "d"]);
        expect(first.every((p) => insidePhoto(p, ASPECT))).toBe(true);
        expect(first[0].leader).toBe(false);
        // The second shares the first's centre (so it tries straight down first, which doesn't fit) and is moved off it.
        expect(overlapping(first[0], first[1])).toBe(false);
        expect(first[1].leader).toBe(true);
    });

    it("falls back to the least overlap when nothing is free, still inside the photo", () => {
        // A square photo packed far past what fits: nine insets on one spot.
        const packed = Array.from({ length: 9 }, (_, i) => ({ slot: `s${i}`, x: 50, y: 50 }));
        const result = placeInsets(packed, 1);
        expect(result).toHaveLength(9);
        expect(result.every((p) => insidePhoto(p, 1))).toBe(true);
        expect(placeInsets(packed, 1)).toEqual(result);
    });

    it("places in units of the photo's width, so the result is the same at any screen width", () => {
        const [rice] = placed(resolvePlate(meal, [RICE]));
        expect(rice.x).toBeCloseTo(0.41);
        expect(rice.y).toBeCloseTo(0.18 / ASPECT);
        expect(rice.diameter).toBe(INSET);
    });
});

describe("closeSpots", () => {
    it("finds Steak night's starch and sauce, about 21% of the width apart, and no other pair", () => {
        expect(spotDistance({ x: 41, y: 18 }, { x: 20, y: 22 }, ASPECT)).toBeCloseTo(0.2117, 3);
        expect(closeSpots(meal, ASPECT)).toEqual([{ slot: 3, earlier: 1 }]);
    });

    it("asks for both radii and the gap: 24% of the width, 21.5% with one small inset, 19% with two", () => {
        /** Whether two spots this far apart are too close. */
        const close = (apart: number, small: [boolean, boolean]) => {
            const m = structuredClone(meal);
            m.slots = [m.slots[1], m.slots[3]];
            m.slots.forEach((s, i) => {
                s.spot = { x: 20 + i * apart, y: 50 };
                s.smallInset = small[i];
            });
            return closeSpots(m, ASPECT).length === 1;
        };
        expect([close(23.9, [false, false]), close(24.1, [false, false])]).toEqual([true, false]);
        expect([close(21.4, [false, true]), close(21.6, [true, false])]).toEqual([true, false]);
        expect([close(18.9, [true, true]), close(19.1, [true, true])]).toEqual([true, false]);
    });

    it("finds none for spots far apart", () => {
        const m = structuredClone(meal);
        m.slots[3].spot = { x: 80, y: 85 };
        expect(closeSpots(m, ASPECT)).toEqual([]);
    });
});
