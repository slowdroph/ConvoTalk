import { beforeEach, describe, expect, it, vi } from "vitest";
import api from "../../../services/api";
import {
    blockUser,
    getProfilePosts,
    getProfileStats,
    getPublicProfile,
    removeAvatar,
    unblockUser,
    updateAbout,
    updateAvatar,
} from "../../../features/profile/services/profileApi";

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
const apiDelete = vi.mocked(api.delete);

beforeEach(() => {
    vi.clearAllMocks();
});

describe("profileApi", () => {
    it("consulta perfil público, posts e estatísticas", async () => {
        apiGet.mockResolvedValue({ data: { _id: "u1" } });

        await getPublicProfile("u1");
        expect(apiGet).toHaveBeenLastCalledWith("/user/u1/profile");

        await getProfilePosts("u1", { limit: 10, media: true, authored: true });
        expect(apiGet).toHaveBeenLastCalledWith("/posts/user/u1", {
            params: { limit: 10, media: true, authored: true },
        });

        await getProfilePosts("u1");
        expect(apiGet).toHaveBeenLastCalledWith("/posts/user/u1", {
            params: {},
        });

        await getProfileStats("u1");
        expect(apiGet).toHaveBeenLastCalledWith("/posts/profile/u1/stats");
    });

    it("atualiza dados sobre e ações de bloqueio", async () => {
        apiPut.mockResolvedValue({ data: { _id: "u1" } });
        apiPost.mockResolvedValue({ data: {} });
        apiDelete.mockResolvedValue({ data: {} });

        await updateAbout({
            bio: "nova bio",
            interests: ["ai"],
            status: "online",
        });
        expect(apiPut).toHaveBeenCalledWith("/user/about", {
            bio: "nova bio",
            interests: ["ai"],
            status: "online",
        });

        await blockUser("u2");
        expect(apiPost).toHaveBeenCalledWith("/user/u2/block");

        await unblockUser("u2");
        expect(apiDelete).toHaveBeenCalledWith("/user/u2/block");
    });

    it("envia e remove avatar", async () => {
        apiPut.mockResolvedValue({ data: { avatar: "url" } });
        apiDelete.mockResolvedValue({ data: { avatar: "" } });
        const file = new File(["img"], "avatar.png", { type: "image/png" });

        await updateAvatar(file);
        expect(apiPut).toHaveBeenCalledWith(
            "/user/avatar",
            expect.any(FormData),
            { headers: { "Content-Type": "multipart/form-data" } },
        );
        const form = apiPut.mock.calls[0][1] as FormData;
        expect(form.get("avatar")).toBe(file);

        await removeAvatar();
        expect(apiDelete).toHaveBeenCalledWith("/user/avatar");
    });
});
