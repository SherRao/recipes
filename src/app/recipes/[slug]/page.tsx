import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DishView } from "@/components/dish/DishView";
import { getCategories, getMeals, getRecipes, getScales } from "@/content";
import { partOf, usableMeal } from "@/content/meals";
import { scalesOf } from "@/content/scales";
import { excerpt, findRecipe, mainCategory } from "@/content/select";
import { typeset } from "@/content/typeset";

/**
 * Every recipe's slug, so known dish pages are prerendered. Cache Components fails the build on an empty list, so with
 * no recipes it returns a reserved slug that renders not-found.
 */
export const generateStaticParams = async () => {
    const recipes = await getRecipes();
    return recipes.length ? recipes.map((r) => ({ slug: r.slug })) : [{ slug: "_" }];
};

export const generateMetadata = async ({ params }: PageProps<"/recipes/[slug]">): Promise<Metadata> => {
    const { slug } = await params;
    const recipe = findRecipe(slug, await getRecipes());
    if (!recipe) return {};
    const description = typeset(excerpt(recipe.story));
    const title = typeset(recipe.name);
    return {
        title,
        description,
        openGraph: {
            type: "article",
            title,
            description,
            url: `/recipes/${slug}`,
            images: [{ url: recipe.photo.src, alt: recipe.photo.alt }],
        },
        alternates: { canonical: `/recipes/${slug}` },
    };
};

/**
 * A recipe's dish page (design.md Decision 10). The server passes the whole recipe and the scales it uses; the dish
 * view renders the default version, then the version in the address once its scripts run.
 */
const RecipePage = async ({ params }: PageProps<"/recipes/[slug]">) => {
    const { slug } = await params;
    const [recipes, categories, scales, stored] = await Promise.all([
        getRecipes(),
        getCategories(),
        getScales(),
        getMeals(),
    ]);
    const recipe = findRecipe(slug, recipes);
    if (!recipe) notFound();
    const category = mainCategory(recipe, categories);
    const meals = partOf(
        recipe.slug,
        stored.map((m) => usableMeal(m, recipes)),
    );
    return (
        <main id="main" tabIndex={-1} className="dish-page">
            <DishView
                recipe={recipe}
                scales={scalesOf(recipe, scales)}
                category={category ? { slug: category.slug, short: category.short } : null}
                partOf={meals}
            />
        </main>
    );
};

export default RecipePage;
