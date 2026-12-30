import { describe, expect, it } from "vitest";
import { createBoundedMessageDedupe } from "../../../../features/chat/conversation/refs";

describe("createBoundedMessageDedupe", () => {
    it("deduplica por sala e permite limpar uma sala ou tudo", () => {
        const dedupe = createBoundedMessageDedupe();
        dedupe.add("r1", "m1");
        dedupe.add("r2", "m1");

        expect(dedupe.has("r1", "m1")).toBe(true);
        expect(dedupe.has("r2", "m1")).toBe(true);
        expect(dedupe.has("r1", "m2")).toBe(false);

        dedupe.clearRoom("r1");
        expect(dedupe.has("r1", "m1")).toBe(false);
        expect(dedupe.has("r2", "m1")).toBe(true);

        dedupe.clearAll();
        expect(dedupe.has("r2", "m1")).toBe(false);
    });

    it("mantém apenas os IDs mais recentes por sala", () => {
        const dedupe = createBoundedMessageDedupe(2, 10);
        dedupe.add("r1", "m1");
        dedupe.add("r1", "m2");
        dedupe.add("r1", "m3");

        expect(dedupe.has("r1", "m1")).toBe(false);
        expect(dedupe.has("r1", "m2")).toBe(true);
        expect(dedupe.has("r1", "m3")).toBe(true);
    });

    it("descarta as salas menos recentes quando ultrapassa o limite", () => {
        const dedupe = createBoundedMessageDedupe(5, 2);
        dedupe.add("r1", "m1");
        dedupe.add("r2", "m2");
        dedupe.add("r3", "m3");

        expect(dedupe.has("r1", "m1")).toBe(false);
        expect(dedupe.has("r2", "m2")).toBe(true);
        expect(dedupe.has("r3", "m3")).toBe(true);
    });
});
