import type { Locator, Page } from "@playwright/test";

type RGBA = { r: number; g: number; b: number; a: number };

type Paint = {
    color: string;
    bgColor: string;
    bgImage: string;
    parentBg: string;
};

const COLOR_PATTERN =
    /rgba?\([^)]*\)|color\(srgb[^)]*\)|#[0-9a-f]{3,8}\b/gi;

export function parseColor(value: string): RGBA {
    const input = value.trim().toLowerCase();
    if (input === "transparent") return { r: 0, g: 0, b: 0, a: 0 };

    if (input.startsWith("#")) {
        const hex = input.slice(1);
        const full =
            hex.length === 3 || hex.length === 4
                ? [...hex].map((character) => character + character).join("")
                : hex;
        return {
            r: parseInt(full.slice(0, 2), 16),
            g: parseInt(full.slice(2, 4), 16),
            b: parseInt(full.slice(4, 6), 16),
            a: full.length === 8 ? parseInt(full.slice(6, 8), 16) / 255 : 1,
        };
    }

    const rgb = input.match(/^rgba?\(([^)]+)\)$/);
    if (rgb) {
        const parts = rgb[1].split(/[\s,/]+/).filter(Boolean).map(Number);
        if (parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)) {
            return {
                r: parts[0],
                g: parts[1],
                b: parts[2],
                a: parts[3] ?? 1,
            };
        }
    }

    const srgb = input.match(/^color\(srgb\s+([^)]+)\)$/);
    if (srgb) {
        const parts = srgb[1].split(/[\s/]+/).filter(Boolean).map(Number);
        if (parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)) {
            return {
                r: parts[0] * 255,
                g: parts[1] * 255,
                b: parts[2] * 255,
                a: parts[3] ?? 1,
            };
        }
    }

    throw new Error(`Unsupported computed color: ${value}`);
}

function blend(foreground: RGBA, background: RGBA): RGBA {
    const alpha = foreground.a + background.a * (1 - foreground.a);
    if (alpha === 0) return { r: 0, g: 0, b: 0, a: 0 };
    const channel = (front: number, back: number) =>
        (front * foreground.a + back * background.a * (1 - foreground.a)) /
        alpha;
    return {
        r: channel(foreground.r, background.r),
        g: channel(foreground.g, background.g),
        b: channel(foreground.b, background.b),
        a: alpha,
    };
}

function luminance(color: RGBA): number {
    const channel = (value: number) => {
        const srgb = value / 255;
        return srgb <= 0.04045
            ? srgb / 12.92
            : Math.pow((srgb + 0.055) / 1.055, 2.4);
    };
    return (
        0.2126 * channel(color.r) +
        0.7152 * channel(color.g) +
        0.0722 * channel(color.b)
    );
}

export function contrast(foreground: RGBA, background: RGBA): number {
    const [lighter, darker] = [luminance(foreground), luminance(background)].sort(
        (a, b) => b - a,
    );
    return (lighter + 0.05) / (darker + 0.05);
}

function mix(from: RGBA, to: RGBA, amount: number): RGBA {
    return {
        r: from.r + (to.r - from.r) * amount,
        g: from.g + (to.g - from.g) * amount,
        b: from.b + (to.b - from.b) * amount,
        a: from.a + (to.a - from.a) * amount,
    };
}

function gradientSamples(image: string): RGBA[] {
    const colors = (image.match(COLOR_PATTERN) ?? []).map(parseColor);
    if (colors.length === 0) {
        throw new Error(`No color stops found in gradient: ${image}`);
    }
    const stops = [...colors];
    for (let index = 0; index < colors.length - 1; index += 1) {
        stops.push(mix(colors[index], colors[index + 1], 0.5));
    }
    return stops;
}

async function paintOf(locator: Locator): Promise<Paint> {
    return locator.evaluate((element) => {
        const toRgba = (value: string) => {
            const probe = document.createElement("canvas").getContext("2d");
            if (!probe) return value;
            probe.clearRect(0, 0, 1, 1);
            probe.fillStyle = value;
            probe.fillRect(0, 0, 1, 1);
            const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
            return a === 255
                ? `rgb(${r}, ${g}, ${b})`
                : `rgba(${r}, ${g}, ${b}, ${a / 255})`;
        };
        const composite = (front: string, back: string) => {
            const canvas = document.createElement("canvas").getContext("2d");
            if (!canvas) return front;
            canvas.clearRect(0, 0, 1, 1);
            canvas.fillStyle = toRgba(back);
            canvas.fillRect(0, 0, 1, 1);
            canvas.fillStyle = toRgba(front);
            canvas.fillRect(0, 0, 1, 1);
            const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
            return a === 255
                ? `rgb(${r}, ${g}, ${b})`
                : `rgba(${r}, ${g}, ${b}, ${a / 255})`;
        };
        const parentBackground = (start: Element | null) => {
            const layers: string[] = [];
            let node = start;
            while (node) {
                const style = getComputedStyle(node);
                if (style.backgroundImage === "none") {
                    layers.unshift(style.backgroundColor);
                    if (!style.backgroundColor.endsWith(", 0)")) break;
                }
                node = node.parentElement;
            }
            return layers.reduce(
                (result, layer) => composite(layer, result),
                "rgb(255, 255, 255)",
            );
        };

        const style = getComputedStyle(element);
        return {
            color: toRgba(style.color),
            bgColor: toRgba(style.backgroundColor),
            bgImage: style.backgroundImage,
            parentBg: parentBackground(element.parentElement),
        };
    });
}

export async function actionContrast(locator: Locator): Promise<number> {
    const paint = await paintOf(locator);
    const foreground = parseColor(paint.color);
    const parent = parseColor(paint.parentBg);
    const own = parseColor(paint.bgColor);

    let backgrounds: RGBA[];
    if (paint.bgImage !== "none") {
        backgrounds = gradientSamples(paint.bgImage).map((stop) =>
            blend(stop, parent),
        );
    } else {
        backgrounds = [blend(own, parent)];
    }

    return Math.min(
        ...backgrounds.map((background) => contrast(foreground, background)),
    );
}

export async function placeholderContrast(locator: Locator): Promise<number> {
    const placeholderColor = await locator.evaluate(
        (element) => getComputedStyle(element, "::placeholder").color,
    );
    const paint = await paintOf(locator);
    const background = blend(
        parseColor(paint.bgColor),
        parseColor(paint.parentBg),
    );
    return contrast(parseColor(placeholderColor), background);
}

export async function textGradientContrast(locator: Locator): Promise<number> {
    const paint = await paintOf(locator);
    if (paint.bgImage === "none") {
        throw new Error("Expected a text gradient background");
    }
    const parent = parseColor(paint.parentBg);
    return Math.min(
        ...gradientSamples(paint.bgImage).map((stop) =>
            contrast(blend(stop, parent), parent),
        ),
    );
}

export async function borderContrast(locator: Locator): Promise<number> {
    const paint = await paintOf(locator);
    const border = await locator.evaluate((element) => {
        const style = getComputedStyle(element);
        return {
            color: style.borderTopColor,
            width: parseFloat(style.borderTopWidth),
        };
    });
    if (!Number.isFinite(border.width) || border.width <= 0) {
        throw new Error("Expected a visible top border");
    }
    return contrast(parseColor(border.color), parseColor(paint.parentBg));
}

export async function focusOutlineContrast(
    page: Page,
    locator: Locator,
): Promise<{
    width: number;
    style: string;
    focusVisible: boolean;
    ratio: number;
}> {
    for (let step = 0; step < 25; step += 1) {
        await page.keyboard.press("Tab");
        if (await locator.evaluate((element) => document.activeElement === element)) {
            break;
        }
    }

    const paint = await paintOf(locator);
    const result = await locator.evaluate((element) => {
        const style = getComputedStyle(element);
        return {
            width: parseFloat(style.outlineWidth),
            style: style.outlineStyle,
            color: style.outlineColor,
            focusVisible: element.matches(":focus-visible"),
        };
    });
    const ratio = contrast(parseColor(result.color), parseColor(paint.parentBg));
    return {
        width: result.width,
        style: result.style,
        focusVisible: result.focusVisible,
        ratio,
    };
}
