import { IconSearch } from "@tabler/icons-react";
import Form from "next/form";
import Link from "next/link";
import { MAX_REQUEST } from "@/search/normalize";
import { SEARCH_LABEL } from "./label";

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
