import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createServer, type Server } from "http";
import type { AddressInfo } from "net";
import { fetchLinkPreview, getLinkPreview } from "../services/linkPreview";

vi.mock("../utils/ssrf", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../utils/ssrf")>();
    return {
        ...actual,
        isPrivateIp: vi.fn(() => false),
    };
});

let server: Server;
let baseUrl: string;

function htmlPage(meta: string, title = "Fallback Title"): string {
    return `<!doctype html><html><head><title>${title}</title>${meta}</head><body>ok</body></html>`;
}

beforeAll(async () => {
    server = createServer((req, res) => {
        const url = new URL(req.url || "/", "http://localhost");
        switch (url.pathname) {
            case "/og":
                res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
                res.end(
                    htmlPage(
                        `<meta property="og:title" content="Ol&amp; bem-vindo">` +
                            `<meta property="og:description" content="Descricao &quot;boa&quot;">` +
                            `<meta property="og:image" content="https://cdn.test/image.png">`,
                    ),
                );
                return;
            case "/twitter":
                res.writeHead(200, { "content-type": "text/html" });
                res.end(
                    htmlPage(
                        `<meta name="twitter:title" content="Twitter title">` +
                            `<meta name="twitter:description" content="Twitter desc">` +
                            `<meta name="twitter:image" content="https://cdn.test/tw.png">`,
                    ),
                );
                return;
            case "/title":
                res.writeHead(200, { "content-type": "text/html" });
                res.end(htmlPage("", "  Only Title  "));
                return;
            case "/plain":
                res.writeHead(200, { "content-type": "application/json" });
                res.end('{"ok":true}');
                return;
            case "/missing":
                res.writeHead(404, { "content-type": "text/html" });
                res.end("not found");
                return;
            case "/redirect":
                res.writeHead(302, { location: "/og" });
                res.end();
                return;
            case "/array-header":
                res.writeHead(301, {
                    location: "/title",
                    "set-cookie": ["a=1", "b=2"],
                });
                res.end();
                return;
            case "/no-location":
                res.writeHead(302);
                res.end();
                return;
            case "/loop":
                res.writeHead(302, { location: "/loop" });
                res.end();
                return;
            case "/long":
                res.writeHead(200, { "content-type": "text/html" });
                res.end(
                    "<html><head><title>" +
                        "x".repeat(160) +
                        "</title></head><body></body></html>" +
                        "<meta name=\"description\" content=\"" +
                        "y".repeat(450) +
                        "\">",
                );
                return;
            default:
                res.writeHead(404);
                res.end();
        }
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as AddressInfo).port;
    baseUrl = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("link preview fetcher", () => {
    it("extrai metadados Open Graph e decodifica entidades", async () => {
        const preview = await fetchLinkPreview(`${baseUrl}/og`);
        expect(preview).toEqual({
            url: `${baseUrl}/og`,
            title: "Ol& bem-vindo",
            description: 'Descricao "boa"',
            image: "https://cdn.test/image.png",
        });
    });

    it("usa tags do Twitter como alternativa", async () => {
        const preview = await fetchLinkPreview(`${baseUrl}/twitter`);
        expect(preview.title).toBe("Twitter title");
        expect(preview.description).toBe("Twitter desc");
        expect(preview.image).toBe("https://cdn.test/tw.png");
    });

    it("usa title como fallback e trunca campos longos", async () => {
        const titleOnly = await fetchLinkPreview(`${baseUrl}/title`);
        expect(titleOnly.title).toBe("Only Title");
        expect(titleOnly.description).toBeUndefined();

        const long = await fetchLinkPreview(`${baseUrl}/long`);
        expect(long.title.length).toBe(150);
        expect(long.description?.length).toBe(400);
    });

    it("rejeita conteúdo não HTML e respostas de erro", async () => {
        await expect(fetchLinkPreview(`${baseUrl}/plain`)).rejects.toThrow(
            "Not HTML",
        );
        await expect(fetchLinkPreview(`${baseUrl}/missing`)).rejects.toThrow(
            "HTTP 404",
        );
    });

    it("segue redirecionamentos e rejeita redirecionamentos inválidos", async () => {
        const redirected = await fetchLinkPreview(`${baseUrl}/redirect`);
        expect(redirected.title).toContain("bem-vindo");

        const arrayHeader = await fetchLinkPreview(`${baseUrl}/array-header`);
        expect(arrayHeader.title).toBe("Only Title");

        await expect(fetchLinkPreview(`${baseUrl}/no-location`)).rejects.toThrow(
            "Redirect without location",
        );
        await expect(fetchLinkPreview(`${baseUrl}/loop`)).rejects.toThrow(
            "Too many redirects",
        );
    });

    it("cacheia sucessos e falhas e deduplica requisições concorrentes", async () => {
        const first = await getLinkPreview(`${baseUrl}/og`);
        const second = await getLinkPreview(`${baseUrl}/og`);
        expect(second).toBe(first);

        const [a, b] = await Promise.all([
            getLinkPreview(`${baseUrl}/twitter`),
            getLinkPreview(`${baseUrl}/twitter`),
        ]);
        expect(a).toBe(b);

        await expect(getLinkPreview(`${baseUrl}/plain`)).rejects.toThrow(
            "Not HTML",
        );
        await expect(getLinkPreview(`${baseUrl}/plain`)).rejects.toThrow(
            "Cached failure",
        );
    });
});
