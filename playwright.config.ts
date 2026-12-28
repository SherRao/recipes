import { defineConfig, devices } from "@playwright/test";
import { TEST_API_ENV } from "./tests/e2e/api/content-api";

// Content comes from src/content/seed, so the tests need no database or Blob store. The content API tests sign their
// requests with a test secret (see tests/e2e/api/content-api.ts). The key is blanked because the servers inherit the
// shell's environment, and a test must never reach the real Claude API.
const env = {
    CONTENT_SOURCE: "fixtures",
    DATABASE_URL: "",
    BLOB_READ_WRITE_TOKEN: "",
    ANTHROPIC_API_KEY: "",
    ...TEST_API_ENV,
};

// Runs against the production build so caching, fonts and images behave like the real site.
export default defineConfig({
    testDir: "tests/e2e",
    fullyParallel: true,
    retries: process.env.CI ? 2 : 0,
    reporter: "list",
    // The API tests change content, so they get their own server and run one at a time.
    webServer: [
        {
            command: "pnpm start --port 3200",
            url: "http://localhost:3200",
            reuseExistingServer: !process.env.CI,
            timeout: 120_000,
            env,
        },
        {
            // A copy of the build: the server writes regenerated pages into its build folder, and these tests edit
            // content, so sharing .next would leak their edits into the public server (and into later runs).
            command: "rm -rf .next-api && cp -R .next .next-api && NEXT_DIST_DIR=.next-api pnpm start --port 3210",
            url: "http://localhost:3210",
            reuseExistingServer: !process.env.CI,
            timeout: 120_000,
            // A recipes save here fills blank details with fixed values, with no key and no call.
            env: { ...env, ESTIMATES_AI: "fake" },
        },
        {
            // Search read by the canned parser: no call is made, whatever the key.
            command: "pnpm start --port 3220",
            url: "http://localhost:3220",
            reuseExistingServer: !process.env.CI,
            timeout: 120_000,
            env: { ...env, SEARCH_AI: "fake", ANTHROPIC_API_KEY: "sk-dummy-not-real" },
        },
    ],
    projects: [
        {
            name: "chromium",
            testIgnore: ["api/**", "ai/**"],
            use: {
                ...devices["Desktop Chrome"],
                viewport: { width: 1440, height: 900 },
                baseURL: "http://localhost:3200",
            },
        },
        {
            name: "mobile",
            testIgnore: ["api/**", "ai/**"],
            use: { ...devices["Pixel 7"], baseURL: "http://localhost:3200" },
        },
        {
            name: "ai",
            testMatch: "ai/**/*.spec.ts",
            use: {
                ...devices["Desktop Chrome"],
                viewport: { width: 1440, height: 900 },
                baseURL: "http://localhost:3220",
            },
        },
        {
            name: "ai-mobile",
            testMatch: "ai/**/*.spec.ts",
            use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, baseURL: "http://localhost:3220" },
        },
        {
            name: "api",
            testMatch: "api/**/*.spec.ts",
            workers: 1,
            fullyParallel: false,
            use: {
                ...devices["Desktop Chrome"],
                viewport: { width: 1440, height: 900 },
                baseURL: "http://localhost:3210",
            },
        },
    ],
});
