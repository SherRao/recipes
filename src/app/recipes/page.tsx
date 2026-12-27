import type { Metadata } from "next";
import { CategoryChips } from "@/components/gallery/CategoryChips";
import { Gallery } from "@/components/gallery/Gallery";
import { getCategories, getMeals, getRecipes, getScales, getSite } from "@/content";
import { gallery, listedCategories } from "@/content/select";
import { typeset } from "@/content/typeset";
import { getEstimates } from "@/estimates";

const TITLE = "all recipes";

export const generateMetadata = async (): Promise<Metadata> => {
    const [site, categories, recipes, meals] = await Promise.all([
        getSite(),
        getCategories(),
        getRecipes(),
        getMeals(),
    ]);
    const description = typeset(site.tagline);
    const group = gallery(categories, recipes, meals)[0];
    const first = group?.recipes[0] ?? group?.meals[0];
    return {
        title: TITLE,
        description,
        openGraph: {
            title: TITLE,
            description,
            url: "/recipes",
            images: first ? [{ url: first.photo.src, alt: first.photo.alt }] : undefined,
        },
        alternates: { canonical: "/recipes" },
    };
};

/** Everything listed in a category, grouped by the owner's categories (redesign-home-page). */
const AllRecipesPage = async () => {
    const [site, categories, scales, recipes, meals, estimates] = await Promise.all([
        getSite(),
        getCategories(),
        getScales(),
        getRecipes(),
        getMeals(),
        getEstimates(),
    ]);
    return (
        <main id="main" tabIndex={-1}>
            <section className="intro is-category">
                <h1>{TITLE}</h1>
                <p>
                    {typeset(site.tagline)} {typeset(site.intro)}
                </p>
            </section>
            <CategoryChips categories={listedCategories(categories, [...meals, ...recipes])} />
            <Gallery categories={categories} recipes={recipes} meals={meals} scales={scales} estimates={estimates} />
        </main>
    );
};

export default AllRecipesPage;
