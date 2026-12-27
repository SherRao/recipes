import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MealView } from "@/components/dish/MealView";
import { getCategories, getMeals, getPhotoSize, getRecipes, getScales } from "@/content";
import { dishesOf, mealScales, usableMeal } from "@/content/meals";
import { excerpt, findMeal, mainCategory } from "@/content/select";
import { typeset } from "@/content/typeset";
import { getEstimates } from "@/estimates";

/**
 * Every meal's slug, so known meals are prerendered. Cache Components fails the build on an empty list, so with no
 * meals it returns a reserved slug that renders not-found.
 */
export const generateStaticParams = async () => {
    const meals = await getMeals();
    return meals.length ? meals.map((m) => ({ slug: m.slug })) : [{ slug: "_" }];
};

export const generateMetadata = async ({ params }: PageProps<"/meals/[slug]">): Promise<Metadata> => {
    const { slug } = await params;
    const meal = findMeal(slug, await getMeals());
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
 * A meal's dish page (add-meals design.md Decision 5). The server passes the meal and every recipe any of its options
 * uses; the view renders the default plate, then the plate in the address once its scripts run.
 */
const MealPage = async ({ params }: PageProps<"/meals/[slug]">) => {
    const { slug } = await params;
    const [meals, recipes, categories, scales, estimates] = await Promise.all([
        getMeals(),
        getRecipes(),
        getCategories(),
        getScales(),
        getEstimates(),
    ]);
    const stored = findMeal(slug, meals);
    if (!stored) notFound();
    const meal = usableMeal(stored, recipes);
    const dishes = dishesOf(meal, recipes);
    const category = mainCategory(meal, categories);
    return (
        <main id="main" tabIndex={-1} className="dish-page">
            <MealView
                meal={meal}
                recipes={[...dishes.values()]}
                scales={mealScales(meal, dishes, scales)}
                category={category ? { slug: category.slug, short: category.short } : null}
                estimates={Object.fromEntries(Object.entries(estimates).filter(([recipe]) => dishes.has(recipe)))}
                photoSize={await getPhotoSize(meal.photo.src)}
            />
        </main>
    );
};

export default MealPage;
