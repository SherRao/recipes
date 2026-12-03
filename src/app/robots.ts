import type { MetadataRoute } from "next";

/** Crawlers stay off home page addresses with a query (searches), so they don't spend the AI budget. */
const robots = (): MetadataRoute.Robots => ({ rules: { userAgent: "*", disallow: "/?" } });

export default robots;
