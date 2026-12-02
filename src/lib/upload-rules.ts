/**
 * What each kind of upload accepts and where it's stored: under `prefix`, with the extension for its type. Shared by
 * the upload routes and the editing layout (src/content/editor-layout.ts). `pathname` is the routes' check of a
 * requested path, and must match what `uploadPathname` makes. The portfolio's photo rules; this site has no other kind.
 */
export const UPLOADS = {
    photo: {
        types: ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"],
        accept: "image/jpeg,image/png,image/webp,image/avif,image/gif",
        maxBytes: 10 * 1024 * 1024,
        prefix: "photos",
        extensions: {
            "image/jpeg": "jpg",
            "image/png": "png",
            "image/webp": "webp",
            "image/avif": "avif",
            "image/gif": "gif",
        },
        pathname: /^photos\/[0-9a-f-]{36}\.(jpg|png|webp|avif|gif)$/,
        wrongType: "Photos must be JPEG, PNG, WebP, AVIF or GIF images.",
    },
} as const;

export type UploadKind = keyof typeof UPLOADS;

export const isUploadKind = (v: unknown): v is UploadKind => v === "photo";

/**
 * The storage path for a new upload: photos/<uuid>.<ext>. Blob files are public from the moment they're uploaded,
 * before a save uses them, and replaced ones stay up (revisions still point at them), so the names must not be
 * guessable.
 */
export const uploadPathname = (kind: UploadKind, type: string) =>
    `${UPLOADS[kind].prefix}/${crypto.randomUUID()}.${(UPLOADS[kind].extensions as Record<string, string>)[type]}`;

/** Why a file can't be uploaded as this kind, or null if it can. */
export const uploadProblem = (kind: UploadKind, file: { type: string; size: number }): string | null => {
    const rule = UPLOADS[kind];
    if (!(rule.types as readonly string[]).includes(file.type)) return rule.wrongType;
    if (file.size > rule.maxBytes) return `Files must be ${rule.maxBytes / 1024 / 1024} MB or smaller.`;
    if (file.size === 0) return "That file is empty.";
    return null;
};
