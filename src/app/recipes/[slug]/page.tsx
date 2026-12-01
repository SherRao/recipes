import { notFound } from "next/navigation";
import { getRecipes } from "@/content";
import { findRecipe, paragraphs } from "@/content/select";

/**
 * Every recipe's slug, so known dish pages are prerendered. Cache Components fails the build on an empty list, so with
 * no recipes it returns a reserved slug that renders not-found.
 */
export const generateStaticParams = async () => {
    const recipes = await getRecipes();
    return recipes.length ? recipes.map((r) => ({ slug: r.slug })) : [{ slug: "_" }];
};

const RecipePage = async ({ params }: PageProps<"/recipes/[slug]">) => {
    const { slug } = await params;
    const recipe = findRecipe(slug, await getRecipes());
    if (!recipe) notFound();
    return (
        <main>
            <h1>{recipe.name}</h1>
            {paragraphs(recipe.story).map((p) => (
                <p key={p}>{p}</p>
            ))}
        </main>
    );
};

export default RecipePage;
