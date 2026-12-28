/// <reference types="node" />
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(process.cwd(), "src");

function sourceFiles(directory: string): string[] {
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) {
            return entry.name === "__tests__" ? [] : sourceFiles(path);
        }
        return /\.(ts|tsx)$/.test(entry.name) && !/\.test\./.test(entry.name)
            ? [path]
            : [];
    });
}

function linesWith(file: string, pattern: RegExp): string[] {
    return readFileSync(file, "utf8")
        .split(/\r?\n/)
        .map((line, index) => ({ line, number: index + 1 }))
        .filter(({ line }) => pattern.test(line))
        .map(
            ({ number }) =>
                `${relative(resolve(process.cwd(), ".."), file)}:${number}`,
        );
}

function violations(pattern: RegExp): string[] {
    return sourceFiles(root).flatMap((file) => linesWith(file, pattern));
}

const rawPalettePattern =
    /(?:^|[\s"'`])(?:[a-z-]+:)*(?:bg|text|border|ring|from|to|via|divide|placeholder|fill|stroke|outline|shadow|decoration|accent|caret)-(?:slate|zinc|gray|neutral|stone|emerald|green|red|rose|amber|yellow|orange|noir|blue|purple|pink|teal|indigo)-(?:50|100|200|300|400|500|600|700|800|900|950)(?:\/\d+)?\b|\b(?:bg|text|border|ring|from|to|via|divide|placeholder|fill|stroke|outline)-(?:white|black)\b/;

const legacyRolePattern =
    /\b(?:bg|text|border|ring|from|to|via|divide|placeholder|fill|stroke|outline)-(?:primary-container|primary-fixed|primary-fixed-dim|on-primary-fixed|on-primary-fixed-variant|inverse-primary|inverse-surface|inverse-on-surface|surface-dim|surface-variant|on-background|secondary|secondary-container|on-secondary-container|tertiary|tertiary-container|error-container|on-error-container|on-accent)\b/;

const colorLiteralPattern = /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/;
const belowFloorTextPattern = /text-\[(?:[0-9]|1[01])px\]/;

describe("design system migration guards", () => {
    it("uses no raw palette utilities in application source", () => {
        expect(violations(rawPalettePattern)).toEqual([]);
    });

    it("uses no legacy semantic roles in application source", () => {
        expect(violations(legacyRolePattern)).toEqual([]);
    });

    it("uses no dark: palette pairs or utilities in application source", () => {
        expect(violations(/\bdark:[a-z]/)).toEqual([]);
    });

    it("uses no literal color values in application source", () => {
        expect(violations(colorLiteralPattern)).toEqual([]);
    });

    it("keeps functional text at 12px or above", () => {
        expect(violations(belowFloorTextPattern)).toEqual([]);
    });
});

describe("token layer hygiene", () => {
    const css = readFileSync(resolve(root, "index.css"), "utf8");

    it("removes legacy, raw-palette, and palette-remap declarations", () => {
        expect(css).not.toMatch(/--color-noir-/);
        expect(css).not.toMatch(
            /--color-(?:slate|zinc|gray|neutral|stone|emerald|green|red|rose|amber|yellow|orange)-\d+/,
        );
        expect(css).not.toMatch(
            /--color-(?:primary-container|primary-fixed|on-primary-fixed|inverse-primary|inverse-surface|inverse-on-surface|surface-dim|surface-variant|on-background|secondary|tertiary|error-container|on-error|on-accent)/,
        );
    });

    it("keeps CSS color literals inside token/theme blocks or the cursor asset exception", () => {
        const withoutThemeBlocks = css.replace(
            /@theme\s*\{[\s\S]*?\}\s*|html\[data-theme="light"\]\s*\{[\s\S]*?\}/g,
            "",
        );
        const offenders = withoutThemeBlocks
            .split(/\r?\n/)
            .filter(
                (line) =>
                    colorLiteralPattern.test(line) &&
                    !line.includes("data:image/svg+xml"),
            );
        expect(offenders).toEqual([]);
    });

    it("declares the overlay and glow effect tokens", () => {
        expect(css).toMatch(/--color-overlay:\s*#000000;/);
        expect(css).toMatch(/--color-on-overlay:\s*#ffffff;/);
        expect(css).toMatch(/--shadow-glow-primary:/);
        expect(css).toMatch(/--shadow-glow-primary-lg-hover:/);
    });
});
