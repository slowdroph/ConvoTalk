/// <reference types="node" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const clientRoot = process.cwd();
const netlify = readFileSync(resolve(clientRoot, "netlify.toml"), "utf8");
const nginx = readFileSync(resolve(clientRoot, "nginx.conf"), "utf8");
const verifySeo = readFileSync(
    resolve(clientRoot, "scripts/verify-seo.mjs"),
    "utf8",
);
const prerender = readFileSync(
    resolve(clientRoot, "scripts/prerender.mjs"),
    "utf8",
);

interface NetlifyRedirect {
    from: string;
    to: string;
    status: number;
}

function netlifyRedirects(): NetlifyRedirect[] {
    return Array.from(
        netlify.matchAll(
            /\[\[redirects\]\]\s*\n\s*from = "([^"]+)"\s*\n\s*to = "([^"]+)"\s*\n\s*status = (\d+)/g,
        ),
        (match) => ({
            from: match[1],
            to: match[2],
            status: Number(match[3]),
        }),
    );
}

function netlifyHeaderBlocks(): Array<{ for: string; values: string }> {
    const starts = Array.from(
        netlify.matchAll(/\[\[headers\]\]\s*\n\s*for = "([^"]+)"/g),
    );
    return starts.map((match, index) => {
        const start = match.index ?? 0;
        const end = starts[index + 1]?.index ?? netlify.length;
        return { for: match[1], values: netlify.slice(start, end) };
    });
}

function matchesPattern(pattern: string, path: string): boolean {
    if (pattern.endsWith("/*")) {
        const prefix = pattern.slice(0, -2);
        return path === prefix || path.startsWith(`${prefix}/`);
    }
    return pattern === path;
}

const APP_SHELL_ROUTES = [
    "/chat",
    "/chat/some-room",
    "/feed",
    "/discover",
    "/discover/groups",
    "/friends",
    "/friends?tab=incoming",
    "/profile",
    "/profile/some-user",
    "/profile/edit",
    "/settings",
    "/settings/appearance",
    "/settings/not-a-section",
    "/verify-email",
    "/reset-password",
    "/confirm-email-change",
];

const PUBLIC_ROUTES = [
    "/",
    "/login",
    "/register",
    "/terms",
    "/privacy",
    "/features",
    "/how-it-works",
    "/architecture",
    "/security",
    "/forgot-password",
    "/es",
    "/es/login",
    "/es/register",
    "/pt-br/register",
    "/fr/register",
    "/es/features",
];

describe("hosting fallback configuration", () => {
    it("rewrites every private/client-only route to the app shell on Netlify", () => {
        const redirects = netlifyRedirects().filter(
            (redirect) =>
                redirect.to === "/app.html" && redirect.status === 200,
        );

        for (const route of APP_SHELL_ROUTES) {
            const path = route.split("?")[0];
            expect(
                redirects.some((redirect) =>
                    matchesPattern(redirect.from, path),
                ),
                `missing Netlify app rewrite for ${route}`,
            ).toBe(true);
        }
    });

    it("keeps the Netlify rules targeted without a catch-all or public-route capture", () => {
        const redirects = netlifyRedirects();
        const appRedirects = redirects.filter(
            (redirect) => redirect.to === "/app.html",
        );

        for (const redirect of appRedirects) {
            expect(
                ["/*", "/:splat", "/app/*", "/:path*"].includes(redirect.from),
                `broad app rewrite ${redirect.from}`,
            ).toBe(false);
        }

        for (const route of PUBLIC_ROUTES) {
            expect(
                appRedirects.some((redirect) =>
                    matchesPattern(redirect.from, route),
                ),
                `${route} must not be captured by an app rewrite`,
            ).toBe(false);
        }
        expect(
            redirects.some(
                (redirect) =>
                    redirect.from === "/en/*" &&
                    redirect.to === "/:splat" &&
                    redirect.status === 301,
            ),
        ).toBe(true);
    });

    it("marks private Netlify routes including friends, discover children and settings sections noindex", () => {
        const headers = netlifyHeaderBlocks();
        for (const pattern of [
            "/friends",
            "/discover",
            "/discover/*",
            "/settings",
            "/settings/*",
            "/profile",
            "/profile/*",
        ]) {
            const block = headers.find((header) => header.for === pattern);
            expect(block, `missing header block ${pattern}`).toBeDefined();
            expect(block?.values).toMatch(
                /X-Robots-Tag\s*=\s*"noindex, nofollow"/,
            );
        }
    });

    it("adds friends to the nginx noindex map and SPA location without weakening real 404s", () => {
        const robotsLine = nginx
            .split(/\r?\n/)
            .find((line) => line.includes("noindex, nofollow"));
        expect(robotsLine).toBeDefined();
        expect(robotsLine).toMatch(
            /~?\^\/\(chat\|feed\|discover\|friends\|profile\|settings\|verify-email\|reset-password\|confirm-email-change\)\(\/\|\$\)/,
        );

        const spaLocation =
            /location ~ \^\/\(([^)]*)\)\(\/\|\$\) \{\s*\n\s*try_files \/app\.html =404;/.exec(
                nginx,
            );
        expect(spaLocation).not.toBeNull();
        expect(spaLocation?.[1]).toContain("discover|friends|profile|settings");
        expect(nginx).toMatch(
            /location \/\s*\{\s*\n\s*try_files \$uri\.html \$uri \$uri\/index\.html =404;/,
        );
        expect(nginx).toContain("error_page 404 /404.html;");
    });

    it("prerenders /register and checks it plus the new private routes in verify-seo", () => {
        expect(prerender).toMatch(
            /\{\s*path: "\/register",\s*source: "src\/pages\/RegisterPage\.tsx"\s*\}/,
        );
        expect(verifySeo).toMatch(
            /\{\s*path: "\/register",\s*indexable: true\s*\}/,
        );
        for (const route of [
            '"/friends"',
            '"/friends?tab=incoming"',
            '"/discover/groups"',
            '"/profile/edit"',
            '"/settings/appearance"',
            '"/settings/not-a-section"',
        ]) {
            expect(verifySeo, `verify-seo missing ${route}`).toContain(route);
        }
    });
});
