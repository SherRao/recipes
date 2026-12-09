import type { Meal, Point } from "./types";

/*
 * Measuring on a meal's photo (add-meals design.md Decision 11), in units of the photo's width so a measure holds at
 * every screen width. Kept apart from `plate-photo.ts` so the save checks can warn about spots without importing the
 * meal page's logic.
 */

/** An inset's diameter, as a fraction of the photo's width (the Hotspots prototype's size). */
export const INSET = 0.23;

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

/** A pair of spots on one meal closer than an inset: both insets would overlap if both dishes were swapped. */
export type CloseSpots = { slot: number; earlier: number };

/**
 * Every pair of a meal's spots closer together than an inset's width (design.md Decision 11, A), measured on the photo
 * in its own proportions, as the later slot's index and the earlier one's, in slot order.
 */
export const closeSpots = (meal: Pick<Meal, "slots">, aspect: number): CloseSpots[] =>
    meal.slots.flatMap((slot, s) => {
        const spot = slot.spot;
        if (!spot) return [];
        return meal.slots
            .slice(0, s)
            .flatMap((other, earlier) =>
                other.spot && spotDistance(spot, other.spot, aspect) < INSET ? [{ slot: s, earlier }] : [],
            );
    });
