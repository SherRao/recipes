import { describe, expect, it } from "vitest";
import { parseImageSize, photoSize, photoSizes } from "@/content/photo-size";

/* Reading a photo's size from its header (add-meals design.md Decision 11). */

const bytes = (...parts: (number[] | string)[]) =>
    new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));

describe("parseImageSize", () => {
    it("reads a PNG's size", () => {
        const png = bytes([0x89], "PNG\r\n\x1a\n", [0, 0, 0, 13], "IHDR", [0, 0, 6, 64], [0, 0, 4, 43]);
        expect(parseImageSize(png)).toEqual({ width: 1600, height: 1067 });
    });

    it("reads a GIF's size", () => {
        expect(parseImageSize(bytes("GIF89a", [0x40, 0x06, 0x2b, 0x04]))).toEqual({ width: 1600, height: 1067 });
    });

    it("reads a JPEG's size from its first frame, past other segments", () => {
        const jpeg = bytes(
            [0xff, 0xd8],
            [0xff, 0xe0, 0, 4, 0, 0], // a 2-byte APP0 segment
            [0xff, 0xc0, 0, 17, 8, 0x04, 0x2b, 0x06, 0x40, 3],
        );
        expect(parseImageSize(jpeg)).toEqual({ width: 1600, height: 1067 });
    });

    it("reads nothing from bytes that aren't an image it knows", () => {
        expect(parseImageSize(bytes("not an image at all, sorry"))).toBeNull();
        expect(parseImageSize(new Uint8Array())).toBeNull();
    });
});

describe("photoSize", () => {
    it("reads Steak night's fixture photo, a 1600×1067 WebP", async () => {
        expect(await photoSize("/fixtures/steak-night.webp")).toEqual({ width: 1600, height: 1067 });
    });

    it("reads the other fixture photos", async () => {
        const sizes = await photoSizes([
            "/fixtures/rice.webp",
            "/fixtures/gochujang-glaze.webp",
            "/fixtures/rice.webp",
        ]);
        expect([...sizes.keys()]).toEqual(["/fixtures/rice.webp", "/fixtures/gochujang-glaze.webp"]);
        for (const size of sizes.values()) expect(size.width).toBeGreaterThan(0);
    });

    it("gives null for a photo it can't read, or a path outside the public folder", async () => {
        expect(await photoSize("/fixtures/missing.webp")).toBeNull();
        expect(await photoSize("/../package.json")).toBeNull();
        expect(await photoSize("/uploads/photos/never-uploaded.webp")).toBeNull();
        expect((await photoSizes(["/fixtures/missing.webp"])).size).toBe(0);
    });
});
