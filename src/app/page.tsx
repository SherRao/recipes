import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { HomeBox } from "@/components/home/HomeBox";
import { HomeShell, Settle } from "@/components/home/HomeShell";
import { Intro } from "@/components/home/Intro";
import { Loop } from "@/components/home/Loop";
import { ScreenLink, Snapping } from "@/components/home/Screens";
import { ScrollHint } from "@/components/home/ScrollHint";
import { Story } from "@/components/home/Story";
import { TypingResults } from "@/components/home/TypingResults";
import { VibeSheet } from "@/components/home/VibeSheet";
import { VibeTiles } from "@/components/home/VibeTiles";
import { Heard, Relax, Say } from "@/components/search/Answer";
import { Finds } from "@/components/search/Finds";
import { ReplaceAddress } from "@/components/search/ReplaceAddress";
import { getCategories, getMeals, getRecipes, getScales, getSite } from "@/content";
import { defaultLevels, scalesOf } from "@/content/scales";
import { typeset } from "@/content/typeset";
import { getEstimates } from "@/estimates";
import { detailText } from "@/estimates/detail-text";
import { effectiveDetails } from "@/estimates/effective";
import { getTodaysPicks } from "@/home/picks";
import { vibes } from "@/home/vibes";
import { getAiSettings } from "@/lib/ai";
import { decodeAddress, encodeAddress, type QueryParams } from "@/search/address";
import { answerLine, mayShowRestatement } from "@/search/answer";
import { buildVocab } from "@/search/filters";
import { toFind } from "@/search/finds";
import { interpretRequest, limitsHold, type Interpretation } from "@/search/interpret";
import { knownWords } from "@/search/keyword-parser";
import { relax, search } from "@/search/match";
import { getSearchIndex } from "@/search/search-index";
import { visitorHash } from "@/search/store";

type Params = Promise<Record<string, string | string[] | undefined>>;

const vocabulary = async () => buildVocab(await getCategories(), await getScales());

/** A home page address that holds a request or filters is a search: not indexed, with `/` as its canonical address. */
export const generateMetadata = async ({ searchParams }: { searchParams: Params }): Promise<Metadata> => {
    const site = await getSite();
    const [name, description] = [typeset(site.name), typeset(site.description)];
    const isSearch = decodeAddress(await searchParams, await vocabulary()).mode !== "idle";
    return {
        title: { absolute: name },
        description,
        openGraph: { title: name, description, url: "/" },
        alternates: { canonical: "/" },
        ...(isSearch && { robots: { index: false, follow: false } }),
    };
};

/**
 * The first screen (redesign-home-page): the question, the box, "browse by vibe" and today's picks round them. Once
 * something's asked only the box and "browse by vibe" stay, at the top (home.css); the heading is still the page's h1.
 */
const FirstScreen = async () => {
    const [site, categories, scales, recipes, meals, picks, estimates] = await Promise.all([
        getSite(),
        getCategories(),
        getScales(),
        getRecipes(),
        getMeals(),
        getTodaysPicks(),
        getEstimates(),
    ]);
    const dishes = picks.map((r) => {
        const shown = effectiveDetails(r, defaultLevels(scalesOf(r, scales)), estimates[r.slug]);
        const details = [detailText("totalMinutes", shown), detailText("cost", shown)].flatMap((d) => d?.text ?? []);
        return { slug: r.slug, name: typeset(r.name), details: details.join(" · "), photo: r.photo };
    });
    return (
        <section className="first" aria-labelledby="home-h">
            {dishes.length > 0 && <Intro />}
            <div className="ask-col">
                <h1 id="home-h">{typeset(site.headline)}</h1>
                <p className="lede">
                    {typeset(site.lede)}{" "}
                    <ScreenLink to="story" className="dotted">
                        why this exists
                    </ScreenLink>
                </p>
                <div className="controls">
                    <HomeBox asks={site.asks} />
                    <noscript>
                        <p className="no-js">
                            search needs javascript.{" "}
                            <Link className="see" href="/recipes">
                                see all recipes
                            </Link>
                        </p>
                    </noscript>
                    <VibeSheet>
                        <VibeTiles vibes={vibes(categories, recipes, meals)} />
                    </VibeSheet>
                </div>
                {dishes.length > 0 && (
                    <p className="picks-note hand" aria-hidden="true">
                        top picks
                    </p>
                )}
            </div>
            {dishes.length > 0 && <Loop dishes={dishes} />}
            <ScrollHint />
        </section>
    );
};

const WhyThisExists = async () => {
    const { story } = await getSite();
    return <Story story={story} />;
};

/** Results include meals, so it doesn't say recipes. */
const countLabel = (n: number) => (n === 1 ? "1 fits." : n ? `${n} fit.` : "none fit.");

/** The answer (add-prompt-search Decision 14): the line, how the request was read, the pick, then what else fits. */
const SearchView = async ({ searchParams }: { searchParams: Params }) => {
    const [vocab, index] = await Promise.all([vocabulary(), getSearchIndex()]);
    const address = decodeAddress((await searchParams) as QueryParams, vocab);
    const id = crypto.randomUUID();
    if (address.mode === "idle") return <Settle id={id} />;

    let read: Interpretation & { q: string | undefined };
    if (address.mode === "request") {
        const [{ apiKey, search: settings }, sent] = [getAiSettings(), await headers()];
        const interpretation = await interpretRequest(address.q, {
            vocab,
            known: knownWords(index, vocab),
            settings,
            apiKey,
            limited: limitsHold(settings),
            visitor: visitorHash(sent.get("x-forwarded-for"), settings.ipSalt),
        });
        const mayShow = mayShowRestatement({
            requestOnly: true,
            via: interpretation.via,
            secFetchSite: sent.get("sec-fetch-site"),
            answerSetting: settings.answer,
        });
        read = { ...interpretation, restatement: mayShow ? interpretation.restatement : null, q: address.q };
    } else {
        read = { filters: address.filters, via: address.via ?? "kw", q: address.q };
    }

    const results = search(index, read.filters);
    const pick = results.at(0);
    const line = answerLine({
        filters: read.filters,
        vocab,
        pick: pick && { name: pick.entry.name },
        via: read.via,
        plainWords: read.plainWords,
        fallback: read.fallback,
        restatement: read.restatement,
    });
    const current = { q: read.q, via: read.via, filters: read.filters };

    return (
        <div className="search-view">
            <Settle id={id} q={read.q} announce={`${line.ask} ${line.reply} ${countLabel(results.length)}`} />
            <Say line={line} />
            <Heard search={current} vocab={vocab} />
            {pick ? (
                <Finds finds={results.map((r) => toFind(r, read.filters, vocab))} pick />
            ) : (
                <Relax search={current} relaxation={relax(index, read.filters, vocab)} />
            )}
            {results.length === 1 && (
                <p className="also-none">
                    nothing else fits that.{" "}
                    <Link className="see" href="/recipes">
                        see all recipes
                    </Link>
                </p>
            )}
            {address.mode === "request" && <ReplaceAddress id={id} search={`?${encodeAddress(current)}`} />}
        </div>
    );
};

/**
 * The home page is the search page (add-prompt-search design.md Decision 4). The two idle screens are in the
 * prerendered shell, and everything that reads the address sits in one Suspense boundary between them, so `/` with no
 * query is served from the shell and a search shows the idle page until its answer streams in.
 */
const Home = ({ searchParams }: { searchParams: Params }) => (
    <HomeShell>
        <FirstScreen />
        <Suspense fallback={null}>
            <SearchView searchParams={searchParams} />
        </Suspense>
        <TypingResults />
        <WhyThisExists />
        <Snapping />
    </HomeShell>
);

export default Home;
