import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CategoryChips } from "@/components/gallery/CategoryChips";
import { Gallery } from "@/components/gallery/Gallery";
import { RecipeCard } from "@/components/gallery/RecipeCard";
import { Pick, ReadAs, Relax, Say } from "@/components/search/Answer";
import { ReplaceAddress } from "@/components/search/ReplaceAddress";
import { Examples, SearchBox } from "@/components/search/SearchBox";
import { getCategories, getMeals, getRecipes, getScales, getSite } from "@/content";
import { findRecipe, listedCategories } from "@/content/select";
import { typeset } from "@/content/typeset";
import type { Site } from "@/content/types";
import { getAiSettings } from "@/lib/ai";
import { decodeAddress, encodeAddress, type QueryParams } from "@/search/address";
import { answerLine } from "@/search/answer";
import { buildVocab } from "@/search/filters";
import { interpretRequest, type Interpretation } from "@/search/interpret";
import { knownWords } from "@/search/keyword-parser";
import { relax, search } from "@/search/match";
import { getSearchIndex } from "@/search/search-index";
import { versionLabel, resultHref } from "@/search/results";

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

/** The hero: the site's tagline and intro, then the box. Asking folds the heading away (still the page's h1). */
const Hero = ({
    site,
    q,
    answering,
    children,
}: {
    site: Site;
    q?: string;
    answering: boolean;
    children?: React.ReactNode;
}) => (
    <section className={`intro hero${answering ? " is-answer" : ""}`} aria-labelledby={answering ? "hero-a" : "hero-h"}>
        <div className="hero-head">
            {/* Once an answer shows, the idle hero is hidden, so ids differ between the two. */}
            <h1 id={answering ? "hero-a" : "hero-h"}>{typeset(site.tagline)}</h1>
            <p>{typeset(site.intro)}</p>
        </div>
        <SearchBox q={q} id={answering ? "q-answer" : "q"} />
        {children}
    </section>
);

/**
 * The Gallery with the box above it: the home page with no query. It's in the prerendered shell; once an answer has
 * streamed in after it, it's hidden (search.css), so the idle page never renders twice.
 */
const Idle = async () => {
    const [site, categories, scales, recipes, meals] = await Promise.all([
        getSite(),
        getCategories(),
        getScales(),
        getRecipes(),
        getMeals(),
    ]);
    return (
        <div className="idle">
            <Hero site={site} answering={false}>
                <Examples />
            </Hero>
            <CategoryChips categories={listedCategories(categories, recipes, meals)} />
            <Gallery categories={categories} recipes={recipes} meals={meals} scales={scales} />
        </div>
    );
};

/** The answer (Decision 14): the box with the request, how it was read, the line, the pick, then what else fits. */
const SearchView = async ({ searchParams }: { searchParams: Params }) => {
    const [site, categories, scales, recipes, index, meals] = await Promise.all([
        getSite(),
        getCategories(),
        getScales(),
        getRecipes(),
        getSearchIndex(),
        getMeals(),
    ]);
    const vocab = buildVocab(categories, scales);
    const address = decodeAddress((await searchParams) as QueryParams, vocab);
    if (address.mode === "idle") return null;

    let read: Interpretation & { q: string | undefined };
    if (address.mode === "request") {
        const settings = getAiSettings();
        const interpretation = await interpretRequest(address.q, {
            vocab,
            known: knownWords(index, vocab),
            settings: settings.search,
            apiKey: settings.apiKey,
            sharedStores: !process.env.VERCEL || Boolean(process.env.DATABASE_URL),
        });
        read = { ...interpretation, q: address.q };
    } else {
        read = { filters: address.filters, via: address.via ?? "kw", q: address.q };
    }

    const results = search(index, read.filters);
    const [pick, ...others] = results;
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
            <Hero site={site} q={read.q} answering>
                <ReadAs search={current} vocab={vocab} />
                <div className="answer">
                    <Say line={line} />
                    {pick ? (
                        <Pick result={pick} filters={read.filters} vocab={vocab} />
                    ) : (
                        <Relax search={current} relaxation={relax(index, read.filters, vocab)} />
                    )}
                </div>
            </Hero>
            {/* No chip is the current page: a search isn't "everything" or a category. */}
            <CategoryChips categories={listedCategories(categories, recipes, meals)} current="" />
            {pick && (
                <section className="also" aria-labelledby="also-h">
                    {others.length ? (
                        <>
                            <h2 id="also-h">
                                {others.length === 1 ? "this one fits too" : `${others.length} more that fit`}
                            </h2>
                            <div className="grid is-filtered">
                                {others.map((r, i) => {
                                    // TODO(add-meals): meals as results get the meal card.
                                    const recipe = findRecipe(r.entry.slug, recipes);
                                    return recipe ? (
                                        <RecipeCard
                                            key={r.entry.slug}
                                            recipe={recipe}
                                            categories={categories}
                                            scales={scales}
                                            eager={i < 4}
                                            version={{
                                                levels: r.combination.levels,
                                                label: versionLabel(r, vocab),
                                                href: resultHref(r, vocab),
                                            }}
                                        />
                                    ) : null;
                                })}
                            </div>
                        </>
                    ) : (
                        <p className="also-none" id="also-h">
                            nothing else fits that.{" "}
                            <Link className="see" href="/">
                                see all
                            </Link>
                        </p>
                    )}
                </section>
            )}
            {address.mode === "request" && <ReplaceAddress search={`?${encodeAddress(current)}`} />}
        </div>
    );
};

/**
 * The home page is the search page (add-prompt-search design.md Decision 4). The idle Gallery is the prerendered
 * shell, and everything that reads the address sits in one Suspense boundary after it, so `/` with no query is
 * served from the shell and a search shows the idle page until its answer streams in.
 */
const Home = ({ searchParams }: { searchParams: Params }) => (
    <main id="main" tabIndex={-1} className="home">
        <Idle />
        <Suspense fallback={null}>
            <SearchView searchParams={searchParams} />
        </Suspense>
    </main>
);

export default Home;
