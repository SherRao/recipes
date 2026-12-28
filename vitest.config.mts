import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
    resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
    test: {
        include: ["tests/unit/**/*.test.ts"],
        setupFiles: ["tests/unit/setup.ts"],
        // Starting a PGlite database takes seconds when several test files do it at once.
        testTimeout: 30_000,
    },
});
