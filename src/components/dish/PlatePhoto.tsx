"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { fromPercent, type PlacedInset, type PlateSpot } from "@/content/plate-photo";
import type { PhotoSize } from "@/content/photo-size";
import type { Photo } from "@/content/types";
import { matches, REDUCED_MOTION } from "./browser";
import { PhotoCrop } from "./PhotoCrop";

const EASE = "cubic-bezier(0.23, 1, 0.32, 1)";

/** An inset's photo is at most 23% of the meal's photo, which is 540px wide beside the title and full width under it. */
const INSET_SIZES = "(max-width: 900px) 23vw, 125px";

/** A length in units of the photo's width, for CSS inside `.shot` (its container). */
const cq = (n: number) => `${(n * 100).toFixed(3)}cqw`;

/** An inset and where it sits, from its spot's centre. */
type Shown = { recipe: string; photo: Photo; x: number; y: number; diameter: number };

const place = (s: Shown): CSSProperties => ({
    width: cq(s.diameter),
    transform: `translate(calc(-50% + ${cq(s.x)}), calc(-50% + ${cq(s.y)}))`,
});

/**
 * The round photo of a swapped dish on its spot. After a pick by the reader (`moves`) it scales up and un-blurs over
 * the photo it replaces, which goes once it's there; one that another swap moves aside glides to its new place; and
 * one that's swapped back fades away. Reduced motion only fades. Otherwise (a shared address) it's just there.
 */
const Inset = ({ inset, moves }: { inset: Shown | null; moves: boolean }) => {
    const [shown, setShown] = useState(inset);
    // The photo being replaced or taken away, until the animation that does it ends.
    const [leaving, setLeaving] = useState<Shown | null>(null);
    if (inset?.recipe !== shown?.recipe) {
        setShown(inset);
        setLeaving(moves ? shown : null);
    } else if (inset && shown && (inset.x !== shown.x || inset.y !== shown.y)) setShown(inset);

    const box = useRef<HTMLSpanElement>(null);
    const pic = useRef<HTMLSpanElement>(null);
    const ghost = useRef<HTMLSpanElement>(null);
    const recipe = inset?.recipe;
    const transform = inset ? (place(inset).transform as string) : undefined;
    const last = useRef<{ recipe?: string; transform?: string }>({ recipe, transform });

    useLayoutEffect(() => {
        const before = last.current;
        last.current = { recipe, transform };
        if (!moves) return;
        const reduced = matches(REDUCED_MOTION);
        const fade = (el: HTMLElement | null, frames: Keyframe[], duration: number) =>
            el?.animate(frames, { duration, easing: EASE });
        if (recipe && recipe !== before.recipe) {
            const enter = fade(
                pic.current,
                reduced
                    ? [{ opacity: 0 }, { opacity: 1 }]
                    : [
                          { opacity: 0, transform: "scale(0.9)", filter: "blur(6px)" },
                          { opacity: 1, transform: "none", filter: "none" },
                      ],
                reduced ? 160 : 260,
            );
            if (enter) enter.onfinish = () => setLeaving(null);
        } else if (recipe && transform !== before.transform) {
            if (reduced) fade(pic.current, [{ opacity: 0 }, { opacity: 1 }], 160);
            else fade(box.current, [{ transform: before.transform }, { transform }], 220);
        } else if (!recipe && before.recipe) {
            const exit = fade(
                ghost.current,
                reduced
                    ? [{ opacity: 1 }, { opacity: 0 }]
                    : [
                          { opacity: 1, transform: "none" },
                          { opacity: 0, transform: "scale(0.95)" },
                      ],
                160,
            );
            if (exit) exit.onfinish = () => setLeaving(null);
        }
    }, [recipe, transform, moves]);

    return (
        <>
            {leaving && (
                <span className="inset" style={place(leaving)} data-leaving="">
                    <span ref={ghost} className="inset-pic">
                        <PhotoCrop photo={leaving.photo} sizes={INSET_SIZES} load="eager" decorative />
                    </span>
                </span>
            )}
            {inset && (
                <span ref={box} className="inset" style={place(inset)} data-inset={inset.recipe}>
                    <span ref={pic} key={inset.recipe} className="inset-pic">
                        <PhotoCrop photo={inset.photo} sizes={INSET_SIZES} load="eager" decorative />
                    </span>
                </span>
            )}
        </>
    );
};

/**
 * The leader of an inset that sits away from its spot: a dot on the spot and a thin line from it to the nearest point
 * of the inset's edge. An inset moved only a little still covers its spot, so both are drawn over it.
 */
const Leader = ({ at }: { at: Shown }) => {
    const distance = Math.hypot(at.x, at.y);
    const gap = distance - at.diameter / 2;
    const angle = Math.atan2(at.y, at.x) + (gap < 0 ? Math.PI : 0);
    return (
        <>
            <span
                className="leader"
                style={{ width: cq(Math.abs(gap)), transform: `rotate(${angle.toFixed(4)}rad)` }}
            />
            <span className="spot-dot" />
        </>
    );
};

/** Which side of its inset (or ring) a spot's label lines up with, so one near an edge isn't cut off by it. */
const align = (x: number) => (x < 0.2 ? "start" : x > 0.8 ? "end" : undefined);

type Props = {
    photo: Photo;
    /** The photo's size, or null if it couldn't be read. */
    size: PhotoSize | null;
    aspect: number;
    spots: PlateSpot[];
    placed: PlacedInset[];
};

const shownAt = (spot: PlateSpot, placed: PlacedInset[], aspect: number): (Shown & { leader: boolean }) | null => {
    const at = placed.find((p) => p.slot === spot.slot);
    if (!at || !spot.inset) return null;
    const from = fromPercent(spot, aspect);
    return {
        recipe: spot.recipe,
        photo: spot.inset,
        x: at.x - from.x,
        y: at.y - from.y,
        diameter: at.diameter,
        leader: at.leader,
    };
};

/**
 * A meal's photo as its plate (add-meals design.md Decision 11): uncropped, with a spot on each dish, and a round
 * photo of each swapped dish on its spot. `control` wraps a spot's contents in what it opens (or in nothing that can
 * be pressed); it's left out before the page's scripts run, when the photo has no spots.
 */
export const PlatePhoto = ({
    photo,
    size,
    aspect,
    spots,
    placed,
    moves,
    labels,
    flagged,
    upcoming,
    control,
}: Props & {
    /** The reader has picked something, so changes to the insets are theirs and may move. */
    moves: boolean;
    /** Each slot's label: its dish's short name. */
    labels: Record<string, string>;
    /** The slot the nudge is about. */
    flagged?: string;
    /** Photos that may be picked next (the open menu's), fetched so a swap doesn't wait for them. */
    upcoming: Photo[];
    control?: (spot: PlateSpot, props: { className: string; style: CSSProperties }, children: ReactNode) => ReactNode;
}) => (
    <div className="shot">
        <Image
            className="shot-photo"
            src={photo.src}
            alt={photo.alt}
            width={size?.width ?? 1500}
            height={size?.height ?? 1000}
            // The resized file's own ratio is off by its rounding, which would move the page as it loads.
            style={size ? { aspectRatio: `${size.width} / ${size.height}` } : undefined}
            sizes="(max-width: 900px) 100vw, 45vw"
            preload
            fetchPriority="high"
        />
        {control &&
            spots.map((spot) => {
                const at = shownAt(spot, placed, aspect);
                const labelAt = at ? { x: at.x, y: at.y + at.diameter / 2 } : { x: 0, y: 0 };
                return control(
                    spot,
                    {
                        className: at ? "spot is-swapped" : "spot",
                        style: { left: `${spot.x}%`, top: `${spot.y}%` },
                    },
                    <>
                        {!at && <span className="ring" />}
                        <Inset inset={at} moves={moves} />
                        {at?.leader && <Leader at={at} />}
                        <span
                            className="spot-at"
                            style={{ transform: `translate(${cq(labelAt.x)}, ${cq(labelAt.y)})` }}
                            data-align={align(spot.x / 100 + labelAt.x)}
                        >
                            <span className="spot-tag" aria-hidden="true">
                                {labels[spot.slot]}
                            </span>
                        </span>
                        {flagged === spot.slot && (
                            <span
                                className="spot-at"
                                style={
                                    at
                                        ? {
                                              transform: `translate(${cq(at.x + at.diameter * 0.35)}, ${cq(at.y - at.diameter * 0.35)})`,
                                          }
                                        : { transform: "translate(11px, -11px)" }
                                }
                            >
                                <span className="spot-flag" />
                            </span>
                        )}
                    </>,
                );
            })}
        {upcoming.length > 0 && (
            <div hidden>
                {upcoming.map((p) => (
                    <PhotoCrop key={p.src} photo={p} sizes={INSET_SIZES} load="eager" decorative />
                ))}
            </div>
        )}
    </div>
);

/** The bar's thumbnail of the plate: the photo cropped square around its focal point, with its insets in place. */
export const PlateThumb = ({ photo, aspect, spots, placed }: Omit<Props, "size">) => {
    const focus = photo.focus ?? { x: 50, y: 50 };
    // The whole photo, scaled to cover the square and shifted as object-position would.
    const cover: CSSProperties =
        aspect >= 1
            ? { width: `${aspect * 100}%`, height: "100%", left: `${(1 - aspect) * focus.x}%`, top: 0 }
            : { width: "100%", height: `${100 / aspect}%`, left: 0, top: `${(1 - 1 / aspect) * focus.y}%` };
    return (
        <div className="shot-thumb" style={cover}>
            <PhotoCrop photo={{ ...photo, focus: undefined }} sizes="80px" decorative />
            {spots.map((spot) => {
                const at = shownAt(spot, placed, aspect);
                return (
                    at && (
                        <span key={spot.slot} className="spot" style={{ left: `${spot.x}%`, top: `${spot.y}%` }}>
                            <span className="inset" style={place(at)}>
                                <span className="inset-pic">
                                    <PhotoCrop photo={at.photo} sizes="20px" decorative />
                                </span>
                            </span>
                        </span>
                    )
                );
            })}
        </div>
    );
};
