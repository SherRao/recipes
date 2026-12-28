import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CategoryChips } from "@/components/gallery/CategoryChips";
import { CategoryCards } from "@/components/gallery/Gallery";
import { getCategories, getMeals, getRecipes, getScales } from "@/content";
import { findCategory, listedCategories, listedIn } from "@/content/select";
import { typeset } from "@/content/typeset";
import { getEstimates } from "@/estimates";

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
    const [categories, recipes, meals] = await Promise.all([getCategories(), getRecipes(), getMeals()]);
    const category = findCategory(slug, categories);
    if (!category) return {};
    const first = listedIn(slug, recipes, categories)[0] ?? listedIn(slug, meals, categories)[0];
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
    const [categories, scales, recipes, meals, estimates] = await Promise.all([
        getCategories(),
        getScales(),
        getRecipes(),
        getMeals(),
        getEstimates(),
    ]);
    const category = findCategory(slug, categories);
    if (!category) notFound();
    const shown = listedCategories(categories, [...meals, ...recipes]);
    return (
        <main id="main" tabIndex={-1}>
            <section className="intro is-category">
                <h1>{typeset(category.name)}</h1>
                <p>{typeset(category.blurb)}</p>
            </section>
            <CategoryChips categories={shown} current={slug} />
            {shown.includes(category) ? (
                <CategoryCards
                    slug={slug}
                    categories={categories}
                    recipes={recipes}
                    meals={meals}
                    scales={scales}
                    estimates={estimates}
                />
            ) : (
                <p className="empty">nothing here yet. give it a week.</p>
            )}
        </main>
    );
};

export default CategoryPage;
