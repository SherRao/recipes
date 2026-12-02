import type { Metadata } from "next";
import { CategoryChips } from "@/components/gallery/CategoryChips";
import { Gallery } from "@/components/gallery/Gallery";
import { getCategories, getRecipes, getScales, getSite } from "@/content";
import { listedCategories } from "@/content/select";

export const generateMetadata = async (): Promise<Metadata> => {
    const site = await getSite();
    return {
        title: { absolute: site.name },
        description: site.description,
        openGraph: { title: site.name, description: site.description, url: "/" },
        alternates: { canonical: "/" },
    };
};

/** The Gallery: the site's intro, the chip row, then each category's header and cards. */
const Home = async () => {
    const [site, categories, scales, recipes] = await Promise.all([
        getSite(),
        getCategories(),
        getScales(),
        getRecipes(),
    ]);
    const shown = listedCategories(categories, recipes);
    return (
        <main id="main" tabIndex={-1}>
            <section className="intro">
                <h1>{site.tagline}</h1>
                <p>{site.intro}</p>
            </section>
            <CategoryChips categories={shown} />
            <Gallery categories={categories} recipes={recipes} scales={scales} />
        </main>
    );
};

export default Home;
