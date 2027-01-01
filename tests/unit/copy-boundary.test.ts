import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const src = path.resolve(import.meta.dirname, "../../src");

/** Copy that only server code may import, and the content store. */
const SERVER_ONLY = [
    "content/en/answer.ts",
    "content/en/gallery.ts",
    "content/en/layout.ts",
    "content/en/meta.ts",
    "content/en/not-found.ts",
    "content/index.ts",
];

const files = readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file))
    .map((file) => path.join(src, file));

/** The module an import names, or undefined for a package. */
const resolve = (from: string, name: string) => {
    if (!name.startsWith("@/") && !name.startsWith(".")) return undefined;
    const base = name.startsWith("@/") ? path.join(src, name.slice(2)) : path.resolve(path.dirname(from), name);
    return [`${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), base].find(
        (file) => existsSync(file) && statSync(file).isFile(),
    );
};

/** What a module loads at run time: its imports and re-exports, less the type-only ones, and its dynamic imports. */
const importsOf = (file: string) =>
    [
        ...readFileSync(file, "utf8").matchAll(
            /^(?:import|export)\s+(?!type\b)(?:[^;"]*?\sfrom\s+)?"([^"]+)"|\bimport\("([^"]+)"\)/gm,
        ),
    ].flatMap((m) => resolve(file, m[1] ?? m[2]) ?? []);

describe("client code", () => {
    const clients = files.filter((file) => readFileSync(file, "utf8").startsWith('"use client"'));

    it("has its entry points and server-only copy where the test looks", () => {
        expect(clients.length).toBeGreaterThan(10);
        for (const file of SERVER_ONLY) expect(existsSync(path.join(src, file)), file).toBe(true);
    });

    it("never reaches server-only copy or the content store", () => {
        const seen = new Set<string>();
        const queue = [...clients];
        const reached: string[] = [];
        while (queue.length) {
            const file = queue.pop()!;
            for (const next of importsOf(file)) {
                if (seen.has(next)) continue;
                seen.add(next);
                queue.push(next);
                const name = path.relative(src, next);
                if (SERVER_ONLY.includes(name)) reached.push(`${name} from ${path.relative(src, file)}`);
            }
        }
        expect(reached).toEqual([]);
        // The walk does follow imports: client code reaches the copy it renders.
        expect(seen.has(path.join(src, "content/en/dish.ts"))).toBe(true);
    });
});
