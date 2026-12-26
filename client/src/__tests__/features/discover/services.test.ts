import { beforeEach, describe, expect, it, vi } from "vitest";
import api from "../../../services/api";
import { getDiscoverUsers } from "../../../features/discover/services/discoverApi";
import {
    createGroup,
    getPublicGroupPreview,
    getPublicGroups,
    joinPublicGroup,
    uploadGroupAvatar,
} from "../../../features/groups/services/groupsApi";
import type { DiscoverRequestQuery } from "../../../features/discover/utils";

vi.mock("../../../services/api", () => ({
    default: {
        get: vi.fn(),
        post: vi.fn(),
        put: vi.fn(),
        delete: vi.fn(),
    },
}));

const apiGet = vi.mocked(api.get);
const apiPost = vi.mocked(api.post);
const apiPut = vi.mocked(api.put);

beforeEach(() => {
    vi.clearAllMocks();
});

describe("discoverApi", () => {
    it("consulta pessoas com os parâmetros e signal recebidos", async () => {
        const data = {
            mode: "suggested",
            page: 1,
            hasMore: false,
            users: [],
        };
        apiGet.mockResolvedValue({ data });
        const params: DiscoverRequestQuery = {
            sort: "active",
            page: 1,
            limit: 12,
        };
        const controller = new AbortController();

        await expect(
            getDiscoverUsers(params, controller.signal),
        ).resolves.toBe(data);
        expect(apiGet).toHaveBeenCalledWith("/users/discover", {
            params,
            signal: controller.signal,
        });
    });
});

describe("groupsApi", () => {
    it("busca grupos, preview e entra em grupo público", async () => {
        apiGet.mockResolvedValue({ data: { groups: [] } });
        apiPost.mockResolvedValue({ data: { alreadyMember: false } });

        const params = {
            sort: "active" as const,
            page: 1,
            limit: 12,
        };
        const controller = new AbortController();

        await getPublicGroups(params, controller.signal);
        expect(apiGet).toHaveBeenCalledWith("/rooms/public", {
            params,
            signal: controller.signal,
        });

        await getPublicGroupPreview("g1", controller.signal);
        expect(apiGet).toHaveBeenCalledWith("/rooms/public/g1", {
            signal: controller.signal,
        });

        await joinPublicGroup("g1");
        expect(apiPost).toHaveBeenCalledWith("/rooms/g1/join");
    });

    it("cria grupo e envia avatar em FormData", async () => {
        apiPost.mockResolvedValue({ data: { _id: "g1" } });
        apiPut.mockResolvedValue({ data: {} });
        const input = {
            name: "Grupo",
            description: "desc",
            participantIds: ["u1", "u2"],
            visibility: "public" as const,
            interests: ["ai"],
        };

        await createGroup(input);
        expect(apiPost).toHaveBeenCalledWith("/rooms/group", input);

        const file = new File(["x"], "avatar.png", { type: "image/png" });
        await uploadGroupAvatar("g1", file);
        expect(apiPut).toHaveBeenCalledWith(
            "/rooms/g1/avatar",
            expect.any(FormData),
            { headers: { "Content-Type": "multipart/form-data" } },
        );
        const form = apiPut.mock.calls[0][1] as FormData;
        expect(form.get("avatar")).toBe(file);
    });
});
