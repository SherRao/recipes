"use client";

import { Fragment, useLayoutEffect, useRef } from "react";
import { HomeLink } from "@/components/home/HomeLink";
import { useHome } from "@/components/home/HomeShell";
import { search } from "@/content/en/search";

/** A filter in use, worded for the sentence, and the address without it. */
export type FilterPhrase = { id: string; text: string; href: string };

/**
 * How the request was read, under the answer line: "looking for bougie, under 30 min. tap a dotted bit to drop it."
 * Each filter is a link that removes it, named "drop under 30 min". Dropping one never asks the AI again, and keyboard
 * focus goes to the filter that took its place.
 */
export const FilterSentence = ({ lead, phrases }: { lead: string; phrases: FilterPhrase[] }) => {
    const { box, takeDropped } = useHome();
    const sentence = useRef<HTMLParagraphElement>(null);
    const shown = phrases.map((p) => p.id).join();

    useLayoutEffect(() => {
        const at = takeDropped();
        if (at === null) return;
        const links = sentence.current?.querySelectorAll("a");
        const next = links?.length ? links[Math.min(at, links.length - 1)] : box.current;
        next?.focus({ preventScroll: true });
    }, [shown, box, takeDropped]);

    if (!phrases.length) return null;
    return (
        <p className="heard" ref={sentence}>
            {lead}{" "}
            {phrases.map((phrase, i) => (
                <Fragment key={phrase.id}>
                    {i > 0 && ", "}
                    <HomeLink className="dotted" href={phrase.href} replace drops={i}>
                        <span className="sr-only">{`${search.sentence.drop} `}</span>
                        {phrase.text}
                    </HomeLink>
                </Fragment>
            ))}
            {search.sentence.hint}
        </p>
    );
};
