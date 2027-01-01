import Link from "next/link";
import { HomeLink } from "@/components/home/HomeLink";
import { typeset } from "@/content/typeset";
import { chipsFor, searchHref, sentenceLead, type Via } from "@/search/address";
import type { AnswerLine } from "@/search/answer";
import { isEmpty, type SearchFilters, type SearchVocab } from "@/search/filters";
import type { Relaxation } from "@/search/match";
import { FilterSentence } from "./FilterSentence";
import { answer } from "@/content/en/answer";
import { common } from "@/content/en/common";
import { fill, plural } from "@/content/template";

type Search = { q: string | undefined; via: Via | undefined; filters: SearchFilters };

/** Where a search goes once some of its filters change: `/` when none are left. */
const hrefFor = (search: Search, filters: SearchFilters) =>
    isEmpty(filters) ? "/" : searchHref({ q: search.q, via: search.via, filters });

/** The sentence naming the filters in use; nothing when there are none. */
export const Heard = ({ search, vocab }: { search: Search; vocab: SearchVocab }) => {
    const chips = chipsFor(search.filters, vocab);
    return (
        <FilterSentence
            lead={sentenceLead(chips)}
            phrases={chips.map((chip) => ({
                id: chip.id,
                text: typeset(chip.phrase),
                href: hrefFor(search, chip.without),
            }))}
        />
    );
};

/** In the pick's place when nothing fits: the one filter to drop, or a nudge to ask for less. */
export const Relax = ({ search, relaxation }: { search: Search; relaxation: Relaxation | null }) =>
    relaxation ? (
        <div className="rx">
            <p className="rx-q">{fill(answer.relax.question, { filter: relaxation.label })}</p>
            <p className="relax">
                <HomeLink className="btn solid" href={hrefFor(search, relaxation.without)} replace drops={0}>
                    {fill(answer.relax.drop, { filter: relaxation.label })}{" "}
                    <span className="n">
                        {fill(plural(relaxation.count, answer.relax.fits), { count: relaxation.count })}
                    </span>
                </HomeLink>
            </p>
        </div>
    ) : (
        <div className="rx">
            <p className="rx-q">{answer.relax.nothingClose}</p>
            <p className="relax">
                <Link className="btn" href="/recipes">
                    {common.seeAllRecipes}
                </Link>
            </p>
        </div>
    );

/** The answer line in large type: the ask restated, then the site's reply. */
export const Say = ({ line }: { line: AnswerLine }) => (
    <h2 className={`say${line.ask.length + line.reply.length > 60 ? " long" : ""}`}>
        <span className="say-ask">{typeset(line.ask)}</span> <span className="say-reply">{typeset(line.reply)}</span>
    </h2>
);
