import { IconX } from "@tabler/icons-react";
import Link from "next/link";
import { PhotoCrop } from "@/components/dish/PhotoCrop";
import { costLabel, formatCost, formatMinutes } from "@/content/format";
import { typeset } from "@/content/typeset";
import { chipsFor, searchHref, type Via } from "@/search/address";
import type { AnswerLine } from "@/search/answer";
import { isEmpty, type SearchFilters, type SearchVocab } from "@/search/filters";
import type { Relaxation, Result } from "@/search/match";
import { resultHref, versionLabel } from "@/search/results";

type Search = { q: string | undefined; via: Via | undefined; filters: SearchFilters };

/** Where a search goes once some of its filters change: `/` when none are left. */
const hrefFor = (search: Search, filters: SearchFilters) =>
    isEmpty(filters) ? "/" : searchHref({ q: search.q, via: search.via, filters });

/**
 * How the request was read, as quiet chips (Decision 11): a list, each with a link that removes it, named "Remove
 * filter: under 30 min". Links, so they work without JavaScript and never ask the AI again.
 */
export const ReadAs = ({ search, vocab }: { search: Search; vocab: SearchVocab }) => {
    const chips = chipsFor(search.filters, vocab);
    if (!chips.length) return null;
    return (
        <div className="read">
            <p className="read-l" id="read-l">
                read as
            </p>
            <ul className="fchips" aria-labelledby="read-l">
                {chips.map((chip) => (
                    <li key={chip.id} className="fchip">
                        <span className="fchip-l">{chip.label}</span>
                        <Link
                            className="fchip-x"
                            href={hrefFor(search, chip.without)}
                            aria-label={`Remove filter: ${chip.label}`}
                        >
                            <IconX aria-hidden="true" size={15} stroke={2} />
                        </Link>
                    </li>
                ))}
            </ul>
        </div>
    );
};

/** The pick's one line of details: time and cost, plus serves or travel when asked for. What matched is in ink. */
const DetailLine = ({ result, filters }: { result: Result; filters: SearchFilters }) => {
    const d = result.combination.details;
    const parts: { key: string; hit: boolean; node: React.ReactNode }[] = [];
    if (result.entry.kind === "meal") {
        parts.push({ key: "kind", hit: filters.kind === "meal", node: `meal, ${result.entry.dishes ?? 0} dishes` });
    }
    if (d.totalMinutes !== undefined) {
        parts.push({ key: "time", hit: filters.maxTotalMinutes !== undefined, node: formatMinutes(d.totalMinutes) });
    }
    if (d.cost !== undefined) {
        const cost = d.cost;
        parts.push({
            key: "cost",
            hit: filters.costMin !== undefined || filters.costMax !== undefined,
            node: (
                <>
                    <span aria-hidden="true">{formatCost(cost)}</span>
                    <span className="sr-only">{costLabel(cost)}</span>
                </>
            ),
        });
    }
    if (filters.minServes !== undefined) parts.push({ key: "serves", hit: true, node: `serves ${d.serves}` });
    if (filters.travelsHours !== undefined && d.holdsHours !== undefined) {
        parts.push({ key: "travels", hit: true, node: `travels ${d.holdsHours} hr` });
    }
    return (
        <p className="dl">
            {parts.map((part, i) => (
                <span key={part.key}>
                    {i > 0 && (
                        <>
                            <span className="sep" aria-hidden="true">
                                ·
                            </span>
                            <span className="sr-only">, </span>
                        </>
                    )}
                    <span className={part.hit ? "hit" : undefined}>{part.node}</span>
                </span>
            ))}
        </p>
    );
};

/** The pick (Quiet·Lean): a 64px thumbnail, the name linking to the version that matched, one line of details. */
export const Pick = ({ result, filters, vocab }: { result: Result; filters: SearchFilters; vocab: SearchVocab }) => {
    const label = versionLabel(result, vocab);
    return (
        <article className="pick">
            <div className="clip">
                <PhotoCrop photo={result.entry.photo} sizes="64px" load="eager" decorative />
            </div>
            <div>
                <h3>
                    <Link className="stretch" href={resultHref(result, vocab)} prefetch>
                        {typeset(result.entry.name)}
                        {label && <span className="pick-v">, {label}</span>}
                    </Link>
                </h3>
                <DetailLine result={result} filters={filters} />
            </div>
        </article>
    );
};

/** In the pick's place when nothing fits: the one filter to drop, or a nudge to ask for less. */
export const Relax = ({ search, relaxation }: { search: Search; relaxation: Relaxation | null }) =>
    relaxation ? (
        <div className="rx">
            <p className="rx-q">want me to drop “{relaxation.label}”?</p>
            <p className="relax">
                <Link className="btn solid" href={hrefFor(search, relaxation.without)}>
                    drop “{relaxation.label}”{" "}
                    <span className="n">
                        {relaxation.count} {relaxation.count === 1 ? "fits" : "fit"}
                    </span>
                </Link>
            </p>
        </div>
    ) : (
        <div className="rx">
            <p className="rx-q">nothing comes close. try asking with fewer words.</p>
            <p className="relax">
                <Link className="btn" href="/">
                    see everything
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
