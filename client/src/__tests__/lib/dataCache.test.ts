import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    clearAllCache,
    getCacheEntry,
    getCacheEpoch,
    isCacheStale,
    removeCacheEntry,
    runCachedRequest,
    setCacheEntry,
    updateCacheEntry,
} from "../../lib/dataCache";

describe("dataCache", () => {
    beforeEach(() => {
        clearAllCache();
    });

    it("isola entradas pelo escopo da conta", () => {
        setCacheEntry("user-a", "rooms", ["a"]);
        setCacheEntry("user-b", "rooms", ["b"]);

        expect(getCacheEntry<string[]>("user-a", "rooms")?.data).toEqual(["a"]);
        expect(getCacheEntry<string[]>("user-b", "rooms")?.data).toEqual(["b"]);
        expect(getCacheEntry<string[]>("anonymous", "rooms")).toBeUndefined();
    });

    it("atualiza e remove entradas apenas do escopo informado", () => {
        setCacheEntry("u1", "profile:1", { name: "Ana" });
        setCacheEntry("u2", "profile:1", { name: "Bia" });

        const updated = updateCacheEntry<{ name: string }>(
            "u1",
            "profile:1",
            (current) => ({ ...current, name: "Ana Maria" }),
        );
        expect(updated?.data.name).toBe("Ana Maria");
        expect(getCacheEntry<{ name: string }>("u2", "profile:1")?.data.name).toBe(
            "Bia",
        );

        removeCacheEntry("u1", "profile:1");
        expect(getCacheEntry("u1", "profile:1")).toBeUndefined();
        expect(
            getCacheEntry<{ name: string }>("u2", "profile:1")?.data.name,
        ).toBe("Bia");
    });

    it("detecta dados obsoletos com base no timestamp", () => {
        const entry = setCacheEntry("u1", "rooms", [], 1000);

        expect(isCacheStale(entry, 500, 1400)).toBe(false);
        expect(isCacheStale(entry, 500, 1600)).toBe(true);
    });

    it("deduplica requisições em andamento e grava o resultado", async () => {
        let resolveRequest!: (value: string) => void;
        const request = vi.fn(
            () =>
                new Promise<string>((resolve) => {
                    resolveRequest = resolve;
                }),
        );

        const first = runCachedRequest("u1", "key", request);
        const second = runCachedRequest("u1", "key", request);

        expect(first).toBe(second);
        expect(request).toHaveBeenCalledTimes(1);

        resolveRequest("ok");
        await expect(first).resolves.toBe("ok");
        expect(getCacheEntry<string>("u1", "key")?.data).toBe("ok");

        await runCachedRequest("u1", "key", async () => "fresh");
        expect(request).toHaveBeenCalledTimes(1);
    });

    it("descarta respostas antigas após limpar o cache", async () => {
        let resolveRequest!: (value: string) => void;
        const promise = runCachedRequest(
            "u1",
            "key",
            () =>
                new Promise<string>((resolve) => {
                    resolveRequest = resolve;
                }),
        );
        const epochBefore = getCacheEpoch();

        clearAllCache();
        resolveRequest("stale");
        await expect(promise).resolves.toBe("stale");

        expect(getCacheEntry("u1", "key")).toBeUndefined();
        expect(getCacheEpoch()).toBe(epochBefore + 1);
    });
});
