/// <reference types="node" />
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(process.cwd(), "src");

function sourceFiles(directory: string): string[] {
    return readdirSync(directory).flatMap((entry) => {
        const path = join(directory, entry);
        if (statSync(path).isDirectory()) {
            return entry === "__tests__" ? [] : sourceFiles(path);
        }
        return /\.(ts|tsx)$/.test(entry) && !/\.test\./.test(entry) ? [path] : [];
    });
}

const retiredPairs: Array<[string, RegExp]> = [
    [
        "green fill with white text",
        /bg-(?:emerald|green)-600[^\n]*(?:text-white|text-on-accent)|(?:text-white|text-on-accent)[^\n]*bg-(?:emerald|green)-600/,
    ],
    ["raw green fill with white text", /bg-\[#00a84b\][^\n]*text-white/],
    [
        "primary-container fill with white text",
        /bg-primary-container[^\n]*text-white/,
    ],
];

describe("retired primary color pairs", () => {
    it.each(retiredPairs)("does not use %s", (_label, pattern) => {
        const violations = sourceFiles(root).flatMap((file) =>
            readFileSync(file, "utf8")
                .split(/\r?\n/)
                .map((line, index) => ({ line, number: index + 1 }))
                .filter(({ line }) => pattern.test(line))
                .map(
                    ({ number }) =>
                        `${relative(resolve(process.cwd(), ".."), file)}:${number}`,
                ),
        );

        expect(violations).toEqual([]);
    });
});
