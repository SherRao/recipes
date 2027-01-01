import Link from "next/link";
import { typeset } from "@/content/typeset";
import type { Category } from "@/content/types";
import { CurrentChipInView } from "./CurrentChipInView";
import { common } from "@/content/en/common";

/**
 * The chip row: "all recipes", then one chip per category that has recipes or meals, labelled by its short label.
 * Chips are links between `/recipes` and the category pages, so they work without JavaScript and every view has its own
 * address. With JavaScript, the current chip is scrolled into view if the row starts with it off screen.
 */
export const CategoryChips = ({
    categories,
    current,
}: {
    categories: Category[];
    /** The current category's slug; left out, "all recipes" is the current page. */
    current?: string;
}) => (
    <nav className="chips" aria-label={common.browseByVibe}>
        <ul>
            <li>
                <Link className="chip" href="/recipes" aria-current={current === undefined ? "page" : undefined}>
                    {common.allRecipes}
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
