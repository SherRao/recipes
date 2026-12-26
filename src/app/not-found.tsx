import Link from "next/link";

/** The site's not-found page: unknown recipes and categories, and the reserved `_` slug. */
const NotFound = () => (
    <main id="main" tabIndex={-1} className="lost">
        <h1>nothing cooking here.</h1>
        <p>
            that page doesn’t exist, or it got renamed. <Link href="/recipes">see all recipes</Link>.
        </p>
    </main>
);

export default NotFound;
