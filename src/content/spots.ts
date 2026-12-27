import type { Meal, MealSlot, Point } from "./types";

/*
 * Measuring on a meal's photo (add-meals design.md Decision 11), in units of the photo's width so a measure holds at
 * every screen width. Kept apart from `plate-photo.ts` so the save checks can warn about spots without importing the
 * meal page's logic.
 */

/** An inset's diameter, as a fraction of the photo's width (the Hotspots prototype's size). */
export const INSET = 0.23;

/** The diameter of an inset in a slot marked as small, like a sauce's. */
export const SMALL_INSET = 0.18;

/** The diameter of a slot's inset. */
export const insetDiameter = (slot: Pick<MealSlot, "smallInset">) => (slot.smallInset ? SMALL_INSET : INSET);

/** The space kept between two insets, as a fraction of the photo's width. */
export const INSET_GAP = 0.01;

/** The proportions (width over height) assumed for a photo whose size can't be read. */
export const FALLBACK_ASPECT = 3 / 2;

/** A point in units of the photo's width, from percent across and down. */
export const fromPercent = (p: Point, aspect: number) => ({ x: p.x / 100, y: p.y / 100 / aspect });

/** A point in units of the photo's width as percent across and down the photo, for CSS. */
export const toPercent = (p: { x: number; y: number }, aspect: number): Point => ({
    x: p.x * 100,
    y: p.y * aspect * 100,
});

/** The distance between two points on the photo, in units of its width, from percent across and down. */
export const spotDistance = (a: Point, b: Point, aspect: number) => {
    const p = fromPercent(a, aspect);
    const q = fromPercent(b, aspect);
    return Math.hypot(p.x - q.x, p.y - q.y);
};

/** A pair of spots on one meal too close for both insets: if both dishes were swapped, the page would move one aside. */
export type CloseSpots = { slot: number; earlier: number };

/**
 * Every pair of a meal's spots closer together than their two insets' radii plus the gap, the page's own test for an
 * overlap (design.md Decision 11, A), measured on the photo in its own proportions, as the later slot's index and the
 * earlier one's, in slot order.
 */
export const closeSpots = (meal: Pick<Meal, "slots">, aspect: number): CloseSpots[] =>
    meal.slots.flatMap((slot, s) => {
        const spot = slot.spot;
        if (!spot) return [];
        return meal.slots.slice(0, s).flatMap((other, earlier) => {
            const room = (insetDiameter(slot) + insetDiameter(other)) / 2 + INSET_GAP;
            return other.spot && spotDistance(spot, other.spot, aspect) < room ? [{ slot: s, earlier }] : [];
        });
    });
