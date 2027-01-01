import Link from "next/link";
import { common } from "@/content/en/common";
import { notFound } from "@/content/en/not-found";

/** The site's not-found page: unknown recipes and categories, and the reserved `_` slug. */
const NotFound = () => (
    <main id="main" tabIndex={-1} className="lost">
        <h1>{notFound.title}</h1>
        <p>
            {notFound.body} <Link href="/recipes">{common.seeAllRecipes}</Link>.
        </p>
    </main>
);

export default NotFound;
