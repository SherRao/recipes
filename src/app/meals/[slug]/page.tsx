import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MealView } from "@/components/dish/MealView";
import { getCategories, getMeals, getPhotoSize, getRecipes, getScales } from "@/content";
import { dishesOf, mealScales, mealServes, usableMeal } from "@/content/meals";
import { excerpt, mainCategory } from "@/content/select";
import { FALLBACK_ASPECT } from "@/content/spots";
import { typeset } from "@/content/typeset";

/** The size the photo is laid out at when its file can't be read: 3:2, like the spot warning assumes. */
const FALLBACK_SIZE = { width: 1500, height: Math.round(1500 / FALLBACK_ASPECT) };

/**
 * Every meal's slug, so meal pages are prerendered. Cache Components fails the build on an empty list, so with no
 * meals it returns a reserved slug that renders not-found.
 */
export const generateStaticParams = async () => {
    const meals = await getMeals();
    return meals.length ? meals.map((m) => ({ slug: m.slug })) : [{ slug: "_" }];
};

const findMeal = async (slug: string) => (await getMeals()).find((m) => m.slug === slug);

export const generateMetadata = async ({ params }: PageProps<"/meals/[slug]">): Promise<Metadata> => {
    const { slug } = await params;
    const meal = await findMeal(slug);
    if (!meal) return {};
    const description = typeset(excerpt(meal.story));
    const title = typeset(meal.name);
    return {
        title,
        description,
        openGraph: {
            type: "article",
            title,
            description,
            url: `/meals/${slug}`,
            images: [{ url: meal.photo.src, alt: meal.photo.alt }],
        },
        alternates: { canonical: `/meals/${slug}` },
    };
};

/**
 * A meal's dish page (add-meals design.md Decision 5). The server passes the meal, every recipe any of its options
 * uses (so swaps need no fetch) and their scales, and the photo's size; the view renders the default plate, then the
 * plate in the address once its scripts run.
 */
const MealPage = async ({ params }: PageProps<"/meals/[slug]">) => {
    const { slug } = await params;
    const [meals, recipes, categories, scales] = await Promise.all([
        getMeals(),
        getRecipes(),
        getCategories(),
        getScales(),
    ]);
    const stored = meals.find((m) => m.slug === slug);
    if (!stored) notFound();
    const meal = usableMeal(stored, recipes);
    const dishes = dishesOf(meal, recipes);
    const category = mainCategory(meal, categories);
    const size = (await getPhotoSize(meal.photo.src)) ?? FALLBACK_SIZE;
    return (
        <main id="main" tabIndex={-1} className="dish-page meal-page">
            <MealView
                meal={meal}
                recipes={[...dishes.values()]}
                scales={mealScales(meal, dishes, scales)}
                serves={mealServes(meal, dishes)}
                category={category ? { slug: category.slug, short: category.short } : null}
                photoSize={size}
            />
        </main>
    );
};

export default MealPage;
