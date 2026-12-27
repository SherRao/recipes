import { afterEach, describe, expect, it, vi } from "vitest";
import { parseImageSize, photoSize, photoSizes } from "@/content/photo-size";

/* Reading a photo's size from its header (add-meals design.md Decision 11). */

const bytes = (...parts: (number[] | string)[]) =>
    new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));

const u16 = (n: number) => [n >> 8, n & 255];
/** A JPEG segment: its marker, its length and its data. */
const segment = (marker: number, data: Uint8Array) => bytes([0xff, marker, ...u16(data.length + 2)], Array.from(data));
/** An EXIF segment whose one tag is the photo's orientation, big- or little-endian. */
const exif = (orientation: number, little = false) =>
    segment(
        0xe1,
        little
            ? bytes("Exif\0\0II", [42, 0, 8, 0, 0, 0, 1, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0, orientation, 0, 0, 0])
            : bytes("Exif\0\0MM", [0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0]),
    );
/** A JPEG with these segments, then a frame of `width` by `height`. */
const jpegOf = (width: number, height: number, ...segments: Uint8Array[]) =>
    bytes([0xff, 0xd8], ...segments.map((s) => Array.from(s)), [
        0xff,
        0xc0,
        0,
        17,
        8,
        ...u16(height),
        ...u16(width),
        3,
        0,
        0,
        0,
    ]);

/** A real 48×32 AVIF with an alpha plane, which has a size of its own. */
const AVIF = [
    "AAAAHGZ0eXBhdmlmAAAAAG1pZjFhdmlmbWlhZgAAAXBtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAA",
    "ADRpbG9jAAAAAERAAAIAAQAAAAABlAABAAAAAAAAACQAAgAAAAABuAABAAAAAAAAABIAAAA4aWluZgAAAAAAAgAAABVpbmZlAgAA",
    "AAABAABhdjAxAAAAABVpbmZlAgAAAAACAABhdjAxAAAAAA5waXRtAAAAAAABAAAAr2lwcnAAAACKaXBjbwAAAAxhdjFDgSACAAAA",
    "ABRpc3BlAAAAAAAAADAAAAAgAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQAcAAAAAA5waXhpAAAAAAEIAAAAOGF1eEMAAAAAdXJu",
    "Om1wZWc6bXBlZ0I6Y2ljcDpzeXN0ZW1zOmF1eGlsaWFyeTphbHBoYQAAAAAdaXBtYQAAAAAAAAACAAEDgQIDAAIEhAIFhgAAABpp",
    "cmVmAAAAAAAAAA5hdXhsAAIAAQABAAAAPm1kYXQSAAoJOBUv+0gIaDSAMhUdgmLE4AAWAACsQ3xiqR4arKZDocQSAAoGGBUv+wqA",
    "MgYcgAABQBQ=",
].join("");
const avif = () => new Uint8Array(Buffer.from(AVIF, "base64"));

afterEach(() => vi.unstubAllGlobals());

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

    it("swaps width and height for a JPEG displayed on its side (orientations 5 to 8), in either byte order", () => {
        for (const orientation of [1, 2, 3, 4]) {
            expect(parseImageSize(jpegOf(4032, 3024, exif(orientation)))).toEqual({ width: 4032, height: 3024 });
        }
        for (const orientation of [5, 6, 7, 8]) {
            expect(parseImageSize(jpegOf(4032, 3024, exif(orientation)))).toEqual({ width: 3024, height: 4032 });
            expect(parseImageSize(jpegOf(4032, 3024, exif(orientation, true)))).toEqual({ width: 3024, height: 4032 });
        }
        // XMP is in the same kind of segment and says nothing about orientation here.
        const xmp = segment(0xe1, bytes("http://ns.adobe.com/xap/1.0/\0<x/>"));
        expect(parseImageSize(jpegOf(4032, 3024, exif(6), xmp))).toEqual({ width: 3024, height: 4032 });
    });

    it("reads an AVIF's main image, turned if the file says to turn it", () => {
        expect(parseImageSize(avif())).toEqual({ width: 48, height: 32 });
        // Its third property (pixi) made a quarter turn (irot).
        const turned = avif();
        const at = Buffer.from(turned).indexOf("pixi");
        turned.set(bytes("irot", [1]), at);
        expect(parseImageSize(turned)).toEqual({ width: 32, height: 48 });
        expect(parseImageSize(avif().subarray(0, 200))).toBeNull();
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

    describe("of an uploaded photo", () => {
        const url = (name: string) => `https://store.public.blob.vercel-storage.com/photos/${name}`;
        /** Blob storage holding `file`, answering range requests. */
        const serve = (file: Uint8Array) =>
            vi.fn(async (_: string, init: { headers: { range: string }; signal: AbortSignal }) => {
                const end = Number(/-(\d+)$/.exec(init.headers.range)![1]);
                return new Response(file.slice(0, end + 1), { status: 206 });
            });

        it("reads on past 64 KB of profiles to a JPEG's frame, and stops at 64 KB when that's enough", async () => {
            const icc = segment(0xe2, new Uint8Array(60_000));
            const big = serve(jpegOf(4032, 3024, exif(6), icc, icc, icc));
            vi.stubGlobal("fetch", big);
            expect(await photoSize(url("big.jpg"))).toEqual({ width: 3024, height: 4032 });
            expect(big.mock.calls.map(([, init]) => init.headers.range)).toEqual(["bytes=0-65535", "bytes=0-1048575"]);

            const small = serve(jpegOf(1600, 1067));
            vi.stubGlobal("fetch", small);
            expect(await photoSize(url("small.jpg"))).toEqual({ width: 1600, height: 1067 });
            expect(small).toHaveBeenCalledOnce();
        });

        it("tries a failed read again, and keeps a good one", async () => {
            const fetches = serve(jpegOf(1600, 1067));
            fetches.mockRejectedValueOnce(new Error("offline"));
            fetches.mockResolvedValueOnce(new Response(null, { status: 503 }));
            vi.stubGlobal("fetch", fetches);
            expect(await photoSize(url("flaky.jpg"))).toBeNull();
            expect(await photoSize(url("flaky.jpg"))).toBeNull();
            expect(await photoSize(url("flaky.jpg"))).toEqual({ width: 1600, height: 1067 });
            expect(await photoSize(url("flaky.jpg"))).toEqual({ width: 1600, height: 1067 });
            expect(fetches).toHaveBeenCalledTimes(3);
        });

        it("gives up on storage that never answers", async () => {
            // The timeout's own signal, fired at once.
            vi.spyOn(AbortSignal, "timeout").mockReturnValueOnce(AbortSignal.abort());
            const hangs = vi.fn(
                (_: string, { signal }: { signal: AbortSignal }) =>
                    new Promise((_resolve, reject) => {
                        if (signal.aborted) reject(signal.reason);
                    }),
            );
            vi.stubGlobal("fetch", hangs);
            expect(await photoSize(url("slow.jpg"))).toBeNull();
            expect(hangs).toHaveBeenCalledOnce();
        });

        it("reads each time until it settles: two reads at once share no promise", async () => {
            const fetches = serve(jpegOf(1600, 1067));
            vi.stubGlobal("fetch", fetches);
            await Promise.all([photoSize(url("both.jpg")), photoSize(url("both.jpg"))]);
            expect(fetches).toHaveBeenCalledTimes(2);
        });
    });
});
