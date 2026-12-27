import { readFile } from "node:fs/promises";
import path from "node:path";
import { getLocal } from "@/lib/local-uploads";
import { UPLOADS } from "@/lib/upload-rules";
import { isBlobUrl } from "./schema";

/*
 * A photo's pixel size as displayed, read from its header (add-meals design.md Decision 11): the meal page sizes its
 * uncropped photo with it, and the spot warning measures distances in the photo's proportions. Uploaded paths are
 * unguessable and never overwritten, and fixture photos ship with the build, so a size is cached for the life of the
 * process.
 */

export type PhotoSize = { width: number; height: number };

/**
 * How much of a file to read, trying more only when the size isn't in the first part: a phone JPEG can carry hundreds
 * of KB of EXIF, colour profile and XMP before it. The last is the largest upload allowed, so the whole file.
 */
const READS = [64 * 1024, 1024 * 1024, UPLOADS.photo.maxBytes];

/** How long reading an uploaded photo may take, all reads together. A meals save waits on it. */
const TIMEOUT_MS = 4000;

const u16be = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const u16le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const u24le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
const u32be = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const u32le = (b: Uint8Array, i: number) => ((b[i + 3] << 24) | (b[i + 2] << 16) | (b[i + 1] << 8) | b[i]) >>> 0;
const ascii = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));

const size = (width: number, height: number): PhotoSize | null => (width > 0 && height > 0 ? { width, height } : null);
const turned = (s: PhotoSize | null) => s && { width: s.height, height: s.width };

/** The orientation (1 to 8) an EXIF block's TIFF data gives, or 1. */
const exifOrientation = (tiff: Uint8Array) => {
    const little = ascii(tiff, 0, 2) === "II";
    const u16 = little ? u16le : u16be;
    const ifd = (little ? u32le : u32be)(tiff, 4);
    if (ifd + 2 > tiff.length) return 1;
    const entries = u16(tiff, ifd);
    for (let n = 0, at = ifd + 2; n < entries && at + 12 <= tiff.length; n++, at += 12) {
        if (u16(tiff, at) === 0x0112) return u16(tiff, at + 8);
    }
    return 1;
};

/**
 * A JPEG's size: walks the segments to the first start-of-frame. Orientations 5 to 8, which phones write for a photo
 * taken upright, are displayed turned on their side, so width and height swap.
 */
const jpegSize = (b: Uint8Array) => {
    let orientation = 1;
    let i = 2;
    while (i + 9 <= b.length) {
        if (b[i] !== 0xff) return null;
        const marker = b[i + 1];
        if (marker === 0xff) {
            i += 1;
            continue;
        }
        const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
        if (isFrame) {
            const stored = size(u16be(b, i + 7), u16be(b, i + 5));
            return orientation >= 5 && orientation <= 8 ? turned(stored) : stored;
        }
        const end = i + 2 + u16be(b, i + 2);
        if (marker === 0xe1 && ascii(b, i + 4, 6) === "Exif\0\0")
            orientation = exifOrientation(b.subarray(i + 10, end));
        i = end;
    }
    return null;
};

type Box = { type: string; body: Uint8Array };

/** The boxes in a stretch of an ISO media file, up to the first that isn't all there. */
const boxesIn = (b: Uint8Array): Box[] => {
    const boxes: Box[] = [];
    let i = 0;
    while (i + 8 <= b.length) {
        let length = u32be(b, i);
        let head = 8;
        if (length === 1 && i + 16 <= b.length) {
            length = u32be(b, i + 8) * 2 ** 32 + u32be(b, i + 12);
            head = 16;
        } else if (length === 0) length = b.length - i;
        if (length < head || i + length > b.length) break;
        boxes.push({ type: ascii(b, i + 4, 4), body: b.subarray(i + head, i + length) });
        i += length;
    }
    return boxes;
};

/** The property numbers (from 1) an AVIF's `ipma` box gives one item. */
const propertiesOf = (ipma: Uint8Array, item: number) => {
    const wideId = ipma[0] >= 1;
    const wideIndex = (ipma[3] & 1) === 1;
    const entries = u32be(ipma, 4);
    let i = 8;
    for (let n = 0; n < entries && i < ipma.length; n++) {
        const id = wideId ? u32be(ipma, i) : u16be(ipma, i);
        i += wideId ? 4 : 2;
        const count = ipma[i++];
        const step = wideIndex ? 2 : 1;
        if (id === item) {
            return Array.from({ length: count }, (_, k) =>
                wideIndex ? u16be(ipma, i + k * step) & 0x7fff : ipma[i + k] & 0x7f,
            );
        }
        i += count * step;
    }
    return [];
};

/**
 * An AVIF's size: its main image's `ispe` property (its alpha plane, thumbnails and tiles have their own), with width
 * and height swapped when its `irot` property turns it a quarter.
 */
const avifSize = (b: Uint8Array) => {
    const find = (boxes: Box[], type: string) => boxes.find((x) => x.type === type)?.body;
    const meta = find(boxesIn(b), "meta");
    if (!meta) return null;
    const inside = boxesIn(meta.subarray(4));
    const pitm = find(inside, "pitm");
    const iprp = boxesIn(find(inside, "iprp") ?? new Uint8Array());
    const ipma = find(iprp, "ipma");
    const properties = boxesIn(find(iprp, "ipco") ?? new Uint8Array());
    if (!pitm || !ipma) return null;
    const main = pitm[0] >= 1 ? u32be(pitm, 4) : u16be(pitm, 4);
    const own = propertiesOf(ipma, main).flatMap((n) => properties[n - 1] ?? []);
    const ispe = find(own, "ispe");
    if (!ispe) return null;
    const stored = size(u32be(ispe, 4), u32be(ispe, 8));
    return ((find(own, "irot")?.[0] ?? 0) & 1) === 1 ? turned(stored) : stored;
};

/** The size an image's first bytes give (JPEG, PNG, WebP, AVIF or GIF), as displayed, or null if they don't say. */
export const parseImageSize = (b: Uint8Array): PhotoSize | null => {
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
    if (b.length >= 12 && ascii(b, 4, 4) === "ftyp") return avifSize(b);
    if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) return jpegSize(b);
    return null;
};

/** Reads the first `length` bytes of a photo on this site or in Blob storage. Null if there's no such photo. */
const readStart = async (src: string, length: number, signal: AbortSignal): Promise<Uint8Array | null> => {
    if (isBlobUrl(src)) {
        const res = await fetch(src, { headers: { range: `bytes=0-${length - 1}` }, signal });
        return res.ok ? new Uint8Array(await res.arrayBuffer()).subarray(0, length) : null;
    }
    if (!src.startsWith("/")) return null;
    const pathname = decodeURIComponent(new URL(src, "https://x.invalid").pathname);
    if (pathname.startsWith("/uploads/")) return getLocal(pathname.slice("/uploads/".length))?.bytes ?? null;
    const root = path.join(process.cwd(), "public");
    const file = path.join(root, pathname);
    if (!file.startsWith(root + path.sep)) return null;
    return (await readFile(file)).subarray(0, length);
};

const readSize = async (src: string): Promise<PhotoSize | null> => {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    for (const length of READS) {
        const start = await readStart(src, length, signal);
        const found = start && parseImageSize(start);
        // Found, or there's no more of the file to read.
        if (found || !start || start.length < length) return found;
    }
    return null;
};

/** Sizes already read. Only settled sizes: a promise shared across `'use cache'` scopes would hang a prerender. */
const sizes = new Map<string, PhotoSize>();

/**
 * A photo's pixel size as displayed, or null if it can't be read. Read once per path, then cached; a failed read is
 * tried again next time. In a page, call it only inside a `'use cache'` function.
 */
export const photoSize = async (src: string): Promise<PhotoSize | null> => {
    const known = sizes.get(src);
    if (known) return known;
    const found = await readSize(src).catch(() => null);
    if (found) sizes.set(src, found);
    return found;
};

/** The sizes of several photos, by src, leaving out any that can't be read. */
export const photoSizes = async (srcs: string[]): Promise<Map<string, PhotoSize>> => {
    const unique = [...new Set(srcs)];
    const read = await Promise.all(unique.map(photoSize));
    return new Map(unique.flatMap((src, i) => (read[i] ? [[src, read[i]] as const] : [])));
};
