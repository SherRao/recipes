import type { z } from "zod";
import type {
    categorySchema,
    detailsSchema,
    ingredientSchema,
    levelSchema,
    noteSchema,
    overrideSchema,
    photoSchema,
    pointSchema,
    recipeSchema,
    scaleSchema,
    siteSchema,
    stepSchema,
} from "./schema";

export type { Content, SectionData, SectionKey } from "./schema";

export type Site = z.infer<typeof siteSchema>;
export type Category = z.infer<typeof categorySchema>;
export type Level = z.infer<typeof levelSchema>;
export type Scale = z.infer<typeof scaleSchema>;
export type Point = z.infer<typeof pointSchema>;
export type Photo = z.infer<typeof photoSchema>;
export type Details = z.infer<typeof detailsSchema>;
export type Ingredient = z.infer<typeof ingredientSchema>;
export type Step = z.infer<typeof stepSchema>;
export type LevelNote = z.infer<typeof noteSchema>;
export type Override = z.infer<typeof overrideSchema>;
export type Recipe = z.infer<typeof recipeSchema>;

/** The chosen level of each scale, by scale id: `{ richness: "fat-ass", heat: "mild" }`. */
export type Chosen = Record<string, string>;
