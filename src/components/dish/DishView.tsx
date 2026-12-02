"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { costLabel, formatCost, formatHours, formatMinutes, NBSP } from "@/content/format";
import { formatAmount } from "@/content/quantities";
import { levelNotes, noteFor, resolveDetails, shownLines } from "@/content/scales";
import { paragraphs } from "@/content/select";
import { titleParts, type TitlePart } from "@/content/title";
import { typeset } from "@/content/typeset";
import type { Category, Details, Recipe, Scale } from "@/content/types";
import { readVersion, servingsRange, versionAnnouncement, writeVersion, type Version } from "@/content/version";
import { matches, NARROW, replaceSearch, useHydrated, useSearch } from "./browser";
import { PhotoCrop } from "./PhotoCrop";
import { TitleSentence, wordKey } from "./TitleSentence";
import { WordMenu, type MenuSpec, type OpenMenu } from "./WordMenu";

type Props = {
    recipe: Recipe;
    /** The scales the recipe uses, in its order. */
    scales: Scale[];
    /** Its main category, or null. */
    category: Pick<Category, "slug" | "short"> | null;
};

/** Time and cost, for the muted line above the title. */
const Facts = ({ details }: { details: Details }) => (
    <>
        {details.totalMinutes !== undefined && <span>{formatMinutes(details.totalMinutes)}</span>}
        {details.cost !== undefined && <Cost cost={details.cost} />}
    </>
);

const Cost = ({ cost }: { cost: 1 | 2 | 3 }) => (
    <span>
        <span aria-hidden="true">{formatCost(cost)}</span>
        <span className="sr-only">{costLabel(cost)}</span>
    </span>
);

/**
 * The details the line above the title doesn't already say (it has time and cost), as one quiet line, or nothing when
 * they're all blank.
 */
const DetailsLine = ({ details }: { details: Details }) => {
    const items = [
        details.handsOnMinutes !== undefined && `${formatMinutes(details.handsOnMinutes)} hands-on`,
        details.travelsWell && "travels well",
        details.holdsHours !== undefined && `holds ${formatHours(details.holdsHours)}`,
    ].filter(Boolean);
    if (!items.length) return null;
    return (
        <p className="details">
            {items.map((item, i) => (
                <span key={i}>{item}</span>
            ))}
        </p>
    );
};

/**
 * The dish page for one recipe (design.md Decision 10): a sentence title whose level words and servings number open
 * menus, the condensed bar that follows the reader, and the lines for the version on screen. It renders the default
 * version first (the prerendered page, a plain sentence without scripts), then reads the address once hydrated.
 */
export const DishView = ({ recipe, scales, category }: Props) => {
    const hydrated = useHydrated();
    const search = useSearch();
    const base = recipe.details.serves;
    const version = useMemo(() => readVersion(search, scales, base), [search, scales, base]);
    const { chosen, serves } = version;

    const [open, setOpen] = useState<OpenMenu | null>(null);
    const [announcement, setAnnouncement] = useState("");
    const [barShown, setBarShown] = useState(false);
    const titleRef = useRef<HTMLHeadingElement>(null);
    const barRef = useRef<HTMLDivElement>(null);

    // The owner's words are typeset (curly quotes); the title's own commas and "for" are already right.
    const parts = titleParts(typeset(recipe.name), scales, chosen, serves).map((p) =>
        p.kind === "level" ? { ...p, text: typeset(p.text) } : p,
    );
    const details = resolveDetails(recipe, chosen);
    const notes = levelNotes(recipe, chosen);
    const ingredients = shownLines(recipe.ingredients, chosen);
    const steps = shownLines(recipe.steps, chosen);

    const menuId = (key: string) => `${recipe.slug}-menu-${key}`;
    const menus: MenuSpec[] = [
        ...scales.map((scale) => ({
            key: scale.id,
            id: menuId(scale.id),
            label: typeset(scale.name),
            current: chosen[scale.id],
            items: scale.levels.map((l) => {
                const note = noteFor(recipe, scale.id, l.id);
                return { value: l.id, name: typeset(l.name), note: note && typeset(note) };
            }),
        })),
        {
            key: "serves",
            id: menuId("serves"),
            label: "Servings",
            current: String(serves),
            items: servingsRange(base).map((n) => ({ value: String(n), name: String(n) })),
        },
    ];

    const close = useCallback(
        (returnFocus: boolean) => {
            if (open && returnFocus) open.invoker.focus({ preventScroll: true });
            setOpen(null);
        },
        [open],
    );

    const pick = (value: string) => {
        if (!open) return;
        const next: Version =
            open.key === "serves"
                ? { chosen, serves: Number(value) }
                : { chosen: { ...chosen, [open.key]: value }, serves };
        replaceSearch(writeVersion(window.location.search, scales, base, next));
        setAnnouncement(versionAnnouncement(scales, next));
        open.invoker.focus({ preventScroll: true });
        setOpen(null);
    };

    // The bar shows while the title is scrolled up out of view.
    useEffect(() => {
        const title = titleRef.current;
        if (!title) return;
        const observer = new IntersectionObserver(([entry]) => {
            const show = !entry.isIntersecting && entry.boundingClientRect.top < 0;
            setBarShown(show);
            // A menu opened from the bar closes with it.
            if (!show) setOpen((current) => (current && barRef.current?.contains(current.invoker) ? null : current));
        });
        observer.observe(title);
        return () => observer.disconnect();
    }, []);

    /** A word of the title, as a menu button. `where` keeps the title's and the bar's buttons apart. */
    const word = (where: string) => {
        const Word = (part: Exclude<TitlePart, { kind: "text" }>) => {
            const key = wordKey(part);
            const expanded = open?.key === key && open.invoker.dataset.where === where;
            const openFrom = (button: HTMLButtonElement, focus: OpenMenu["focus"]) =>
                setOpen({ key, invoker: button, focus, sheet: matches(NARROW) });
            return (
                <button
                    type="button"
                    className="tok"
                    data-where={where}
                    aria-haspopup="menu"
                    aria-expanded={expanded}
                    aria-controls={menuId(key)}
                    onClick={(e) => (expanded ? close(false) : openFrom(e.currentTarget, "checked"))}
                    onKeyDown={(e) => {
                        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                            e.preventDefault();
                            openFrom(e.currentTarget, e.key === "ArrowUp" ? "last" : "checked");
                        }
                    }}
                >
                    {part.text}
                </button>
            );
        };
        return Word;
    };

    const story = paragraphs(recipe.story).map(typeset);
    const scaled = serves !== base;

    return (
        <>
            <div className="hero-grid">
                <div className="hero-text">
                    <header className="hero">
                        {(category || details.totalMinutes !== undefined || details.cost !== undefined) && (
                            <p className="kick">
                                {category && (
                                    <Link className="cat" href={`/categories/${category.slug}`}>
                                        {typeset(category.short)}
                                    </Link>
                                )}
                                <Facts details={details} />
                            </p>
                        )}
                        <h1 className="say" ref={titleRef}>
                            <TitleSentence parts={parts} word={hydrated ? word("title") : undefined} />
                        </h1>
                    </header>
                    <div className="lead story">
                        {story.map((p) => (
                            <p key={p}>{p}</p>
                        ))}
                    </div>
                </div>
                <div className="fig-col">
                    <div className="solo">
                        <PhotoCrop photo={recipe.photo} sizes="(max-width: 900px) 100vw, 45vw" load="preload" />
                    </div>
                </div>
            </div>

            <div className="body">
                <DetailsLine details={details} />
                <div className="recipe-cols">
                    <section aria-labelledby="ingredients-h">
                        <h2 className="sec-h" id="ingredients-h">
                            Ingredients
                        </h2>
                        {scaled && <p className="sec-sub">Scaled from {base}.</p>}
                        {notes.length > 0 && (
                            <ul className="lvl-notes">
                                {notes.map((n) => {
                                    const scale = scales.find((s) => s.id === n.scale)!;
                                    const level = scale.levels.find((l) => l.id === n.level)!;
                                    return (
                                        <li key={n.scale}>
                                            <b>{typeset(level.name)}:</b> {typeset(n.text)}
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                        <ul className="ing">
                            {ingredients.map((line) => {
                                // The amount and its unit stay on one line: "400 g", not "400" then "g".
                                const amount = [formatAmount(line, base, serves), line.unit].filter(Boolean).join(NBSP);
                                return (
                                    <li key={line.id}>
                                        <span className="q">{amount}</span>{" "}
                                        <span className="t">
                                            {typeset(line.item)}
                                            {line.note && <span className="n">, {typeset(line.note)}</span>}
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                    <section aria-labelledby="method-h">
                        <h2 className="sec-h" id="method-h">
                            Method
                        </h2>
                        {scaled && <p className="sec-sub">Cook times stay the same.</p>}
                        <ol className="steps">
                            {steps.map((step, i) => (
                                <li key={`${i}-${step.text}`}>{typeset(step.text)}</li>
                            ))}
                        </ol>
                    </section>
                </div>
            </div>

            <p className="sr-only" aria-live="polite" aria-atomic="true">
                {announcement}
            </p>

            <div
                ref={barRef}
                className="hbar"
                role="region"
                aria-label="This version"
                data-shown={barShown || undefined}
                inert={!barShown}
                aria-hidden={!barShown}
            >
                <div className="wrap hbar-in">
                    <div className="thumb">
                        <PhotoCrop photo={recipe.photo} sizes="52px" decorative />
                    </div>
                    <p className="say">
                        <TitleSentence parts={parts} word={hydrated ? word("bar") : undefined} />
                    </p>
                </div>
            </div>

            {hydrated &&
                menus.map((spec) => <WordMenu key={spec.key} spec={spec} open={open} onPick={pick} onClose={close} />)}
        </>
    );
};
