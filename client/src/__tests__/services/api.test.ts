import { beforeEach, describe, expect, it, vi } from "vitest";

const { postMock, createMock } = vi.hoisted(() => {
    const postMock = vi.fn();
    const createMock = vi.fn(() => ({
        get: vi.fn(),
        post: vi.fn(),
        delete: vi.fn(),
        interceptors: {
            request: { use: vi.fn() },
            response: { use: vi.fn() },
        },
    }));
    return { postMock, createMock };
});

vi.mock("axios", () => ({
    default: {
        create: createMock,
        post: postMock,
    },
}));

import {
    SessionIdentityMismatchError,
    getAccessToken,
    setAccessToken,
    setExpectedUserId,
    setIdentityMismatchHandler,
    refreshAccessToken,
} from "../../services/api";

describe("refreshAccessToken", () => {
    beforeEach(() => {
        postMock.mockReset();
        localStorage.clear();
        setAccessToken(null);
        setExpectedUserId(null);
        setIdentityMismatchHandler(null);
    });

    it("renova o token quando a identidade retornada é a esperada", async () => {
        setExpectedUserId("user-a");
        postMock.mockResolvedValue({
            data: { token: "token-a", user: { _id: "user-a" } },
        });

        await expect(refreshAccessToken()).resolves.toBe("token-a");
        expect(getAccessToken()).toBe("token-a");
        expect(localStorage.getItem("chat_has_session")).toBe("1");
    });

    it("rejeita a renovação quando outra conta assume a sessão", async () => {
        setExpectedUserId("user-a");
        const mismatchHandler = vi.fn();
        setIdentityMismatchHandler(mismatchHandler);
        postMock.mockResolvedValue({
            data: { token: "token-b", user: { _id: "user-b" } },
        });

        await expect(refreshAccessToken()).rejects.toBeInstanceOf(
            SessionIdentityMismatchError,
        );

        expect(getAccessToken()).toBeNull();
        expect(localStorage.getItem("chat_has_session")).toBeNull();
        expect(mismatchHandler).toHaveBeenCalledWith({
            expectedUserId: "user-a",
            actualUserId: "user-b",
        });
    });

    it("limpa a promessa em andamento antes de avisar a troca de identidade", async () => {
        setExpectedUserId("user-a");
        postMock.mockResolvedValueOnce({
            data: { token: "token-b", user: { _id: "user-b" } },
        });
        let followUp: Promise<string | null> | null = null;
        setIdentityMismatchHandler(() => {
            setExpectedUserId(null);
            followUp = refreshAccessToken();
        });
        postMock.mockResolvedValueOnce({
            data: { token: "token-b2", user: { _id: "user-b" } },
        });

        await expect(refreshAccessToken()).rejects.toBeInstanceOf(
            SessionIdentityMismatchError,
        );

        expect(followUp).not.toBeNull();
        await expect(followUp).resolves.toBe("token-b2");
        expect(postMock).toHaveBeenCalledTimes(2);
        expect(getAccessToken()).toBe("token-b2");
    });

    it("remove a flag de sessão quando o refresh responde 401", async () => {
        localStorage.setItem("chat_has_session", "1");
        postMock.mockRejectedValue({ response: { status: 401 } });

        await expect(refreshAccessToken()).resolves.toBeNull();
        expect(getAccessToken()).toBeNull();
        expect(localStorage.getItem("chat_has_session")).toBeNull();
    });

    it("mantém a flag de sessão em falha de rede", async () => {
        localStorage.setItem("chat_has_session", "1");
        postMock.mockRejectedValue(new Error("network"));

        await expect(refreshAccessToken()).rejects.toThrow("network");
        expect(getAccessToken()).toBeNull();
        expect(localStorage.getItem("chat_has_session")).toBe("1");
    });
});
