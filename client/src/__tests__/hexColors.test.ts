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

function collectSources(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        if (entry.name === "__tests__") return [];
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return collectSources(path);
        return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
    });
}

describe("theme colors", () => {
    it("does not hard-code hex colors in application UI source", () => {
        const root = resolve(process.cwd());
        const violations: string[] = [];

        for (const relative of roots) {
            for (const file of collectSources(resolve(root, relative))) {
                const content = readFileSync(file, "utf8");
                if (/#[0-9a-fA-F]{3,8}\b/.test(content)) {
                    violations.push(file.slice(root.length + 1));
                }
            }
        }

        expect(violations).toEqual([]);
    });
});
