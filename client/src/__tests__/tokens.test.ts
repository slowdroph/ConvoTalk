/// <reference types="node" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

type Theme = "dark" | "light";
type Palette = Record<string, string>;

const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");

function readBlock(pattern: RegExp): Palette {
    const match = css.match(pattern);
    if (!match) throw new Error(`Missing CSS block: ${pattern}`);

    const palette: Palette = {};
    for (const declaration of match[1].matchAll(
        /--color-([a-z0-9-]+):\s*(#[0-9a-f]{6})\s*;/gi,
    )) {
        palette[declaration[1]] = declaration[2].toLowerCase();
    }
    return palette;
}

const themeBlock = css.match(/@theme\s*\{([\s\S]*?)\}/)?.[1] ?? "";
const dark = readBlock(/@theme\s*\{([\s\S]*?)\}/);
const lightOverrides = readBlock(
    /html\[data-theme="light"\]\s*\{([\s\S]*?)\}/,
);
const themes: Record<Theme, Palette> = {
    dark,
    light: { ...dark, ...lightOverrides },
};

function channel(value: number): number {
    const srgb = value / 255;
    return srgb <= 0.04045
        ? srgb / 12.92
        : Math.pow((srgb + 0.055) / 1.055, 2.4);
}

function luminance(hex: string): number {
    const value = hex.replace("#", "");
    const [r, g, b] = [0, 2, 4].map((offset) =>
        channel(parseInt(value.slice(offset, offset + 2), 16)),
    );
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(foreground: string, background: string): number {
    const values = [luminance(foreground), luminance(background)].sort(
        (a, b) => b - a,
    );
    return (values[0] + 0.05) / (values[1] + 0.05);
}

function mix(from: string, to: string, amount: number): string {
    const channels = [0, 2, 4].map((offset) => {
        const a = parseInt(from.slice(1 + offset, 3 + offset), 16);
        const b = parseInt(to.slice(1 + offset, 3 + offset), 16);
        return Math.round(a + (b - a) * amount)
            .toString(16)
            .padStart(2, "0");
    });
    return `#${channels.join("")}`;
}

function gradientSamples(from: string, to: string): string[] {
    return [0, 0.25, 0.5, 0.75, 1].map((amount) =>
        amount === 0 ? from : amount === 1 ? to : mix(from, to, amount),
    );
}

function token(theme: Theme, name: string): string {
    const value = themes[theme][name];
    if (!value) throw new Error(`Missing --color-${name}`);
    return value;
}

function expectContrast(
    theme: Theme,
    foreground: string,
    background: string,
    minimum: number,
    label: string,
): void {
    const ratio = contrast(token(theme, foreground), token(theme, background));
    expect(ratio, `${theme}: ${label} (${foreground} on ${background})`).toBeGreaterThanOrEqual(
        minimum,
    );
}

const surfaces = [
    "background",
    "surface-container-lowest",
    "surface-container-low",
    "surface-container",
    "surface-container-high",
    "surface-container-highest",
    "surface-bright",
];

const readPairs: Array<[string, string, string, number]> = [
    ["primary", "on-primary", "solid default", 4.5],
    ["primary-hover", "on-primary", "solid hover", 4.5],
    ["primary-active", "on-primary", "solid active", 4.5],
    ["primary-gradient-from", "on-primary", "gradient start", 4.5],
    ["primary-gradient-to", "on-primary", "gradient end", 4.5],
    ["primary-gradient-hover-from", "on-primary", "hover gradient start", 4.5],
    ["primary-gradient-hover-to", "on-primary", "hover gradient end", 4.5],
];

const statusRoles = [
    { name: "success", surface: "success-surface", border: "success-border" },
    { name: "warning", surface: "warning-surface", border: "warning-border" },
    { name: "error", surface: "error-surface", border: "error-border" },
    { name: "danger", surface: "danger-soft", border: "danger-border" },
] as const;

const dangerStates = ["danger", "danger-hover", "danger-active"];
const identitySlots = [1, 2, 3, 4, 5, 6, 7, 8];

describe.each(["dark", "light"] as const)("%s theme tokens", (theme) => {
    it.each(readPairs)(
        "%s / %s meets %s:%s",
        (background, foreground, label, minimum) => {
            expectContrast(theme, foreground, background, minimum, label);
        },
    );

    it("samples intermediate gradient colors", () => {
        const gradients: Array<[string, string, string]> = [
            ["gradient", "primary-gradient-from", "primary-gradient-to"],
            [
                "hover gradient",
                "primary-gradient-hover-from",
                "primary-gradient-hover-to",
            ],
        ];

        for (const [label, from, to] of gradients) {
            for (const sample of gradientSamples(
                token(theme, from),
                token(theme, to),
            )) {
                expect(
                    contrast(token(theme, "on-primary"), sample),
                    `${theme}: ${label} sample ${sample}`,
                ).toBeGreaterThanOrEqual(4.5);
            }
        }
    });

    it("keeps body and muted text legible on every surface", () => {
        for (const surface of surfaces) {
            expectContrast(theme, "on-surface", surface, 4.5, "body text");
            expectContrast(theme, "on-surface-variant", surface, 4.5, "muted text");
        }
    });

    it("keeps primary accent text legible on every surface", () => {
        for (const surface of surfaces) {
            expectContrast(theme, "primary", surface, 4.5, "accent text");
        }
    });

    it("keeps large heading gradient stops at 3:1", () => {
        const stops = gradientSamples(
            token(theme, "accent-gradient-from"),
            token(theme, "accent-gradient-to"),
        );
        const via = token(theme, "accent-gradient-via");
        for (const sample of [...stops, mix(
            token(theme, "accent-gradient-from"),
            via,
            0.5,
        ), mix(via, token(theme, "accent-gradient-to"), 0.5)]) {
            expect(
                contrast(sample, token(theme, "background")),
                `${theme}: heading gradient sample ${sample}`,
            ).toBeGreaterThanOrEqual(3);
        }
    });

    it("keeps control borders and focus rings distinguishable", () => {
        for (const surface of ["background", "surface-container", "surface-container-high"]) {
            expectContrast(theme, "outline", surface, 3, "control outline");
            expectContrast(theme, "focus-ring", surface, 3, "focus ring");
        }
    });

    it("keeps outgoing bubbles legible across the gradient", () => {
        const samples = [
            ...gradientSamples(
                token(theme, "bubble-out-from"),
                token(theme, "bubble-out-to"),
            ),
            token(theme, "bubble-out-via"),
        ];
        for (const sample of samples) {
            expect(
                contrast(token(theme, "bubble-out-text"), sample),
                `${theme}: outgoing bubble sample ${sample}`,
            ).toBeGreaterThanOrEqual(4.5);
        }
    });

    it("keeps primary selected states and borders distinguishable", () => {
        expectContrast(theme, "primary", "primary-soft", 4.5, "primary on soft");
        expectContrast(theme, "on-surface", "primary-soft", 4.5, "text on soft primary");

        for (const surface of ["primary-soft", ...surfaces]) {
            expectContrast(
                theme,
                "primary-border",
                surface,
                3,
                `primary border on ${surface}`,
            );
        }
    });

    it("keeps status roles legible on surfaces and their state surfaces", () => {
        for (const { name, surface } of statusRoles) {
            for (const baseSurface of surfaces) {
                expectContrast(
                    theme,
                    name,
                    baseSurface,
                    4.5,
                    `${name} on ${baseSurface}`,
                );
            }
            expectContrast(theme, name, surface, 4.5, `${name} on ${surface}`);
            expectContrast(theme, "on-surface", surface, 4.5, `text on ${surface}`);
        }
    });

    it("keeps status borders distinguishable from surfaces", () => {
        for (const { border, surface } of statusRoles) {
            for (const baseSurface of [...surfaces, surface]) {
                expectContrast(
                    theme,
                    border,
                    baseSurface,
                    3,
                    `${border} on ${baseSurface}`,
                );
            }
        }
    });

    it("keeps destructive action states legible", () => {
        for (const state of dangerStates) {
            expectContrast(theme, "on-danger", state, 4.5, `on-danger on ${state}`);
        }
    });

    it("keeps presence roles distinguishable on every surface", () => {
        for (const role of ["presence-online", "presence-offline"]) {
            for (const surface of surfaces) {
                expectContrast(theme, role, surface, 4.5, `${role} on ${surface}`);
            }
        }
    });

    it("keeps identity foreground pairs legible", () => {
        for (const slot of identitySlots) {
            expectContrast(
                theme,
                `on-identity-${slot}`,
                `identity-${slot}`,
                4.5,
                `identity ${slot}`,
            );
        }
    });
});

const themedFoundationRoles = [
    "primary-soft",
    "primary-border",
    "success",
    "success-surface",
    "success-border",
    "warning",
    "warning-surface",
    "warning-border",
    "error",
    "error-surface",
    "error-border",
    "danger",
    "danger-hover",
    "danger-active",
    "on-danger",
    "danger-soft",
    "danger-border",
    "presence-online",
    "presence-offline",
    ...identitySlots.flatMap((slot) => [
        `identity-${slot}`,
        `on-identity-${slot}`,
    ]),
];

it("defines dark and light values for every foundation role", () => {
    for (const name of themedFoundationRoles) {
        expect(token("dark", name), `dark ${name}`).toMatch(/^#[0-9a-f]{6}$/);
        expect(token("light", name), `light ${name}`).toMatch(/^#[0-9a-f]{6}$/);
        expect(token("light", name), `${name} must be theme-specific`).not.toBe(
            token("dark", name),
        );
    }
});

it("keeps error and danger semantically distinct", () => {
    for (const theme of ["dark", "light"] as const) {
        expect(token(theme, "error")).not.toBe(token(theme, "danger"));
    }
});

it("keeps overlay tokens theme-invariant and legible", () => {
    for (const theme of ["dark", "light"] as const) {
        expect(token(theme, "overlay")).toBe("#000000");
        expect(token(theme, "on-overlay")).toBe("#ffffff");
    }
});

describe("typography token aliases", () => {
    it("maps the canonical sans alias to Hanken Grotesk", () => {
        expect(themeBlock).toMatch(
            /--font-sans:\s*"Hanken Grotesk",\s*sans-serif;/,
        );
        expect(themeBlock).toMatch(
            /--font-hanken:\s*"Hanken Grotesk",\s*sans-serif;/,
        );
    });

    it("keeps Geist as the dedicated compact-family alias", () => {
        expect(themeBlock).toMatch(/--font-geist:\s*"Geist",\s*sans-serif;/);
    });

    it("does not duplicate font loading or replace the mono configuration", () => {
        const hankenFaces = css.match(
            /@font-face\s*\{[\s\S]*?font-family:\s*"Hanken Grotesk"/g,
        );
        const geistFaces = css.match(
            /@font-face\s*\{[\s\S]*?font-family:\s*"Geist"/g,
        );
        expect(hankenFaces).toHaveLength(1);
        expect(geistFaces).toHaveLength(1);
        expect(themeBlock).not.toMatch(/--font-mono:/);
    });
});

it("uses a light-safe primary instead of the bright dark-mode swatch", () => {
    expect(token("dark", "primary")).toBe("#59e07b");
    expect(token("light", "primary")).not.toBe("#59e07b");
    expect(contrast(token("light", "primary"), "#f8fafc")).toBeGreaterThanOrEqual(4.5);
});
