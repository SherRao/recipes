import Link from "next/link";
import { typeset } from "@/content/typeset";
import type { Category } from "@/content/types";
import { CurrentChipInView } from "./CurrentChipInView";

/**
 * The chip row: "everything", then one chip per category that has recipes, labelled by its short label. Chips are
 * links between `/` and the category pages, so they work without JavaScript and every view has its own address. With
 * JavaScript, the current chip is scrolled into view if the row starts with it off screen.
 */
export const CategoryChips = ({ categories, current }: { categories: Category[]; current?: string }) => (
    <nav className="chips" aria-label="browse by vibe">
        <ul>
            <li>
                <Link className="chip" href="/" aria-current={current === undefined ? "page" : undefined}>
                    everything
                </Link>
            </li>
            {categories.map((c) => (
                <li key={c.slug}>
                    <Link
                        className="chip"
                        href={`/categories/${c.slug}`}
                        prefetch
                        aria-current={current === c.slug ? "page" : undefined}
                    >
                        {typeset(c.short)}
                    </Link>
                </li>
            ))}
        </ul>
        <CurrentChipInView />
    </nav>
);
