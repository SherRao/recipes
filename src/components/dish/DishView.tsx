"use client";

import Link from "next/link";
import { Fragment, useMemo, useState } from "react";
import { NBSP } from "@/content/format";
import type { MealLink } from "@/content/meals";
import { formatAmount } from "@/content/quantities";
import { noteFor, shownLines } from "@/content/scales";
import { titleParts } from "@/content/title";
import { typeset } from "@/content/typeset";
import type { Category, Recipe, Scale } from "@/content/types";
import { readVersion, servingsRange, versionAnnouncement, writeVersion, type Version } from "@/content/version";
import { effectiveDetails, type Estimate } from "@/estimates/effective";
import { replaceSearch, useHydrated, useSearch } from "./browser";
import { Bar, MenuButton, useMenus } from "./menus";
import { DetailsLine, Ingredients, Kicker, LevelNotes, Steps, StoryText } from "./parts";
import { PhotoCrop } from "./PhotoCrop";
import { TitleSentence, wordKey, type Word } from "./TitleSentence";
import { WordMenu, type MenuSpec } from "./WordMenu";

type Props = {
    recipe: Recipe;
    /** The scales the recipe uses, in its order. */
    scales: Scale[];
    /** Its main category, or null. */
    category: Pick<Category, "slug" | "short"> | null;
    /** The meals that offer it, each address opening the meal with it picked. */
    partOf: MealLink[];
    /** Its current estimated details, for the ones the owner left blank. */
    estimate: Estimate | undefined;
};

/**
 * The dish page for one recipe (design.md Decision 10): a sentence title whose level words and servings number open
 * menus, the condensed bar that follows the reader, and the lines for the version on screen. It renders the default
 * version first (the prerendered page, a plain sentence without scripts), then reads the address once hydrated.
 */
export const DishView = ({ recipe, scales, category, partOf, estimate }: Props) => {
    const hydrated = useHydrated();
    const search = useSearch();
    const base = recipe.details.serves;
    const version = useMemo(() => readVersion(search, scales, base), [search, scales, base]);
    const { chosen, serves } = version;

    const menus = useMenus();
    const { open } = menus;
    const [announcement, setAnnouncement] = useState("");

    // The owner's words are typeset (curly quotes); the title's own commas and "for" are already right.
    const parts = titleParts(typeset(recipe.name), scales, chosen, serves).map((p) =>
        p.kind === "level" ? { ...p, text: typeset(p.text) } : p,
    );
    const shown = effectiveDetails(recipe, chosen, estimate);

    const menuId = (key: string) => `${recipe.slug}-menu-${key}`;
    const specs: MenuSpec[] = [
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

    const pick = (value: string) => {
        if (!open) return;
        const next: Version =
            open.key === "serves"
                ? { chosen, serves: Number(value) }
                : { chosen: { ...chosen, [open.key]: value }, serves };
        menus.settle(open.invoker, () => {
            replaceSearch(writeVersion(window.location.search, scales, base, next));
            setAnnouncement(versionAnnouncement(scales, next));
        });
    };

    /** The title's words as menu buttons. `where` keeps the title's and the bar's apart. */
    const word = (where: string) => {
        const Control = (part: Word) => (
            <MenuButton menus={menus} menu={{ key: wordKey(part), id: menuId(wordKey(part)) }} where={where}>
                {part.text}
            </MenuButton>
        );
        return Control;
    };

    const scaled = serves !== base;
    const lines = shownLines(recipe.ingredients, chosen).map((line) => ({
        key: line.id,
        // The amount and its unit stay on one line: "400 g", not "400" then "g".
        amount: [formatAmount(line, base, serves), line.unit].filter(Boolean).join(NBSP),
        item: line.item,
        note: line.note,
    }));

    return (
        <>
            <div className="hero-grid">
                <div className="hero-text">
                    <header className="hero">
                        <Kicker category={category} shown={shown} />
                        <h1 className="say" ref={menus.titleRef}>
                            <TitleSentence parts={parts} word={hydrated ? word("title") : undefined} />
                        </h1>
                    </header>
                    <div className="lead story">
                        <StoryText story={recipe.story} />
                        {partOf.length > 0 && (
                            <p className="part-of">
                                Part of:{" "}
                                {partOf.map((meal, i) => (
                                    <Fragment key={meal.href}>
                                        {i > 0 && ", "}
                                        <Link href={meal.href}>{typeset(meal.name)}</Link>
                                    </Fragment>
                                ))}
                            </p>
                        )}
                    </div>
                </div>
                <div className="fig-col">
                    <div className="solo">
                        <PhotoCrop photo={recipe.photo} sizes="(max-width: 900px) 100vw, 45vw" load="preload" />
                    </div>
                </div>
            </div>

            <div className="body">
                <DetailsLine shown={shown} />
                <div className="recipe-cols">
                    <section aria-labelledby="ingredients-h">
                        <h2 className="sec-h" id="ingredients-h">
                            Ingredients
                        </h2>
                        {scaled && <p className="sec-sub">Scaled from {base}.</p>}
                        <LevelNotes recipe={recipe} scales={scales} chosen={chosen} />
                        <Ingredients lines={lines} />
                    </section>
                    <section aria-labelledby="method-h">
                        <h2 className="sec-h" id="method-h">
                            Method
                        </h2>
                        {scaled && <p className="sec-sub">Cook times stay the same.</p>}
                        <Steps steps={shownLines(recipe.steps, chosen)} />
                    </section>
                </div>
            </div>

            <p className="sr-only" aria-live="polite" aria-atomic="true">
                {announcement}
            </p>

            <Bar menus={menus} thumb={<PhotoCrop photo={recipe.photo} sizes="52px" decorative />}>
                <TitleSentence parts={parts} word={hydrated ? word("bar") : undefined} />
            </Bar>

            {hydrated &&
                specs.map((spec) => (
                    <WordMenu key={spec.key} spec={spec} open={open} onPick={pick} onClose={menus.close} />
                ))}
        </>
    );
};
