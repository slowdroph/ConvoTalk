import { beforeEach, describe, expect, it, vi } from "vitest";
import { lookup } from "dns/promises";
import { isPrivateHostname, isPrivateIp } from "../utils/ssrf";

vi.mock("dns/promises", () => ({
    lookup: vi.fn(),
}));

const lookupMock = vi.mocked(lookup);

describe("ssrf", () => {
    it("classifica faixas IPv4 privadas e reservadas", () => {
        for (const ip of [
            "10.0.0.1",
            "127.0.0.1",
            "172.16.0.1",
            "172.31.255.254",
            "192.168.1.1",
            "0.0.0.0",
            "169.254.169.254",
            "100.64.0.1",
            "100.127.255.254",
        ]) {
            expect(isPrivateIp(ip), ip).toBe(true);
        }
        expect(isPrivateIp("100.128.0.1")).toBe(false);
        for (const ip of ["8.8.8.8", "1.1.1.1", "172.32.0.1", "192.169.0.1"]) {
            expect(isPrivateIp(ip), ip).toBe(false);
        }
    });

    it("classifica endereços IPv6 privados e públicos", () => {
        for (const ip of [
            "::1",
            "fc00::1",
            "fd12::1",
            "fe80::1",
            "::ffff:127.0.0.1",
            "::ffff:10.0.0.1",
            "::ffff:172.16.0.1",
            "::ffff:192.168.0.1",
        ]) {
            expect(isPrivateIp(ip), ip).toBe(true);
        }
        expect(isPrivateIp("2001:4860:4860::8888")).toBe(false);
        expect(isPrivateIp("not-an-ip")).toBe(false);
    });

    beforeEach(() => {
        lookupMock.mockReset();
    });

    it("bloqueia hostname quando qualquer resolução é privada", async () => {
        lookupMock.mockResolvedValue([
            { address: "93.184.216.34", family: 4 },
            { address: "127.0.0.1", family: 4 },
        ] as never);
        await expect(isPrivateHostname("mixed.test")).resolves.toBe(true);
    });

    it("permite hostname com apenas endereços públicos", async () => {
        lookupMock.mockResolvedValue([
            { address: "93.184.216.34", family: 4 },
        ] as never);
        await expect(isPrivateHostname("example.com")).resolves.toBe(false);
    });

    it("bloqueia hostname quando a resolução falha", async () => {
        lookupMock.mockRejectedValue(new Error("ENOTFOUND"));
        await expect(isPrivateHostname("missing.invalid")).resolves.toBe(true);
    });
});
