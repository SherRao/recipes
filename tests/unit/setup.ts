import { vi } from "vitest";

// cacheLife, cacheTag and revalidateTag only work inside a Next.js server with Cache Components. Unit tests call the
// cached functions directly, so these become no-ops that tests can inspect.
vi.mock("next/cache", () => ({
    cacheLife: vi.fn(),
    cacheTag: vi.fn(),
    updateTag: vi.fn(),
    revalidateTag: vi.fn(),
}));

// `after` needs a request too. Tests run what was scheduled with `runAfter` (tests/unit/after.ts).
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: vi.fn() }));
