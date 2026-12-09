import type { Content } from "@/content/types";
import { categories } from "./categories";
import { meals } from "./meals";
import { recipes } from "./recipes";
import { scales } from "./scales";
import { site } from "./site";

/**
 * The site's starting content. The seed script copies it into the database, and the site and tests read it directly
 * when CONTENT_SOURCE=fixtures (the default: CI, Playwright, local development and the rollback path).
 */
export const fixtures: Content = { site, categories, scales, recipes, meals };
