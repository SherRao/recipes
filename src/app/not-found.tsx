import Link from "next/link";

/** The site's not-found page: unknown recipes and categories, and the reserved `_` slug. */
const NotFound = () => (
    <main id="main" tabIndex={-1} className="lost">
        <h1>nothing cooking here.</h1>
        <p>
            that page doesn&apos;t exist, or it got renamed. <Link href="/">see everything</Link>.
        </p>
    </main>
);

export default NotFound;
