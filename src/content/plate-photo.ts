import { defaultOption, type Dishes, type Plate } from "./meals";
import { scalesOf } from "./scales";
import type { Meal, Point, Scale } from "./types";

/*
 * The meal's photo is the plate (add-meals design.md Decision 11): a spot per slot, and a round inset of the picked
 * recipe's photo on the spot of each slot whose pick isn't its default. Pure, so the page and the tests share it.
 * Positions are in units of the photo's width, so the same plate looks the same at every screen width.
 */

/** An inset's diameter, as a fraction of the photo's width (the Hotspots prototype's size). */
export const INSET = 0.23;

/** The space kept between two insets, as a fraction of the photo's width. */
export const INSET_GAP = 0.01;

/** The proportions (width over height) assumed for a photo whose size can't be read. */
export const FALLBACK_ASPECT = 3 / 2;

/** The centre of the photo's focal point when a recipe doesn't give one. */
const CENTRE: Point = { x: 50, y: 50 };

/** What a spot opens: its slot's menu, the first scale its fixed dish uses, or nothing (a plain marker). */
export type SpotOpens = { kind: "slot" } | { kind: "scale"; scale: string } | null;

/** One spot on the meal's photo. */
export type PlateSpot = {
    slot: string;
    /** The slot's name, like "Starch". */
    name: string;
    /** Percent across and down the photo. */
    x: number;
    y: number;
    /** The recipe picked in this slot. */
    recipe: string;
    opens: SpotOpens;
    /** The picked recipe's photo, cropped at its focal point, when the pick isn't the slot's default. */
    inset: { src: string; alt: string; focus: Point } | null;
};

/**
 * The spots for a plate: one per slot with a spot, in slot order. A slot with alternatives opens its menu; a fixed
 * slot opens the first scale its dish uses, or nothing if it uses none. Levels play no part: one photo per recipe.
 */
export const plateSpots = (meal: Meal, plate: Plate, dishes: Dishes, scales: Scale[]): PlateSpot[] =>
    meal.slots.flatMap((slot): PlateSpot[] => {
        if (!slot.spot) return [];
        const recipe = dishes.get(plate[slot.id]);
        if (!recipe) return [];
        const firstScale = scalesOf(recipe, scales)[0];
        const opens: SpotOpens =
            slot.options.length > 1 ? { kind: "slot" } : firstScale ? { kind: "scale", scale: firstScale.id } : null;
        const swapped = recipe.slug !== defaultOption(slot).recipe;
        return [
            {
                slot: slot.id,
                name: slot.name,
                x: slot.spot.x,
                y: slot.spot.y,
                recipe: recipe.slug,
                opens,
                inset: swapped
                    ? { src: recipe.photo.src, alt: recipe.photo.alt, focus: recipe.photo.focus ?? CENTRE }
                    : null,
            },
        ];
    });

/** An inset to place: its slot, its spot in percent of the photo, and its diameter as a fraction of the width. */
export type InsetSpot = { slot: string; x: number; y: number; diameter?: number };

/** A placed inset: its centre in units of the photo's width (down included), its diameter, and whether it has moved
 * far enough from its spot to need a leader line back to it. */
export type PlacedInset = { slot: string; x: number; y: number; diameter: number; leader: boolean };

/** A point in units of the photo's width, from percent across and down. */
export const fromPercent = (p: Point, aspect: number) => ({ x: p.x / 100, y: p.y / 100 / aspect });

/** A placed inset's centre as percent across and down the photo, for CSS. */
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

const EPSILON = 1e-9;

/** The 12 directions tried at each distance: away first, then alternating clockwise and counter-clockwise. */
const TURNS = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6].map((n) => (n * Math.PI) / 6);

/** How many quarter diameters out the candidates go: ¼, ½, ¾ … up to 2 diameters. */
const STEPS = 8;

/**
 * Places the current insets so none overlaps another and each sits wholly inside the photo (design.md Decision 11,
 * B). `insets` come in slot order; `aspect` is the photo's width over its height. Each starts centred on its spot,
 * moved inward just enough to fit. One that would overlap an inset already placed (centres closer than their radii
 * plus a 1% gap) moves to the first free candidate: at ¼, ½, ¾ … up to 2 diameters from its spot, and at each
 * distance 12 directions 30° apart, starting away from the first placed inset it overlaps (straight down if they
 * share a centre) and alternating clockwise and counter-clockwise. If none is free, the one with the least total
 * overlap wins, the earlier on ties. The result depends only on the insets, their spots and the aspect.
 *
 * An inset ends up with a leader line when it sits at least a quarter of its diameter from its spot: every moved-aside
 * inset (the nearest candidate is exactly a quarter out), but not one only nudged in from the photo's edge.
 */
export const placeInsets = (insets: InsetSpot[], aspect: number): PlacedInset[] => {
    const height = 1 / aspect;
    const placed: PlacedInset[] = [];
    const inside = (x: number, y: number, r: number) =>
        x - r >= -EPSILON && x + r <= 1 + EPSILON && y - r >= -EPSILON && y + r <= height + EPSILON;
    const clamp = (x: number, y: number, r: number) => ({
        x: Math.min(Math.max(x, r), Math.max(r, 1 - r)),
        y: Math.min(Math.max(y, r), Math.max(r, height - r)),
    });
    /** How far an inset at (x, y) would reach into each placed one, past the gap: 0 for none. */
    const overlaps = (x: number, y: number, r: number) =>
        placed.map((p) => Math.max(0, r + p.diameter / 2 + INSET_GAP - Math.hypot(x - p.x, y - p.y)));

    for (const inset of insets) {
        const diameter = inset.diameter ?? INSET;
        const r = diameter / 2;
        const spot = fromPercent(inset, aspect);
        let at = clamp(spot.x, spot.y, r);
        const first = overlaps(at.x, at.y, r).findIndex((o) => o > EPSILON);
        if (first !== -1) {
            const other = placed[first];
            const same = Math.hypot(spot.x - other.x, spot.y - other.y) < EPSILON;
            const away = same ? Math.PI / 2 : Math.atan2(spot.y - other.y, spot.x - other.x);
            const candidates = Array.from({ length: STEPS }, (_, k) => ((k + 1) * diameter) / 4).flatMap((d) =>
                TURNS.map((turn) => ({
                    x: spot.x + d * Math.cos(away + turn),
                    y: spot.y + d * Math.sin(away + turn),
                })),
            );
            const free = candidates.find(
                (c) => inside(c.x, c.y, r) && overlaps(c.x, c.y, r).every((o) => o <= EPSILON),
            );
            if (free) at = free;
            else {
                // None free: the least total overlap, kept inside the photo, the earlier on ties.
                let best = Infinity;
                for (const c of candidates.map((c) => clamp(c.x, c.y, r))) {
                    const total = overlaps(c.x, c.y, r).reduce((a, b) => a + b, 0);
                    if (total < best - EPSILON) {
                        best = total;
                        at = c;
                    }
                }
            }
        }
        const moved = Math.hypot(at.x - spot.x, at.y - spot.y);
        placed.push({ slot: inset.slot, x: at.x, y: at.y, diameter, leader: moved >= diameter / 4 - EPSILON });
    }
    return placed;
};

/** A pair of spots on one meal closer than an inset: both insets would overlap if both dishes were swapped. */
export type CloseSpots = { slot: number; earlier: number };

/**
 * Every pair of a meal's spots closer together than an inset's width (design.md Decision 11, A), measured on the photo
 * in its own proportions, as the later slot's index and the earlier one's, in slot order.
 */
export const closeSpots = (meal: Meal, aspect: number): CloseSpots[] =>
    meal.slots.flatMap((slot, s) => {
        const spot = slot.spot;
        if (!spot) return [];
        return meal.slots
            .slice(0, s)
            .flatMap((other, earlier) =>
                other.spot && spotDistance(spot, other.spot, aspect) < INSET ? [{ slot: s, earlier }] : [],
            );
    });
