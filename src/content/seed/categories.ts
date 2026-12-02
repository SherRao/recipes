import type { Content } from "@/content/types";

/** The owner's five categories, with their exact names, in his order. The blurbs are drafts in his voice. */
export const categories: Content["categories"] = {
    categories: [
        {
            slug: "bougie",
            name: "Foods that are super bougie and annoying to make, but low key impress as fuck.",
            short: "bougie",
            blurb: "the ones i make when someone needs to think i have my life together. worth the dishes. mostly.",
        },
        {
            slug: "instant",
            name: "Foods that involve some sort of instant food or ready to make food, but are still bougie and fancy.",
            short: "instant",
            blurb: "a packet of noodles is a starting point, not a personality.",
        },
        {
            slug: "no-cook",
            name: "Salads and stuff that doesn't involve any actual cooking cooking.",
            short: "no-cook",
            blurb: "knife, bowl, done. the stove stays cold.",
        },
        {
            slug: "mid",
            name: "Foods that low key are kind of mid, but like are comforting and slap.",
            short: "mid but slaps",
            blurb: "nobody's posting these. everybody's going back for seconds.",
        },
        {
            slug: "crowd",
            name: "Foods that are really good to make for a large group of people, are kind of easy to make and impress as well and everyone loves them.",
            short: "crowd",
            blurb: "scales up without falling apart, and people think you tried way harder than you did.",
        },
    ],
};
