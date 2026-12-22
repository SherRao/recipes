"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, type ButtonHTMLAttributes } from "react";
import type { PlacedInset, PlateSpot } from "@/content/plate-photo";
import type { Photo } from "@/content/types";
import { matches, REDUCED_MOTION } from "./browser";

const EASE = "cubic-bezier(0.23, 1, 0.32, 1)";

/** How much an inset's photo is zoomed around its focal point, so the food fills the circle, not the plate's rim. */
const ZOOM = 1.5;

/** A placed inset, relative to its spot, in percent of the photo's width (cqw on the page). */
type Offset = { dx: number; dy: number; diameter: number; leader: boolean };

/** Where a spot's inset sits relative to the spot, in percent of the photo's width. */
export const insetOffset = (spot: Pick<PlateSpot, "x" | "y">, placed: PlacedInset, aspect: number): Offset => ({
    dx: (placed.x - spot.x / 100) * 100,
    dy: (placed.y - spot.y / 100 / aspect) * 100,
    diameter: placed.diameter * 100,
    leader: placed.leader,
});

/**
 * A swapped dish's photo, round, on its spot or moved aside (design.md Decision 11). Arriving, it scales from 0.9 and
 * un-blurs into place over 260 ms (a 160 ms crossfade with reduced motion); moved by another swap, it glides to its
 * new place over 220 ms (with reduced motion it fades in there instead). Only transform, opacity and filter animate.
 */
const Inset = ({ inset, offset, sizes }: { inset: NonNullable<PlateSpot["inset"]>; offset: Offset; sizes: string }) => {
    const ref = useRef<HTMLSpanElement>(null);
    const was = useRef<{ dx: number; dy: number } | null>(null);
    const { dx, dy, diameter } = offset;

    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        const before = was.current;
        was.current = { dx, dy };
        const reduced = matches(REDUCED_MOTION);
        if (!before) {
            el.animate(
                reduced
                    ? [{ opacity: 0 }, { opacity: 1 }]
                    : [
                          { opacity: 0, transform: "scale(0.9)", filter: "blur(6px)" },
                          { opacity: 1, transform: "none", filter: "none" },
                      ],
                { duration: reduced ? 160 : 260, easing: EASE },
            );
        } else if (before.dx !== dx || before.dy !== dy) {
            el.animate(
                reduced
                    ? [{ opacity: 0 }, { opacity: 1 }]
                    : [{ transform: `translate(${before.dx - dx}cqw, ${before.dy - dy}cqw)` }, { transform: "none" }],
                { duration: reduced ? 160 : 220, easing: EASE },
            );
        }
    }, [dx, dy]);

    const focus = `${inset.focus.x}% ${inset.focus.y}%`;
    return (
        <span
            ref={ref}
            className="inset"
            data-src={inset.src}
            style={{ left: `calc(50% + ${dx}cqw)`, top: `calc(50% + ${dy}cqw)`, width: `${diameter}cqw` }}
        >
            <Image
                src={inset.src}
                alt=""
                fill
                sizes={sizes}
                style={{
                    objectFit: "cover",
                    objectPosition: focus,
                    transform: `scale(${ZOOM})`,
                    transformOrigin: focus,
                }}
            />
        </span>
    );
};

/** The thin line from a spot to its moved inset's edge. */
const Leader = ({ offset }: { offset: Offset }) => {
    const length = Math.hypot(offset.dx, offset.dy) - offset.diameter / 2;
    if (length <= 0) return null;
    return (
        <span
            className="leader"
            aria-hidden="true"
            style={{ width: `${length}cqw`, transform: `rotate(${Math.atan2(offset.dy, offset.dx)}rad)` }}
        />
    );
};

export type SpotControl = ButtonHTMLAttributes<HTMLButtonElement> & { "data-where": string; "data-key": string };

/**
 * The meal's own photo, uncropped at its own proportions, as the plate (design.md Decision 11). With the page's
 * scripts, each slot with a spot gets a quiet ring at it: a menu button (from `control`) for a slot with alternatives
 * or a fixed dish with a scale, a plain marker otherwise. A swapped slot's inset sits on its spot, or moved aside with a
 * leader line back to it, inside its spot's button. `placed` comes from `placeInsets`, in units of the photo's width,
 * so it's the same at every screen width.
 */
export const PlatePhoto = ({
    photo,
    width,
    height,
    spots,
    placed,
    nudgeSlot,
    names,
    control,
}: {
    photo: Photo;
    width: number;
    height: number;
    /** Empty before the page's scripts run: no spots without them. */
    spots: PlateSpot[];
    placed: PlacedInset[];
    /** The slot the nudge is about, which gets the accent dot. */
    nudgeSlot: string | undefined;
    /** Each spot's dish, by short name, for its label. */
    names: Record<string, string>;
    control: (spot: PlateSpot) => SpotControl | null;
}) => {
    const aspect = width / height;
    return (
        <div className="plate" style={{ aspectRatio: `${width} / ${height}` }}>
            <Image
                src={photo.src}
                alt={photo.alt}
                width={width}
                height={height}
                sizes="(max-width: 900px) 100vw, 45vw"
                preload
                fetchPriority="high"
            />
            {spots.map((spot) => {
                const at = placed.find((p) => p.slot === spot.slot);
                const offset = at && insetOffset(spot, at, aspect);
                const props = control(spot);
                const inner = (
                    <>
                        <span className="ring" aria-hidden="true" />
                        {offset?.leader && <Leader offset={offset} />}
                        {spot.inset && offset && (
                            <Inset
                                key={spot.inset.src}
                                inset={spot.inset}
                                offset={offset}
                                sizes="(max-width: 900px) 25vw, 12vw"
                            />
                        )}
                        {nudgeSlot === spot.slot && <span className="pflag" aria-hidden="true" />}
                        <span className="ptag" aria-hidden="true">
                            {names[spot.slot]}
                        </span>
                    </>
                );
                const shared = {
                    className: "spot",
                    "data-slot": spot.slot,
                    "data-swapped": spot.inset ? "" : undefined,
                    "data-leader": offset?.leader ? "" : undefined,
                    style: { left: `${spot.x}%`, top: `${spot.y}%` },
                };
                return props ? (
                    <button key={spot.slot} type="button" {...shared} {...props}>
                        {inner}
                    </button>
                ) : (
                    <span key={spot.slot} {...shared} aria-hidden="true">
                        {inner}
                    </span>
                );
            })}
        </div>
    );
};

/** The bar's thumbnail: the meal's photo, small and uncropped, with the plate's insets where the page has them. */
export const PlateThumb = ({
    photo,
    width,
    height,
    spots,
    placed,
}: {
    photo: Photo;
    width: number;
    height: number;
    spots: PlateSpot[];
    placed: PlacedInset[];
}) => {
    const aspect = width / height;
    return (
        <div className="thumb plate-thumb" style={{ aspectRatio: `${width} / ${height}` }}>
            <Image src={photo.src} alt="" fill sizes="80px" style={{ objectFit: "cover" }} />
            {placed.map((p) => {
                const spot = spots.find((s) => s.slot === p.slot);
                if (!spot?.inset) return null;
                const focus = `${spot.inset.focus.x}% ${spot.inset.focus.y}%`;
                return (
                    <span
                        key={p.slot}
                        className="inset"
                        style={{
                            left: `${p.x * 100}%`,
                            top: `${p.y * aspect * 100}%`,
                            width: `${p.diameter * 100}cqw`,
                        }}
                    >
                        <Image
                            src={spot.inset.src}
                            alt=""
                            fill
                            sizes="24px"
                            style={{
                                objectFit: "cover",
                                objectPosition: focus,
                                transform: `scale(${ZOOM})`,
                                transformOrigin: focus,
                            }}
                        />
                    </span>
                );
            })}
        </div>
    );
};
