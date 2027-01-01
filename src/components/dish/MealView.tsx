"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { NBSP } from "@/content/format";
import {
    changedPicks,
    clashLines,
    dishesOf,
    formatShoppingAmounts,
    mealAnnouncement,
    mealDetails,
    mealServes,
    mealTitleParts,
    nudge,
    nudgeParts,
    planSteps,
    plateDishes,
    plateLineParts,
    plateRecipes,
    plateScales,
    readMealVersion,
    shoppingList,
    shortName,
    slotMenu,
    withPick,
    writeMealVersion,
    type DishLine,
    type MealVersion,
} from "@/content/meals";
import type { PhotoSize } from "@/content/photo-size";
import { FALLBACK_ASPECT, placeInsets, plateSpots, type PlateSpot } from "@/content/plate-photo";
import { formatAmount } from "@/content/quantities";
import { noteFor, scalesOf, shownLines } from "@/content/scales";
import { typeset } from "@/content/typeset";
import type { Category, Meal, Recipe, Scale } from "@/content/types";
import { servingsRange, writeVersion } from "@/content/version";
import { replaceSearch, useHydrated, useSearch } from "./browser";
import { Bar, MenuButton, useMenus } from "./menus";
import { DetailsLine, Ingredients, Kicker, LevelNotes, Steps, StoryText, type ShownLine } from "./parts";
import { PlatePhoto, PlateThumb } from "./PlatePhoto";
import { slotKey, TitleSentence, wordKey, type Part, type Word } from "./TitleSentence";
import { WordMenu, type MenuSpec } from "./WordMenu";
import { dish } from "@/content/en/dish";
import { meal as copy } from "@/content/en/meal";
import { fill } from "@/content/template";

type Props = {
    /** The meal, as `usableMeal` leaves it. */
    meal: Meal;
    /** Every recipe any of its options uses, so a swap needs no fetch. */
    recipes: Recipe[];
    /** Every scale any of them uses, in the scales section's order. */
    scales: Scale[];
    /** Its main category, or null. */
    category: Pick<Category, "slug" | "short"> | null;
    /** Its photo's size, or null if it couldn't be read. */
    photoSize: PhotoSize | null;
};

/** A sentence with the owner's words typeset. */
const typesetParts = <P extends Part>(parts: P[]) => parts.map((p) => ({ ...p, text: typeset(p.text) }));

const capitalized = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * A meal's dish page (add-meals design.md Decision 5): the recipe's page plus a plate. The title names only the dishes
 * that were swapped, a quiet line lists them all, and every dish word and every spot on the photo opens its slot's
 * menu. The address holds the whole choice, so everything on screen is worked out from it: the default plate first
 * (the prerendered page), then the address's once hydrated.
 */
export const MealView = ({ meal, recipes, scales, category, photoSize }: Props) => {
    const hydrated = useHydrated();
    const search = useSearch();
    const dishes = useMemo(() => dishesOf(meal, recipes), [meal, recipes]);
    const base = mealServes(meal, dishes);
    const version = useMemo(() => readMealVersion(search, meal, scales, base), [search, meal, scales, base]);
    const { plate, chosen, serves } = version;

    const menus = useMenus();
    const { open } = menus;
    const lineRef = useRef<HTMLParagraphElement>(null);
    const [announcement, setAnnouncement] = useState("");
    // Whether the reader has swapped a dish: until then the photo says how, and its insets don't animate.
    const [swapped, setSwapped] = useState(false);

    const used = plateScales(meal, plate, dishes, scales);
    const title = typesetParts(mealTitleParts(meal, plate, dishes, used, chosen, serves));
    const line = typesetParts(plateLineParts(meal, plate, dishes));
    const nudged = nudge(meal, plate);
    const details = mealDetails(meal, plate, chosen, dishes);
    const onPlate = plateDishes(meal, plate, dishes, chosen, serves);
    const plan = planSteps(meal, plate);
    const aspect = photoSize ? photoSize.width / photoSize.height : FALLBACK_ASPECT;
    const spots = plateSpots(meal, plate, dishes, scales);
    const placed = placeInsets(
        spots.filter((s) => s.inset),
        aspect,
    );

    const menuId = (key: string) => `${meal.slug}-menu-${key}`;
    const opens = (key: string) => ({ key, id: menuId(key) });

    /** A level's notes from the dishes on the plate, each led by its dish when more than one has one. */
    const notesFor = (scale: string, level: string) => {
        const notes = plateRecipes(meal, plate, dishes).flatMap((recipe) => {
            const text = recipe.scales.includes(scale) && noteFor(recipe, scale, level);
            return text ? [{ recipe, text }] : [];
        });
        if (notes.length < 2) return notes[0] && typeset(notes[0].text);
        return notes.map(({ recipe, text }) => (
            <span key={recipe.slug} className="mi-line">
                {typeset(`${shortName(recipe)}: ${text}`)}
            </span>
        ));
    };

    const specs: MenuSpec[] = [
        ...meal.slots
            .filter((slot) => slot.options.length > 1)
            .map((slot) => ({
                key: slotKey(slot.id),
                id: menuId(slotKey(slot.id)),
                label: typeset(slot.name),
                current: plate[slot.id],
                items: slotMenu(meal, plate, slot.id, dishes).map((o) => ({
                    value: o.recipe,
                    name: typeset(dishes.get(o.recipe)!.name),
                    note: o.labels.length ? typeset(o.labels.join(", ")) : undefined,
                })),
            })),
        ...used.map((scale) => ({
            key: scale.id,
            id: menuId(scale.id),
            label: typeset(scale.name),
            current: chosen[scale.id],
            items: scale.levels.map((l) => ({
                value: l.id,
                name: typeset(l.name),
                note: notesFor(scale.id, l.id),
            })),
        })),
        {
            key: "serves",
            id: menuId("serves"),
            label: dish.servings,
            current: String(serves),
            items: servingsRange(base).map((n) => ({ value: String(n), name: String(n) })),
        },
    ];

    const change = (next: MealVersion) => {
        replaceSearch(writeMealVersion(window.location.search, meal, scales, base, next));
        setAnnouncement(mealAnnouncement(meal, dishes, scales, version, next));
    };

    /** Puts a dish on the plate. If that removes the control it was picked from, focus goes to its slot's word. */
    const pickDish = (recipe: string, slot: string, invoker: HTMLElement) => {
        const inBar = menus.barRef.current?.contains(invoker);
        menus.settle(
            invoker,
            () => {
                change({ ...version, plate: withPick(meal, plate, recipe) });
                setSwapped(true);
            },
            () =>
                inBar
                    ? menus.barRef.current?.querySelector("button")
                    : lineRef.current?.querySelector<HTMLElement>(`[data-menu="${slotKey(slot)}"]`),
        );
    };

    const pick = (value: string) => {
        if (!open) return;
        const slot = meal.slots.find((s) => slotKey(s.id) === open.key);
        if (slot) return pickDish(value, slot.id, open.invoker);
        menus.settle(open.invoker, () =>
            change(
                open.key === "serves"
                    ? { ...version, serves: Number(value) }
                    : { ...version, chosen: { ...chosen, [open.key]: value } },
            ),
        );
    };

    /** A sentence's words as menu buttons; a fixed dish is a plain word. `where` keeps each sentence's apart. */
    const word = (where: string) => {
        const Control = (part: Word & { fixed?: boolean }) => {
            if (part.fixed) return part.text;
            return (
                <>
                    <MenuButton menus={menus} menu={opens(wordKey(part))} where={where}>
                        {part.text}
                    </MenuButton>
                    {part.kind === "dish" && part.slot === nudged?.slot && (
                        <span className="tok-flag" aria-hidden="true" />
                    )}
                </>
            );
        };
        return Control;
    };

    const spotControl: React.ComponentProps<typeof PlatePhoto>["control"] = (spot, props, children) => {
        const recipe = dishes.get(spot.recipe)!;
        if (!spot.opens) {
            return (
                <span key={spot.slot} {...props} data-fixed="" aria-hidden="true">
                    {children}
                </span>
            );
        }
        const scale = spot.opens.kind === "scale" ? spot.opens.scale : null;
        const described = `${capitalized(shortName(recipe))}, ${spot.name.toLowerCase()}: ${recipe.name}`;
        const scaleName = scales.find((s) => s.id === scale)?.name.toLowerCase();
        return (
            <MenuButton
                key={spot.slot}
                menus={menus}
                menu={opens(scale ?? slotKey(spot.slot))}
                where={`photo:${spot.slot}`}
                label={typeset(
                    scale
                        ? fill(copy.spot.changeScale, { dish: described, scale: String(scaleName) })
                        : fill(copy.spot.change, {
                              dish: described,
                              where: spot.inset ? copy.spot.notInPhoto : copy.spot.inPhoto,
                          }),
                )}
                {...props}
            >
                {children}
            </MenuButton>
        );
    };

    /** The dishes the open menu could put on the photo. */
    const upcoming = (openSlot: PlateSpot | undefined) =>
        meal.slots
            .find((s) => s.id === openSlot?.slot)
            ?.options.filter((o) => !o.default)
            .map((o) => dishes.get(o.recipe)!.photo) ?? [];

    const shown = (l: DishLine): ShownLine => ({
        // A meal can add a line with the same id as one of the recipe's own.
        key: `${l.added ? "added" : "own"}:${l.id}`,
        amount: [formatAmount(l, 1, 1), l.unit].filter(Boolean).join(NBSP),
        item: l.item,
        note: l.note,
        change: l.skipped
            ? { kind: "skipped", says: typeset(fill(copy.line.skipped, { meal: meal.name })) }
            : l.added
              ? { kind: "added", says: typeset(fill(copy.line.added, { meal: meal.name })) }
              : undefined,
    });

    const swappable = spots.some((s) => s.opens?.kind === "slot");

    return (
        <>
            <div className="hero-grid">
                <div className="hero-text">
                    <header className="hero">
                        <Kicker category={category} details={details} />
                        <h1 className="say" ref={menus.titleRef}>
                            <TitleSentence parts={title} word={hydrated ? word("title") : undefined} />
                        </h1>
                        <p className="plate-line" ref={lineRef}>
                            <TitleSentence parts={line} word={hydrated ? word("line") : undefined} />
                        </p>
                        {nudged && (
                            <p className="nudge">
                                <span className="tok-flag" aria-hidden="true" />
                                {typesetParts(nudgeParts(meal, nudged, dishes)).map((part, i) =>
                                    part.kind === "dish" ? (
                                        <button
                                            key={part.recipe}
                                            type="button"
                                            className="nudge-pick"
                                            onClick={(e) => pickDish(part.recipe, part.slot, e.currentTarget)}
                                        >
                                            {part.text}
                                        </button>
                                    ) : (
                                        <span key={`text-${i}`}>{part.text}</span>
                                    ),
                                )}
                            </p>
                        )}
                        {clashLines(meal, plate, dishes).map((clash) => (
                            <p key={`${clash.a} ${clash.b}`} className="clash">
                                {typeset(clash.text)}
                            </p>
                        ))}
                    </header>
                    <div className="lead story">
                        <StoryText story={meal.story} />
                    </div>
                </div>
                <div className="fig-col">
                    <PlatePhoto
                        photo={meal.photo}
                        size={photoSize}
                        aspect={aspect}
                        spots={spots}
                        placed={placed}
                        moves={swapped}
                        labels={Object.fromEntries(
                            spots.map((s) => [s.slot, typeset(shortName(dishes.get(s.recipe)!))]),
                        )}
                        flagged={nudged?.slot}
                        upcoming={upcoming(spots.find((s) => slotKey(s.slot) === open?.key))}
                        control={hydrated ? spotControl : undefined}
                    />
                    {swappable && (
                        <p
                            className="spot-hint"
                            data-gone={!hydrated || swapped || changedPicks(meal, plate).length > 0 || undefined}
                        >
                            {copy.spot.hint}
                        </p>
                    )}
                </div>
            </div>

            <div className="body">
                <DetailsLine details={details} />
                {plan.length > 0 && (
                    <section aria-labelledby="plan-h">
                        <h2 className="sec-h" id="plan-h">
                            {copy.gamePlan}
                        </h2>
                        <Steps steps={plan} />
                    </section>
                )}
                <section aria-labelledby="dishes-h">
                    <h2 className="sec-h" id="dishes-h">
                        {copy.dishes}
                    </h2>
                    {serves !== base && (
                        <p className="sec-sub">{`${fill(dish.scaledFrom, { count: base })} ${dish.cookTimesSame}`}</p>
                    )}
                    {onPlate.map(({ slot, option, recipe, lines }) => {
                        const own = scalesOf(recipe, scales);
                        const at = writeVersion("", own, recipe.details.serves, {
                            chosen,
                            serves: recipe.details.serves,
                        });
                        return (
                            <article key={slot.id} className="dish" aria-labelledby={`dish-${slot.id}`}>
                                <p className="dish-slot">{typeset(slot.name)}</p>
                                <h3 className="dish-name" id={`dish-${slot.id}`}>
                                    <Link href={`/recipes/${recipe.slug}${at}`}>{typeset(recipe.name)}</Link>
                                </h3>
                                <LevelNotes recipe={recipe} scales={own} chosen={chosen} />
                                {option.note && (
                                    <p className="in-meal">
                                        {typeset(fill(copy.optionNote, { meal: meal.name, note: option.note }))}
                                    </p>
                                )}
                                <div className="recipe-cols">
                                    <div>
                                        <h4 className="dish-h">{dish.ingredients}</h4>
                                        <Ingredients lines={lines.map(shown)} />
                                    </div>
                                    <div>
                                        <h4 className="dish-h">{dish.method}</h4>
                                        <Steps steps={shownLines(recipe.steps, chosen)} />
                                    </div>
                                </div>
                                {slot.options.length > 1 && (
                                    <noscript>
                                        <p className="dish-others">
                                            {copy.otherOptions}{" "}
                                            {slot.options
                                                .filter((o) => o.recipe !== recipe.slug)
                                                .map((o, i) => (
                                                    <span key={o.recipe}>
                                                        {i > 0 && ", "}
                                                        <a href={`/recipes/${o.recipe}`}>
                                                            {typeset(dishes.get(o.recipe)!.name)}
                                                        </a>
                                                    </span>
                                                ))}
                                        </p>
                                    </noscript>
                                )}
                            </article>
                        );
                    })}
                </section>
                <section aria-labelledby="shopping-h">
                    <h2 className="sec-h" id="shopping-h">
                        {copy.shoppingList}
                    </h2>
                    <div className="shopping">
                        <Ingredients
                            lines={shoppingList(onPlate.flatMap((d) => d.lines)).map((entry) => ({
                                key: entry.item.toLowerCase(),
                                amount: formatShoppingAmounts(entry),
                                item: entry.item,
                            }))}
                        />
                    </div>
                </section>
            </div>

            <p className="sr-only" aria-live="polite" aria-atomic="true">
                {announcement}
            </p>

            <Bar menus={menus} thumb={<PlateThumb photo={meal.photo} aspect={aspect} spots={spots} placed={placed} />}>
                <TitleSentence parts={title} word={hydrated ? word("bar") : undefined} />
            </Bar>

            {hydrated &&
                specs.map((spec) => (
                    <WordMenu key={spec.key} spec={spec} open={open} onPick={pick} onClose={menus.close} />
                ))}
        </>
    );
};
