"use client";

import { useEffect } from "react";
import { replaceSearch } from "@/components/dish/browser";

/**
 * After a request is answered, swaps the address for the search's canonical one (its filters), so copying the
 * address shares what the site decided, not a request that would be read again (add-prompt-search Decision 4).
 */
export const ReplaceAddress = ({ search }: { search: string }) => {
    useEffect(() => {
        if (window.location.search !== search) replaceSearch(search);
    }, [search]);
    return null;
};
