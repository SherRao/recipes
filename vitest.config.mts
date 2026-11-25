import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
    resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
    // No unit tests until the first change lands; don't fail CI for that.
    test: { include: ["tests/unit/**/*.test.ts"], passWithNoTests: true },
});
