import { IconArrowRight, IconSearch, IconX } from "@tabler/icons-react";
import Form from "next/form";
import Link from "next/link";
import { MAX_REQUEST } from "@/search/normalize";

export const SEARCH_LABEL = "ask for something, or search by name";

/**
 * The home page's search box (add-prompt-search design.md Decisions 4 and 11): a search landmark with a GET form to
 * `/`, so it works without JavaScript; with it, `next/form` navigates on the client. While an answer is shown it holds
 * the request, and the clear button goes back to `/`.
 */
export const SearchBox = ({ q, id = "q" }: { q?: string; id?: string }) => (
    <search className="ask-wrap">
        <Form action="/" className="ask">
            <IconSearch className="ask-ico" aria-hidden="true" size={22} stroke={1.75} />
            <label className="sr-only" htmlFor={id}>
                {SEARCH_LABEL}
            </label>
            <input
                id={id}
                name="q"
                type="text"
                defaultValue={q}
                maxLength={MAX_REQUEST}
                placeholder="cheap cozy dinner for 4…"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                enterKeyHint="search"
            />
            {q && (
                <Link className="ask-clear" href="/" aria-label="clear and start over">
                    <IconX aria-hidden="true" size={20} stroke={1.75} />
                </Link>
            )}
            <button type="submit" className="ask-go" aria-label="search">
                <IconArrowRight aria-hidden="true" size={22} stroke={2} />
            </button>
        </Form>
    </search>
);

/** The example asks under the idle box: each one is a search, so they work without JavaScript. */
const EXAMPLES: [label: string, request: string][] = [
    ["bougie in 30 mins", "bougie recipes that i can make in 30 mins"],
    ["cheap AND fancy instant ramen", "recipes with instant ramen that are cheap AND fancy"],
    ["potluck dish that lasts a 2hr drive", "potluck dish i can make in less than 6 hrs and will last a 2hr drive"],
    ["super expensive steak dinner", "super expensive steak dinner"],
    ["mash", "mash"],
];

export const Examples = () => (
    <ul className="ex-row" aria-label="example asks">
        <li className="ex-lbl" aria-hidden="true">
            or try
        </li>
        {EXAMPLES.map(([label, request]) => (
            <li key={request}>
                <Link className="ex" href={`/?${new URLSearchParams({ q: request })}`}>
                    {label}
                    {label !== request && <span className="sr-only">: asks “{request}”</span>}
                </Link>
            </li>
        ))}
    </ul>
);

/**
 * The quieter search on every other page: a small field in the header, or on phones, where the header has no room, a
 * link to the home page's box.
 */
export const HeaderSearch = () => (
    <>
        <search className="top-search">
            <Form action="/" className="mini-ask">
                <label className="sr-only" htmlFor="top-q">
                    {SEARCH_LABEL}
                </label>
                <input
                    id="top-q"
                    name="q"
                    type="text"
                    maxLength={MAX_REQUEST}
                    placeholder="ask for something…"
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    enterKeyHint="search"
                />
                <button type="submit" aria-label="search">
                    <IconSearch aria-hidden="true" size={18} stroke={2} />
                </button>
            </Form>
        </search>
        <Link className="top-search-link" href="/#q">
            <IconSearch aria-hidden="true" size={22} stroke={1.75} />
            <span className="sr-only">search</span>
        </Link>
    </>
);
