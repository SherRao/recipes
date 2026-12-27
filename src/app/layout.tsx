import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { HeaderSearch } from "@/components/search/HeaderSearch";
import { getSite, getSiteName } from "@/content";
import { typeset } from "@/content/typeset";
import { bricolage, caveat } from "./fonts";
import "./globals.css";
import "@/styles/gallery.css";
import "@/styles/dish.css";
import "@/styles/meal.css";
import "@/styles/search.css";
import "@/styles/home.css";

export const generateMetadata = async (): Promise<Metadata> => {
    try {
        const site = await getSite();
        return {
            metadataBase: new URL(site.url),
            title: { default: typeset(site.name), template: `%s · ${typeset(site.name)}` },
            description: typeset(site.description),
            openGraph: { siteName: typeset(site.name), type: "website" },
        };
    } catch {
        return { title: "recipes" };
    }
};

export const viewport: Viewport = {
    themeColor: [
        { media: "(prefers-color-scheme: light)", color: "#ffffff" },
        { media: "(prefers-color-scheme: dark)", color: "#131314" },
    ],
};

const RootLayout = async ({ children }: Readonly<{ children: React.ReactNode }>) => {
    const name = typeset(await getSiteName());
    return (
        // The home page's intro sets an attribute here before hydration.
        <html lang="en" className={`${bricolage.variable} ${caveat.variable}`} suppressHydrationWarning>
            <body>
                <a className="skip" href="#main">
                    skip to the food
                </a>
                <div className="wrap">
                    <header className="top">
                        <Link className="wordmark" href="/">
                            {name}
                        </Link>
                        <HeaderSearch />
                    </header>
                    {children}
                    <footer className="foot">
                        <p className="credit">
                            built by{" "}
                            <a className="dotted credit-name" href="https://github.com/SherRao">
                                nausher rao
                            </a>
                            , © 2026
                        </p>
                    </footer>
                </div>
                <SpeedInsights />
                <Analytics />
            </body>
        </html>
    );
};

export default RootLayout;
