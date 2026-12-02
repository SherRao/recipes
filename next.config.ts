import type { NextConfig } from "next";
import { blobStoreHost } from "./src/lib/blob-host";

const blobHost = blobStoreHost();

/**
 * The public site's Content-Security-Policy. Inline scripts and styles have to be allowed: nonces would need every
 * page rendered per request, and pages are prerendered. Images come from this site (next/image, the fixtures and local
 * uploads) or this site's own Blob store. Development needs eval for React's debugging.
 */
const contentSecurityPolicy = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data:${blobHost ? ` https://${blobHost}` : ""}`,
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
    // The Playwright API server runs from its own copy of the build, so its edits can't reach the public one.
    ...(process.env.NEXT_DIST_DIR && { distDir: process.env.NEXT_DIST_DIR }),
    // Content reads are cached with 'use cache' and expired by tag when the owner saves (see src/content).
    cacheComponents: true,
    // Off on purpose: with it on (Next 16.4), the first load of a prerendered dish page after a save's
    // revalidateTag(tag, { expire: 0 }) still serves the old page, and edits must be live on the next page load.
    partialPrefetching: false,

    headers: async () => [
        {
            source: "/:path*",
            headers: [
                // The browser goes by the declared type, and never reads a file as a page or a script.
                { key: "X-Content-Type-Options", value: "nosniff" },
                // Other sites see that a visitor came from here, but not which page.
                { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
                { key: "X-Frame-Options", value: "DENY" },
                { key: "Content-Security-Policy", value: contentSecurityPolicy },
            ],
        },
    ],

    images: {
        formats: ["image/avif", "image/webp"],
        // Photos uploaded from the admin panel live in this site's Blob store. Only that store: a wildcard would let
        // anyone's Blob files use this site's image optimizer and its quota.
        remotePatterns: blobHost ? [{ protocol: "https", hostname: blobHost }] : [],
        // Locally on fixtures, uploads are served by this site at /uploads, and fixture photos from /fixtures.
        localPatterns: [
            { pathname: "/fixtures/**", search: "" },
            { pathname: "/uploads/**", search: "" },
        ],
    },
};

export default nextConfig;
