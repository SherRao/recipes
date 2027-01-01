import Link from "next/link";
import { PhotoCrop } from "@/components/dish/PhotoCrop";
import { typeset } from "@/content/typeset";
import type { Vibe } from "@/home/vibes";
import { gallery } from "@/content/en/gallery";
import { plural } from "@/content/template";

/** The vibe sheet's tiles: a photo, a name, how many are listed there and a line about it, all one link. */
export const VibeTiles = ({ vibes }: { vibes: Vibe[] }) => (
    <ul className="tiles">
        {vibes.map((vibe) => (
            <li key={vibe.href}>
                <Link className="tile" href={vibe.href}>
                    <span className="tile-photo">
                        <PhotoCrop photo={vibe.cover} sizes="(max-width: 860px) 96px, 300px" decorative />
                    </span>
                    <b>{typeset(vibe.name)}</b>
                    <span className="tile-n">
                        {vibe.count}
                        <span className="sr-only"> {plural(vibe.count, gallery.vibes.recipeCount)}</span>
                    </span>
                    <span className="tile-blurb">{typeset(vibe.blurb)}</span>
                </Link>
            </li>
        ))}
    </ul>
);
