import localFont from "next/font/local";

/** Bricolage Grotesque, the prototypes' face (SIL OFL 1.1, licence next to the file). One variable file, 200 to 800. */
export const bricolage = localFont({
    src: "./fonts/bricolage-grotesque.woff2",
    weight: "200 800",
    display: "swap",
    variable: "--font-sans",
});

/** Caveat (SIL OFL 1.1, licence next to the file), for one thing: "top picks" on the home page. */
export const caveat = localFont({
    src: "./fonts/caveat.woff2",
    weight: "500",
    display: "swap",
    variable: "--font-hand",
    adjustFontFallback: false,
    fallback: ["cursive"],
});
