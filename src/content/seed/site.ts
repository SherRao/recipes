import { HOME_WORDS } from "@/content/en/home-words";
import type { Site } from "@/content/types";

export const site: Site = {
    name: "recipes",
    tagline: "things i cook, sorted by how i actually think about them.",
    intro: "by vibe, not cuisine, and every recipe goes from healthy to fat-ass, mild to unhinged.",
    ...HOME_WORDS,
    description: "Things I cook, sorted by how I actually think about them.",
    url: "https://recipes.sherrao.tech",
};
