import { describe, expect, it } from "vitest";
import { loopLength, pointAt, topDish, turnsToward, type LoopBox } from "@/home/loop-path";

const WIDE: LoopBox = { width: 1100, height: 600, radius: 252 };
const CIRCLE: LoopBox = { width: 280, height: 280, radius: 140 };

describe.each([
    ["wide", WIDE],
    ["a circle", CIRCLE],
])("the loop's path, %s", (_, box) => {
    it("starts at the top centre and passes the middle of each side", () => {
        const { width, height } = box;
        const [x, y] = pointAt(0, box);
        expect([x, y]).toEqual([0, -height / 2]);
        const [rightX, rightY] = pointAt(0.25, box);
        expect(rightX).toBeCloseTo(width / 2);
        expect(rightY).toBeCloseTo(0);
        const [bottomX, bottomY] = pointAt(0.5, box);
        expect(bottomX).toBeCloseTo(0);
        expect(bottomY).toBeCloseTo(height / 2);
        const [leftX, leftY] = pointAt(-0.25, box);
        expect(leftX).toBeCloseTo(-width / 2);
        expect(leftY).toBeCloseTo(0);
    });

    it("covers equal distances in equal steps", () => {
        const step = loopLength(box) / 2000;
        for (let i = 0; i < 2000; i++) {
            const [[x, y], [nx, ny]] = [pointAt(i / 2000, box), pointAt((i + 1) / 2000, box)];
            expect(Math.hypot(nx - x, ny - y)).toBeCloseTo(step, 2);
        }
    });

    it("finds how far round a direction is", () => {
        for (const turns of [0.01, 0.13, 0.25, 0.4, 0.62, 0.875, 0.99])
            expect(turnsToward(...pointAt(turns, box), box)).toBeCloseTo(turns, 4);
    });
});

describe("the dish at the top", () => {
    it("is the first, then the one before it as the loop turns clockwise", () => {
        expect(topDish(0, 8)).toBe(0);
        expect(topDish(0.125, 8)).toBe(7);
        expect(topDish(0.05, 8)).toBe(0);
        expect(topDish(-0.25, 8)).toBe(2);
        expect(topDish(3.125, 8)).toBe(7);
        expect(topDish(0.4, 1)).toBe(0);
    });
});
