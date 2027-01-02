import { beforeEach, describe, expect, it, vi } from "vitest";
import api from "../../services/api";
import {
    getActivity,
    getActivityUnreadCount,
    markActivityRead,
    markAllActivityRead,
} from "../../services/activity";
import type {
    ActivityPagePayload,
    ActivityReadPayload,
    ActivityUnreadCountPayload,
} from "../../types";

vi.mock("../../services/api", () => ({
    default: {
        get: vi.fn(),
        post: vi.fn(),
        put: vi.fn(),
        patch: vi.fn(),
        delete: vi.fn(),
    },
}));

const getMock = vi.mocked(api.get);
const postMock = vi.mocked(api.post);

const countPayload: ActivityUnreadCountPayload = {
    unreadCount: 2,
    unreadCountComplete: false,
};

const pagePayload: ActivityPagePayload = {
    items: [],
    nextCursor: "next-cursor",
    unreadCount: 2,
    unreadCountComplete: true,
};

const readPayload: ActivityReadPayload = {
    ids: ["a1"],
    unreadCount: 1,
    unreadCountComplete: true,
};

beforeEach(() => {
    vi.clearAllMocks();
});

describe("activity service", () => {
    it("busca activity com paginação, filtro e cursor", async () => {
        getMock.mockResolvedValueOnce({ data: pagePayload });

        await expect(
            getActivity({ limit: 10, filter: "unread", cursor: "abc" }),
        ).resolves.toEqual(pagePayload);

        expect(getMock).toHaveBeenCalledWith("/activity", {
            params: { limit: 10, filter: "unread", cursor: "abc" },
            signal: undefined,
        });
    });

    it("busca a página inicial com parâmetros padrão", async () => {
        getMock.mockResolvedValueOnce({ data: pagePayload });

        await expect(getActivity()).resolves.toEqual(pagePayload);

        expect(getMock).toHaveBeenCalledWith("/activity", {
            params: {},
            signal: undefined,
        });
    });

    it("busca o snapshot de unread count", async () => {
        getMock.mockResolvedValueOnce({ data: countPayload });

        await expect(getActivityUnreadCount()).resolves.toEqual(countPayload);

        expect(getMock).toHaveBeenCalledWith("/activity/unread-count", {
            signal: undefined,
        });
    });

    it("marca ids específicos como lidos com POST", async () => {
        postMock.mockResolvedValueOnce({ data: readPayload });

        await expect(
            markActivityRead({ ids: ["a1"] }),
        ).resolves.toEqual(readPayload);

        expect(postMock).toHaveBeenCalledWith(
            "/activity/read",
            { ids: ["a1"] },
            { signal: undefined },
        );
    });

    it("marca todos como lidos com POST body { all: true }", async () => {
        const allPayload: ActivityReadPayload = {
            through: "2026-01-02T00:00:00.000Z",
            unreadCount: 0,
            unreadCountComplete: true,
        };
        postMock.mockResolvedValueOnce({ data: allPayload });

        await expect(markAllActivityRead()).resolves.toEqual(allPayload);

        expect(postMock).toHaveBeenCalledWith(
            "/activity/read",
            { all: true },
            { signal: undefined },
        );
    });

    it("propaga o erro existente sem transformar o envelope", async () => {
        const error = {
            response: {
                status: 400,
                data: {
                    success: false,
                    error: {
                        code: "VALIDATION_ERROR",
                        message: "Invalid filter.",
                    },
                },
            },
        };
        getMock.mockRejectedValueOnce(error);

        await expect(getActivity({ filter: "unread" })).rejects.toBe(error);
    });
});
