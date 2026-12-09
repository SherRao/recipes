import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CategoryChips } from "@/components/gallery/CategoryChips";
import { CategoryCards } from "@/components/gallery/Gallery";
import { getCategories, getMeals, getRecipes, getScales } from "@/content";
import { findCategory, listedCategories, mealsIn, recipesIn } from "@/content/select";
import { typeset } from "@/content/typeset";

/**
 * Every category's slug, so category pages are prerendered. Cache Components fails the build on an empty list, so
 * with no categories it returns a reserved slug that renders not-found.
 */
export const generateStaticParams = async () => {
    const categories = await getCategories();
    return categories.length ? categories.map((c) => ({ slug: c.slug })) : [{ slug: "_" }];
};

export const generateMetadata = async ({ params }: PageProps<"/categories/[slug]">): Promise<Metadata> => {
    const { slug } = await params;
    const [categories, recipes] = await Promise.all([getCategories(), getRecipes()]);
    const category = findCategory(slug, categories);
    if (!category) return {};
    const first = recipesIn(slug, recipes, categories)[0];
    return {
        title: typeset(category.short),
        description: typeset(category.blurb),
        openGraph: {
            title: typeset(category.name),
            description: typeset(category.blurb),
            url: `/categories/${slug}`,
            images: first ? [{ url: first.photo.src, alt: first.photo.alt }] : undefined,
        },
        alternates: { canonical: `/categories/${slug}` },
    };
};

/** The Gallery narrowed to one category, at its own address. */
const CategoryPage = async ({ params }: PageProps<"/categories/[slug]">) => {
    const { slug } = await params;
    const [categories, scales, recipes, allMeals] = await Promise.all([
        getCategories(),
        getScales(),
        getRecipes(),
        getMeals(),
    ]);
    const category = findCategory(slug, categories);
    if (!category) notFound();
    const listed = recipesIn(slug, recipes, categories);
    const meals = mealsIn(slug, allMeals, categories);
    const shown = listedCategories(categories, recipes, allMeals);
    return (
        <main id="main" tabIndex={-1}>
            <section className="intro is-category">
                <h1>{typeset(category.name)}</h1>
                <p>{typeset(category.blurb)}</p>
            </section>
            <CategoryChips categories={shown} current={slug} />
            {listed.length || meals.length ? (
                <CategoryCards
                    listed={listed}
                    meals={meals}
                    recipes={recipes}
                    categories={categories}
                    scales={scales}
                />
            ) : (
                <p className="empty">nothing here yet. give it a week.</p>
            )}
        </main>
    );
};

export default CategoryPage;
