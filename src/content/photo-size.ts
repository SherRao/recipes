import { readFile } from "node:fs/promises";
import path from "node:path";
import { getLocal } from "@/lib/local-uploads";
import { isBlobUrl } from "./schema";

/*
 * A photo's pixel size, read from its header (add-meals design.md Decision 11): the meal page sizes its uncropped
 * photo with it, and the spot warning measures distances in the photo's proportions. Uploaded paths are unguessable
 * and never overwritten, and fixture photos ship with the build, so a size is cached for the life of the process.
 */

export type PhotoSize = { width: number; height: number };

/** How much of a file to read: every format here says its size well within the first 64 KB. */
const HEAD_BYTES = 64 * 1024;

const u16be = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const u16le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const u24le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
const u32be = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const ascii = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));

/** The pixel size an image's first bytes give (WebP, PNG, JPEG or GIF), or null if they don't say. */
export const parseImageSize = (b: Uint8Array): PhotoSize | null => {
    const size = (width: number, height: number) => (width > 0 && height > 0 ? { width, height } : null);
    if (b.length >= 30 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") {
        const chunk = ascii(b, 12, 4);
        if (chunk === "VP8X") return size(1 + u24le(b, 24), 1 + u24le(b, 27));
        if (chunk === "VP8 ") return size(u16le(b, 26) & 0x3fff, u16le(b, 28) & 0x3fff);
        if (chunk === "VP8L") {
            const [b0, b1, b2, b3] = b.subarray(21, 25);
            return size(1 + (((b1 & 0x3f) << 8) | b0), 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)));
        }
        return null;
    }
    if (b.length >= 24 && b[0] === 0x89 && ascii(b, 1, 3) === "PNG") return size(u32be(b, 16), u32be(b, 20));
    if (b.length >= 10 && ascii(b, 0, 4) === "GIF8") return size(u16le(b, 6), u16le(b, 8));
    if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
        // JPEG: walk the markers to the first start-of-frame.
        let i = 2;
        while (i + 9 < b.length) {
            if (b[i] !== 0xff) return null;
            const marker = b[i + 1];
            if (marker === 0xff) {
                i += 1;
                continue;
            }
            const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
            if (isFrame) return size(u16be(b, i + 7), u16be(b, i + 5));
            i += 2 + u16be(b, i + 2);
        }
    }
    return null;
};

/** The first bytes of a photo on this site or in Blob storage, or null if it can't be read. */
const readHead = async (src: string): Promise<Uint8Array | null> => {
    if (isBlobUrl(src)) {
        const res = await fetch(src, { headers: { range: `bytes=0-${HEAD_BYTES - 1}` } });
        return res.ok ? new Uint8Array(await res.arrayBuffer()).subarray(0, HEAD_BYTES) : null;
    }
    if (!src.startsWith("/")) return null;
    const pathname = decodeURIComponent(new URL(src, "https://x.invalid").pathname);
    if (pathname.startsWith("/uploads/")) return getLocal(pathname.slice("/uploads/".length))?.bytes ?? null;
    const root = path.join(process.cwd(), "public");
    const file = path.join(root, pathname);
    if (!file.startsWith(root + path.sep)) return null;
    return (await readFile(file)).subarray(0, HEAD_BYTES);
};

const sizes = new Map<string, Promise<PhotoSize | null>>();

/** A photo's pixel size, or null if it can't be read. Read once per path, then cached. A failed read isn't kept. */
export const photoSize = (src: string): Promise<PhotoSize | null> => {
    const known = sizes.get(src);
    if (known) return known;
    const pending = readHead(src)
        .then((head) => (head ? parseImageSize(head) : null))
        .catch(() => null)
        .then((size) => {
            if (!size) sizes.delete(src);
            return size;
        });
    sizes.set(src, pending);
    return pending;
};

/** The sizes of several photos, by src, leaving out any that can't be read. */
export const photoSizes = async (srcs: string[]): Promise<Map<string, PhotoSize>> => {
    const unique = [...new Set(srcs)];
    const read = await Promise.all(unique.map(photoSize));
    return new Map(unique.flatMap((src, i) => (read[i] ? [[src, read[i]] as const] : [])));
};
