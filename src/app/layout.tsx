import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { getSite, getSiteName } from "@/content";
import { bricolage } from "./fonts";
import "./globals.css";
import "@/styles/gallery.css";
import "@/styles/dish.css";

export const generateMetadata = async (): Promise<Metadata> => {
    try {
        const site = await getSite();
        return {
            metadataBase: new URL(site.url),
            title: { default: site.name, template: `%s · ${site.name}` },
            description: site.description,
            openGraph: { siteName: site.name, type: "website" },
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
    const name = await getSiteName();
    return (
        <html lang="en" className={bricolage.variable}>
            <body>
                <a className="skip" href="#main">
                    skip to the food
                </a>
                <div className="wrap">
                    <header className="top">
                        <Link className="wordmark" href="/">
                            {name}
                        </Link>
                    </header>
                    {children}
                    <footer className="foot">
                        <p>{name}. things i cook, sorted by how i actually think about them.</p>
                    </footer>
                </div>
            </body>
        </html>
    );
};

export default RootLayout;
