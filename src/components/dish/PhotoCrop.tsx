import Image from "next/image";
import type { Photo } from "@/content/types";

/** The CSS position that keeps a photo's focal point in view: its percentages, or the centre when it has none. */
export const focusPosition = (photo: Pick<Photo, "focus">) =>
    photo.focus ? `${photo.focus.x}% ${photo.focus.y}%` : "50% 50%";

/**
 * A recipe's photo, cropped to fill its box around the focal point (design.md Decision 11). Every crop uses this:
 * cards, the dish page's photo and the bar's thumbnail. The box sets the size; `sizes` says how wide it shows.
 */
export const PhotoCrop = ({
    photo,
    sizes,
    load = "lazy",
    decorative = false,
}: {
    photo: Photo;
    sizes: string;
    /**
     * Lazy below the fold. "eager" for a few photos above it, fetched first; "preload" for a page's one main photo,
     * also requested from the head. (Next 16 deprecated `priority` for these.)
     */
    load?: "lazy" | "eager" | "preload";
    /** A thumbnail next to text that already names the dish: hidden from screen readers. */
    decorative?: boolean;
}) => (
    <Image
        src={photo.src}
        alt={decorative ? "" : photo.alt}
        fill
        sizes={sizes}
        preload={load === "preload"}
        loading={load === "eager" ? "eager" : undefined}
        fetchPriority={load === "lazy" ? undefined : "high"}
        style={{ objectFit: "cover", objectPosition: focusPosition(photo) }}
    />
);
