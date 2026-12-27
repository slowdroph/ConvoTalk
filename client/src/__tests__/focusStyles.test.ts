/// <reference types="node" />
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const roots = [
    "src/components",
    "src/features",
    "src/pages",
    "src/layouts",
];

const forbiddenPatterns = [
    /focus(?:-visible)?:ring-(?:emerald|green|red|zinc|slate)/,
    /focus:border-(?:emerald|green)/,
    /ring-emerald-500\/(?:40|50)/,
];

function collectSources(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        if (entry.name === "__tests__") return [];
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return collectSources(path);
        return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
    });
}

describe("focus styles", () => {
    it("uses semantic focus tokens instead of legacy ring utilities", () => {
        const root = resolve(process.cwd());
        const violations: string[] = [];

        for (const relative of roots) {
            for (const file of collectSources(resolve(root, relative))) {
                const content = readFileSync(file, "utf8");
                if (forbiddenPatterns.some((pattern) => pattern.test(content))) {
                    violations.push(file.slice(root.length + 1));
                }
            }
        }

        expect(violations).toEqual([]);
    });
});
