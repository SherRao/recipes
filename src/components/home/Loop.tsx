"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useMotion } from "@/components/dish/browser";
import { PhotoCrop } from "@/components/dish/PhotoCrop";
import type { Photo } from "@/content/types";
import { pointAt, topDish, turnsToward, type LoopBox } from "@/home/loop-path";
import { useHome } from "./HomeShell";

/** One dish of today's picks. `details` is its time and cost, like "30 min · $$". */
export type LoopDish = { slug: string; name: string; details: string; photo: Photo };

/** Seconds for one lap. */
const LAP = 80;
/** How far a press moves before it's a drag, in pixels. */
const DRAG_FROM = 6;

/**
 * Today's picks, evenly spaced on one loop that turns slowly: round the search on wide screens, a circle under it on
 * narrow ones, with the dish at the top named in the middle. home.css places them; the script takes over from there,
 * writing only transforms (redesign-home-page design.md Decision 5). It stops under a pointer or keyboard focus, can be
 * paused, and turns when dragged.
 */
export const Loop = ({ dishes }: { dishes: LoopDish[] }) => {
    const { mode } = useHome();
    const motion = useMotion();
    const running = motion && mode === "idle";
    const [paused, setPaused] = useState(false);
    const [top, setTop] = useState(0);
    const loop = useRef<HTMLElement>(null);
    const track = useRef<HTMLUListElement>(null);
    const isPaused = useRef(false);
    // A press that turned the loop: the click it ends with shouldn't open a dish.
    const dragged = useRef(false);

    useEffect(() => {
        const [root, list] = [loop.current, track.current];
        if (!running || !root || !list) return;
        const plates = [...list.children] as HTMLElement[];
        const count = plates.length;

        let box: LoopBox = { width: 0, height: 0, radius: 0 };
        let turned = Number(getComputedStyle(list).getPropertyValue("--turn")) / count;
        let speed = 0;
        let hovered = false;
        let drag: { at: number; x: number; y: number } | null = null;
        let inView = true;
        let frame = 0;
        let last = 0;

        const draw = () => {
            plates.forEach((plate, i) => {
                const [x, y] = pointAt(i / count + turned, box);
                plate.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
            });
            setTop(topDish(turned, count));
        };
        const measure = () => {
            const [width, height] = [list.clientWidth, list.clientHeight];
            const corner = Number(getComputedStyle(list).getPropertyValue("--corner"));
            box = { width, height, radius: Math.min(width, height) * corner };
            draw();
        };

        const held = () =>
            isPaused.current ||
            hovered ||
            drag !== null ||
            list.querySelector("a:focus-visible") !== null ||
            document.querySelector("dialog[open]") !== null;
        const tick = (now: number) => {
            const seconds = Math.min(50, now - last) / 1000;
            last = now;
            // Eases to a stop and back, never dead.
            speed += ((held() ? 0 : 1) - speed) * Math.min(1, seconds * 4);
            if (speed > 0.02) {
                turned += (seconds * speed) / LAP;
                draw();
            }
            frame = requestAnimationFrame(tick);
        };
        const start = () => {
            cancelAnimationFrame(frame);
            if (!inView) return;
            last = performance.now();
            frame = requestAnimationFrame(tick);
        };

        const whereIs = (e: PointerEvent) => {
            const r = root.getBoundingClientRect();
            return turnsToward(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2, box);
        };
        const onDown = (e: PointerEvent) => {
            if (e.button !== 0 || !e.isPrimary) return;
            dragged.current = false;
            drag = { at: whereIs(e), x: e.clientX, y: e.clientY };
        };
        const onMove = (e: PointerEvent) => {
            if (!drag || !e.isPrimary) return;
            if (!dragged.current) {
                if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < DRAG_FROM) return;
                dragged.current = true;
                root.setAttribute("data-dragging", "");
            }
            const at = whereIs(e);
            const by = at - drag.at;
            // The short way round, past the top too.
            turned += by - Math.round(by);
            drag.at = at;
            draw();
        };
        const onUp = () => {
            drag = null;
            root.removeAttribute("data-dragging");
        };
        const onOver = (e: PointerEvent) => {
            if (e.pointerType === "mouse") hovered = (e.target as Element).closest(".plate") !== null;
        };
        const onLeave = () => {
            hovered = false;
        };

        const resized = new ResizeObserver(measure);
        const seen = new IntersectionObserver((entries) => {
            inView = entries.at(-1)!.isIntersecting;
            start();
        });
        measure();
        start();
        resized.observe(list);
        seen.observe(root);
        root.addEventListener("pointerdown", onDown);
        root.addEventListener("pointerover", onOver);
        root.addEventListener("pointerleave", onLeave);
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
        return () => {
            cancelAnimationFrame(frame);
            resized.disconnect();
            seen.disconnect();
            onUp();
            root.removeEventListener("pointerdown", onDown);
            root.removeEventListener("pointerover", onOver);
            root.removeEventListener("pointerleave", onLeave);
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onUp);
            // Back where home.css puts them.
            for (const plate of plates) plate.style.transform = "";
            setTop(0);
        };
    }, [running, dishes]);

    return (
        <>
            <section ref={loop} className="loop" aria-label="today’s picks">
                <ul
                    ref={track}
                    className="track"
                    data-even={dishes.length % 2 === 0 || undefined}
                    style={{ "--n": dishes.length } as React.CSSProperties}
                    onDragStart={(e) => e.preventDefault()}
                    onClickCapture={(e) => {
                        // A click from the keyboard has no detail.
                        if (dragged.current && e.detail) e.preventDefault();
                    }}
                >
                    {dishes.map((dish, i) => (
                        <li key={dish.slug} className="plate" style={{ "--i": i } as React.CSSProperties}>
                            <Link href={`/recipes/${dish.slug}`} draggable={false}>
                                <PhotoCrop photo={dish.photo} sizes="148px" load="eager" decorative />
                                <b>{dish.name}</b>
                            </Link>
                        </li>
                    ))}
                </ul>
                <p className="front" aria-hidden="true">
                    <span className="hand">top picks</span>
                    <b>{dishes[top].name}</b>
                    <span>{dishes[top].details}</span>
                </p>
            </section>
            {motion && (
                <button
                    type="button"
                    className="loop-pause quiet"
                    aria-label={paused ? "play the moving dishes" : "pause the moving dishes"}
                    onClick={() => {
                        isPaused.current = !paused;
                        setPaused(!paused);
                    }}
                >
                    {paused ? "play" : "pause"}
                </button>
            )}
        </>
    );
};
