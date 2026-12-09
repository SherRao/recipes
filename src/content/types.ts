import type { z } from "zod";
import type {
    addedLineSchema,
    categorySchema,
    detailsSchema,
    ingredientSchema,
    levelSchema,
    mealDetailsSchema,
    mealOptionSchema,
    mealSchema,
    mealSlotSchema,
    noteSchema,
    overrideSchema,
    photoSchema,
    planStepSchema,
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
export type AddedLine = z.infer<typeof addedLineSchema>;
export type MealOption = z.infer<typeof mealOptionSchema>;
export type MealSlot = z.infer<typeof mealSlotSchema>;
export type PlanStep = z.infer<typeof planStepSchema>;
export type MealDetails = z.infer<typeof mealDetailsSchema>;
export type Meal = z.infer<typeof mealSchema>;

/** The chosen level of each scale, by scale id: `{ richness: "fat-ass", heat: "mild" }`. */
export type Chosen = Record<string, string>;
