import { createHash } from "node:crypto";
import type { Recipe } from "@/content/types";

/** JSON with every object's keys in order and blank ones left out, so the same content always reads the same. */
const canonical = (value: unknown): string => {
    if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
    if (value && typeof value === "object") {
        const entries = Object.entries(value).filter(([, v]) => v !== undefined);
        entries.sort(([a], [b]) => (a < b ? -1 : 1));
        return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
    }
    return JSON.stringify(value);
};

/**
 * What a recipe's estimates were made from (add-prompt-search design.md Decision 9): its words and the owner's own
 * details. When it changes, they're out of date. The photo and categories aren't in it, and neither is the model, so
 * switching models doesn't hide every estimate at once.
 */
export const fingerprint = (recipe: Recipe) => {
    const { name, story, scales, ingredients, steps, details, overrides } = recipe;
    return createHash("sha256")
        .update(canonical({ name, story, scales, ingredients, steps, details, overrides }))
        .digest("hex");
};
