import localFont from "next/font/local";

/** Bricolage Grotesque, the prototypes' face (SIL OFL 1.1, licence next to the file). One variable file, 200 to 800. */
export const bricolage = localFont({
    src: "./fonts/bricolage-grotesque.woff2",
    weight: "200 800",
    display: "swap",
    variable: "--font-sans",
});
