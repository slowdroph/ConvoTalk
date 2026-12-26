import { defineConfig, devices } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientPort = process.env.E2E_CLIENT_PORT || "5174";
const serverPort = process.env.E2E_SERVER_PORT || "3100";
const clientUrl = `http://127.0.0.1:${clientPort}`;

export default defineConfig({
    testDir: "./e2e/specs",
    fullyParallel: false,
    workers: 1,
    timeout: 60_000,
    retries: process.env.CI ? 2 : 0,
    reporter: [["list"]],
    use: {
        baseURL: `${clientUrl}/`,
        locale: "en-US",
        trace: "retain-on-failure",
        screenshot: "only-on-failure",
    },
    projects: [
        {
            name: "chromium",
            use: { ...devices["Desktop Chrome"] },
        },
    ],
    webServer: [
        {
            command: "npx tsx src/e2e/e2eServer.ts",
            cwd: path.resolve(__dirname, "../server"),
            url: `http://localhost:${serverPort}/api/health`,
            reuseExistingServer: false,
            timeout: 60_000,
            env: {
                ...process.env,
                PORT: serverPort,
                CLIENT_URL: clientUrl,
            },
        },
        {
            command: "npm run dev",
            cwd: path.resolve(__dirname, "."),
            url: clientUrl,
            reuseExistingServer: false,
            timeout: 60_000,
            env: {
                ...process.env,
                VITE_API_TARGET: `http://127.0.0.1:${serverPort}`,
                VITE_PORT: clientPort,
            },
        },
    ],
});
