import type { NextConfig } from "next";

/**
 * The public site's Content-Security-Policy. Inline scripts and styles have to be allowed: nonces would need every
 * page rendered per request, and pages are prerendered. Development needs eval for React's debugging.
 */
const contentSecurityPolicy = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
    cacheComponents: true,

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
    },
};

export default nextConfig;
