import type { Metadata } from "next";
import { CategoryChips } from "@/components/gallery/CategoryChips";
import { Gallery } from "@/components/gallery/Gallery";
import { getCategories, getRecipes, getScales, getSite } from "@/content";
import { listedCategories } from "@/content/select";
import { typeset } from "@/content/typeset";

export const generateMetadata = async (): Promise<Metadata> => {
    const site = await getSite();
    const [name, description] = [typeset(site.name), typeset(site.description)];
    return {
        title: { absolute: name },
        description,
        openGraph: { title: name, description, url: "/" },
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
                <h1>{typeset(site.tagline)}</h1>
                <p>{typeset(site.intro)}</p>
            </section>
            <CategoryChips categories={shown} />
            <Gallery categories={categories} recipes={recipes} scales={scales} />
        </main>
    );
};

export default Home;
