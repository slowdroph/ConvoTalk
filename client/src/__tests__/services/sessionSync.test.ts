import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    publishSessionChange,
    resetSessionSyncForTests,
    subscribeSessionChanges,
    type SessionChange,
} from "../../services/sessionSync";

function dispatchStorageChange(change: SessionChange | string): void {
    window.dispatchEvent(
        new StorageEvent("storage", {
            key: "chat_session_change",
            newValue:
                typeof change === "string" ? change : JSON.stringify(change),
        }),
    );
}

describe("sessionSync", () => {
    beforeEach(() => {
        resetSessionSyncForTests();
        localStorage.clear();
    });

    afterEach(() => {
        resetSessionSyncForTests();
    });

    it("entrega mudanças recebidas via storage e ignora duplicatas", () => {
        const listener = vi.fn();
        const unsubscribe = subscribeSessionChanges(listener);
        const change: SessionChange = {
            id: "change-1",
            reason: "login",
            userId: "u2",
            at: 100,
        };

        dispatchStorageChange(change);
        dispatchStorageChange(change);

        expect(listener).toHaveBeenCalledTimes(1);
        expect(listener).toHaveBeenCalledWith(change);
        unsubscribe();
    });

    it("ignora payloads inválidos e chaves diferentes", () => {
        const listener = vi.fn();
        const unsubscribe = subscribeSessionChanges(listener);

        dispatchStorageChange("não é json");
        dispatchStorageChange(JSON.stringify({ id: 1 }));
        window.dispatchEvent(
            new StorageEvent("storage", {
                key: "outra-chave",
                newValue: JSON.stringify({
                    id: "x",
                    reason: "logout",
                    userId: null,
                    at: 1,
                }),
            }),
        );

        expect(listener).not.toHaveBeenCalled();
        unsubscribe();
    });

    it("publica no storage e não dispara o próprio listener", () => {
        const listener = vi.fn();
        const unsubscribe = subscribeSessionChanges(listener);

        publishSessionChange("logout", null);

        const stored = JSON.parse(
            localStorage.getItem("chat_session_change") ?? "{}",
        ) as SessionChange;
        expect(stored.reason).toBe("logout");
        expect(stored.userId).toBeNull();
        expect(listener).not.toHaveBeenCalled();
        unsubscribe();
    });

    it("remove o listener de storage ao cancelar a inscrição", () => {
        const listener = vi.fn();
        const unsubscribe = subscribeSessionChanges(listener);
        unsubscribe();

        dispatchStorageChange({
            id: "change-2",
            reason: "logout",
            userId: null,
            at: 2,
        });

        expect(listener).not.toHaveBeenCalled();
    });
});
