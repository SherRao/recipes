"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
    clashLines,
    mealDetails,
    mealTitleParts,
    nudge,
    nudgeParts,
    planSteps,
    plateDishes,
    plateLineParts,
    plateScales,
    readMealVersion,
    shoppingList,
    shortName,
    slotMenu,
    swapAnnouncement,
    withPick,
    writeMealVersion,
    type MealVersion,
} from "@/content/meals";
import { placeInsets, plateSpots, spotLabel, type PlateSpot } from "@/content/plate-photo";
import { noteFor } from "@/content/scales";
import { paragraphs } from "@/content/select";
import { typeset } from "@/content/typeset";
import type { Category, Meal, Recipe, Scale } from "@/content/types";
import { servingsRange, versionAnnouncement } from "@/content/version";
import { matches, NARROW, replaceSearch, useHydrated, useSearch } from "./browser";
import { Facts, hasFacts } from "./Facts";
import { MealBody } from "./MealBody";
import { PlatePhoto, PlateThumb, type SpotControl } from "./PlatePhoto";
import { TitleSentence, wordKey, type WordPart } from "./TitleSentence";
import { WordMenu, type MenuSpec, type MenuTag, type OpenMenu } from "./WordMenu";

type Props = {
    /** The meal, as the page can show it (`usableMeal`). */
    meal: Meal;
    /** Every recipe any of its options uses, so swaps need no fetch. */
    recipes: Recipe[];
    /** Every scale any of its options uses, in the scales section's order (`mealScales`). */
    scales: Scale[];
    /** The servings it's written for (`mealServes`). */
    serves: number;
    /** Its main category, or null. */
    category: Pick<Category, "slug" | "short"> | null;
    /** The photo's pixel size, so it takes its place before it loads. */
    photoSize: { width: number; height: number };
};

/** Capitalized, for a sentence's start. */
const capital = (text: string) => `${text[0]?.toUpperCase() ?? ""}${text.slice(1)}`;

/**
 * A meal's dish page (add-meals design.md Decisions 5, 6 and 11): the recipe dish page with the plate. The title names
 * the dishes that differ from the default plate; the plate line names them all; the nudge suggests what goes with a
 * pick; the photo's spots open the same slot menus. Every way in drives one state, kept in the address. It renders the
 * default plate first (the prerendered page, plain text and a photo without spots when scripts don't run), then reads
 * the address once hydrated.
 */
export const MealView = ({ meal, recipes, scales, serves: base, category, photoSize }: Props) => {
    const hydrated = useHydrated();
    const search = useSearch();
    const dishes = useMemo(() => new Map(recipes.map((r) => [r.slug, r])), [recipes]);
    const version = useMemo(() => readMealVersion(search, meal, scales, base), [search, meal, scales, base]);
    const { plate, chosen, serves } = version;

    const [open, setOpen] = useState<OpenMenu | null>(null);
    const [announcement, setAnnouncement] = useState("");
    const [barShown, setBarShown] = useState(false);
    // The hint under the photo goes after the first swap.
    const [swapped, setSwapped] = useState(false);
    const titleRef = useRef<HTMLHeadingElement>(null);
    const barRef = useRef<HTMLDivElement>(null);
    // After a pick, focus goes back to the word that opened the menu, or its twin if that word went away.
    const refocus = useRef<{ key: string; where: string; invoker: HTMLButtonElement } | null>(null);

    const name = typeset(meal.name);
    const onPlate = plateScales(meal, plate, dishes, scales);
    const title = mealTitleParts({ ...meal, name }, plate, dishes, onPlate, chosen, serves).map((p) =>
        p.kind === "text" || p.kind === "serves" ? p : { ...p, text: typeset(p.text) },
    );
    const plateLine = plateLineParts(meal, plate, dishes).map((p) =>
        p.kind === "dish" ? { ...p, text: typeset(p.text) } : p,
    );
    const found = nudge(meal, plate);
    const nudgeSentence = found ? nudgeParts(meal, found, dishes) : null;
    const clashes = clashLines(meal, plate, dishes);
    const details = mealDetails(meal, plate, chosen, dishes);
    const onTheTable = plateDishes(meal, plate, dishes, chosen, serves);
    const spots = plateSpots(meal, plate, dishes, scales);
    const aspect = photoSize.width / photoSize.height;
    const placed = placeInsets(
        spots.filter((s) => s.inset).map((s) => ({ slot: s.slot, x: s.x, y: s.y })),
        aspect,
    );
    const names = Object.fromEntries(
        spots.map((s) => {
            const recipe = dishes.get(s.recipe);
            return [s.slot, typeset(recipe ? shortName(recipe) : s.recipe)];
        }),
    );

    const menuId = (key: string) => `${meal.slug}-menu-${key}`;
    const menus: MenuSpec[] = [
        ...meal.slots
            .filter((slot) => slot.options.length > 1)
            .map((slot) => ({
                key: `slot-${slot.id}`,
                id: menuId(`slot-${slot.id}`),
                label: typeset(slot.name),
                current: plate[slot.id],
                items: slotMenu(meal, plate, slot.id, dishes).map((option) => {
                    const tags: MenuTag[] = [];
                    const [goes, clash] = [option.goesWith.length > 0, option.clashesWith.length > 0];
                    if (goes) tags.push({ text: typeset(option.labels[0]), tone: "goes" });
                    if (clash) tags.push({ text: typeset(option.labels.at(-1)!), tone: "clash" });
                    return {
                        value: option.recipe,
                        name: typeset(dishes.get(option.recipe)?.name ?? option.recipe),
                        tags,
                    };
                }),
            })),
        ...scales.map((scale) => {
            // Under each level, the notes of the plate's dishes that use the scale.
            const users = onTheTable.filter((d) => d.recipe.scales.includes(scale.id)).map((d) => d.recipe);
            return {
                key: scale.id,
                id: menuId(scale.id),
                label: typeset(scale.name),
                current: chosen[scale.id],
                items: scale.levels.map((level) => {
                    const notes = users.flatMap((r) => {
                        const note = noteFor(r, scale.id, level.id);
                        return note ? [users.length > 1 ? `${capital(shortName(r))}: ${note}` : note] : [];
                    });
                    return {
                        value: level.id,
                        name: typeset(level.name),
                        note: notes.length ? typeset(notes.join(" ")) : undefined,
                    };
                }),
            };
        }),
        {
            key: "serves",
            id: menuId("serves"),
            label: "Servings",
            current: String(serves),
            items: servingsRange(base).map((n) => ({ value: String(n), name: String(n) })),
        },
    ];
    const hasMenu = (key: string) => menus.some((m) => m.key === key);

    /** Changes the state: the address, and what a screen reader hears. */
    const apply = (next: MealVersion, message: string) => {
        replaceSearch(writeMealVersion(window.location.search, meal, scales, base, next));
        setAnnouncement(message);
    };

    /** Puts a recipe on the plate in its slot, from a slot menu or the nudge. */
    const pickDish = (slotId: string, recipe: string) => {
        const next = { ...version, plate: withPick(meal, plate, recipe) };
        if (next.plate[slotId] !== plate[slotId]) setSwapped(true);
        apply(next, swapAnnouncement(meal, next.plate, slotId, dishes));
    };

    const close = useCallback(
        (returnFocus: boolean) => {
            if (open && returnFocus) open.invoker.focus({ preventScroll: true });
            setOpen(null);
        },
        [open],
    );

    const pick = (value: string) => {
        if (!open) return;
        const { key, invoker } = open;
        if (key.startsWith("slot-")) pickDish(key.slice("slot-".length), value);
        else {
            const next =
                key === "serves"
                    ? { ...version, serves: Number(value) }
                    : { ...version, chosen: { ...chosen, [key]: value } };
            apply(next, versionAnnouncement(plateScales(meal, next.plate, dishes, scales), next));
        }
        refocus.current = { key, where: invoker.dataset.where ?? "", invoker };
        setOpen(null);
    };

    // Focus back on the word that opened the menu once the page shows the pick. A title word for a dish that went back
    // to its default is gone, so its twin in the plate line takes focus (or, from the bar, the bar's first word).
    useLayoutEffect(() => {
        const back = refocus.current;
        if (!back) return;
        refocus.current = null;
        const twin = (where: string) =>
            document.querySelector<HTMLButtonElement>(`[data-where="${where}"][data-key="${back.key}"]`);
        const target = back.invoker.isConnected
            ? back.invoker
            : (twin(back.where) ??
              (back.where === "bar" ? barRef.current?.querySelector<HTMLButtonElement>("button") : twin("plate")));
        target?.focus({ preventScroll: true });
    });

    // The bar shows while the title is scrolled up out of view.
    useEffect(() => {
        const heading = titleRef.current;
        if (!heading) return;
        const observer = new IntersectionObserver(([entry]) => {
            const show = !entry.isIntersecting && entry.boundingClientRect.top < 0;
            setBarShown(show);
            // A menu opened from the bar closes with it.
            if (!show) setOpen((current) => (current && barRef.current?.contains(current.invoker) ? null : current));
        });
        observer.observe(heading);
        return () => observer.disconnect();
    }, []);

    /** The props that make a button open a menu: the menu button pattern, with arrow keys opening it too. */
    const opener = (key: string, where: string) => {
        const expanded = open?.key === key && open.invoker.dataset.where === where;
        const openFrom = (button: HTMLButtonElement, focus: OpenMenu["focus"]) =>
            setOpen({ key, invoker: button, focus, sheet: matches(NARROW) });
        return {
            type: "button" as const,
            "data-where": where,
            "data-key": key,
            "aria-haspopup": "menu" as const,
            "aria-expanded": expanded,
            "aria-controls": menuId(key),
            onClick: (e: { currentTarget: HTMLButtonElement }) =>
                expanded ? close(false) : openFrom(e.currentTarget, "checked"),
            onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                    e.preventDefault();
                    openFrom(e.currentTarget, e.key === "ArrowUp" ? "last" : "checked");
                }
            },
        };
    };

    /** A word of a sentence as a menu button. `where` keeps the title's, plate line's and bar's buttons apart. */
    const word = (where: string) => {
        const Word = (part: WordPart & { fixed?: boolean }) => {
            const key = wordKey(part);
            if (part.fixed || !hasMenu(key)) return part.text;
            const dot = part.kind === "dish" && found?.slot === part.slot && where !== "bar";
            return (
                <button className="tok" {...opener(key, where)}>
                    {dot && <span className="dot" aria-hidden="true" />}
                    {part.text}
                </button>
            );
        };
        return Word;
    };

    /** A spot's button: its slot's menu, a fixed dish's first scale's, or none (a plain marker). */
    const spotControl = (spot: PlateSpot): SpotControl | null => {
        if (!spot.opens) return null;
        const key = spot.opens.kind === "slot" ? `slot-${spot.slot}` : spot.opens.scale;
        if (!hasMenu(key)) return null;
        return { ...opener(key, "photo"), "aria-label": spotLabel(spot, dishes, scales) };
    };

    const story = paragraphs(meal.story).map(typeset);
    const interactive = spots.some((s) => s.opens);

    return (
        <>
            <div className="hero-grid">
                <div className="hero-text">
                    <header className="hero">
                        {(category || hasFacts(details)) && (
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
                            <TitleSentence parts={title} word={hydrated ? word("title") : undefined} />
                        </h1>
                        <p className="plate-line">
                            <TitleSentence parts={plateLine} word={hydrated ? word("plate") : undefined} />
                        </p>
                        {nudgeSentence && (
                            <p className="nudge">
                                <span className="dot" aria-hidden="true" />
                                {nudgeSentence.map((part, i) =>
                                    part.kind === "text" || !hydrated ? (
                                        <span key={i}>{typeset(part.text)}</span>
                                    ) : (
                                        <button
                                            key={i}
                                            type="button"
                                            className="nlink"
                                            data-where="nudge"
                                            data-key={`slot-${part.slot}`}
                                            onClick={(e) => {
                                                refocus.current = {
                                                    key: `slot-${part.slot}`,
                                                    where: "nudge",
                                                    invoker: e.currentTarget,
                                                };
                                                pickDish(part.slot, part.recipe);
                                            }}
                                        >
                                            {typeset(part.text)}
                                        </button>
                                    ),
                                )}
                            </p>
                        )}
                        {clashes.map((c) => (
                            <p key={`${c.a}-${c.b}`} className="clash">
                                {typeset(c.text)}
                            </p>
                        ))}
                    </header>
                    <div className="lead story">
                        {story.map((p) => (
                            <p key={p}>{p}</p>
                        ))}
                    </div>
                </div>
                <div className="fig-col">
                    <PlatePhoto
                        photo={meal.photo}
                        width={photoSize.width}
                        height={photoSize.height}
                        spots={hydrated ? spots : []}
                        placed={placed}
                        nudgeSlot={found?.slot}
                        names={names}
                        control={spotControl}
                    />
                    {interactive && !swapped && (
                        // Kept in place (hidden) until the spots are there, so it doesn't push the story down.
                        <p className="fig-note" data-pending={hydrated ? undefined : ""}>
                            <span className="hint-fine">Click</span>
                            <span className="hint-touch">Tap</span> a spot on the photo to swap that dish.
                        </p>
                    )}
                </div>
            </div>

            <MealBody
                mealName={name}
                dishes={onTheTable}
                recipes={dishes}
                scales={scales}
                chosen={chosen}
                details={details}
                steps={planSteps(meal, plate)}
                shopping={shoppingList(onTheTable.flatMap((d) => d.lines))}
                alternatives={!hydrated}
            />

            <p className="sr-only" aria-live="polite" aria-atomic="true">
                {announcement}
            </p>

            <div
                ref={barRef}
                className="hbar"
                role="region"
                aria-label="Your plate"
                data-shown={barShown || undefined}
                inert={!barShown}
                aria-hidden={!barShown}
            >
                <div className="wrap hbar-in">
                    <PlateThumb
                        photo={meal.photo}
                        width={photoSize.width}
                        height={photoSize.height}
                        spots={spots}
                        placed={placed}
                    />
                    <p className="say">
                        <TitleSentence parts={title} word={hydrated ? word("bar") : undefined} />
                    </p>
                </div>
            </div>

            {hydrated &&
                menus.map((spec) => <WordMenu key={spec.key} spec={spec} open={open} onPick={pick} onClose={close} />)}
        </>
    );
};
