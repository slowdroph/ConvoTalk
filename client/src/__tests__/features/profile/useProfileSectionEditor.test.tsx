import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import {
    toAboutInput,
    useProfileSectionEditor,
} from "../../../features/profile/hooks/useProfileSectionEditor";
import { updateAbout } from "../../../features/profile/services/profileApi";
import type { PublicProfile } from "../../../types";

const { authState, showToastMock } = vi.hoisted(() => ({
    authState: {
        user: {
            _id: "me",
            name: "Eu",
            email: "me@example.com",
            publicId: "ME",
            verified: true,
        },
        updateUser: vi.fn(),
    },
    showToastMock: vi.fn(),
}));

vi.mock("../../../hooks/useAuth", () => ({
    useAuth: () => authState,
}));

vi.mock("../../../contexts/ToastContext", () => ({
    useToast: () => ({ showToast: showToastMock }),
}));

vi.mock("../../../features/profile/services/profileApi", () => ({
    updateAbout: vi.fn(),
}));

const updateAboutMock = vi.mocked(updateAbout);

const profile: PublicProfile = {
    _id: "me",
    name: "Eu",
    publicId: "ME",
    avatar: "",
    status: "Disponível",
    country: "BR",
    city: "São Paulo",
    bio: "Bio",
    interests: ["ai"],
    languages: ["pt"],
    languageLevels: { pt: "native" },
    birthdate: "1990-05-20T00:00:00.000Z",
    gender: "other",
    createdAt: "2026-01-01T00:00:00.000Z",
    friendship: { status: "none" },
} as PublicProfile;

beforeEach(() => {
    vi.clearAllMocks();
    authState.user = {
        _id: "me",
        name: "Eu",
        email: "me@example.com",
        publicId: "ME",
        verified: true,
    };
});

describe("toAboutInput", () => {
    it("mapeia o perfil para o payload de atualização e aplica patch", () => {
        expect(toAboutInput(profile, { status: "Novo" })).toEqual({
            bio: "Bio",
            interests: ["ai"],
            gender: "other",
            birthdate: "1990-05-20",
            country: "BR",
            city: "São Paulo",
            languages: ["pt"],
            languageLevels: { pt: "native" },
            status: "Novo",
        });
    });

    it("normaliza campos ausentes e idiomas vazios", () => {
        expect(
            toAboutInput({
                ...profile,
                bio: undefined,
                interests: undefined,
                languages: [],
                languageLevels: {},
                status: undefined,
                birthdate: null,
                country: "",
                city: "",
            } as unknown as PublicProfile),
        ).toEqual({
            bio: "",
            interests: [],
            gender: "other",
            birthdate: null,
            country: null,
            city: null,
            languages: undefined,
            languageLevels: undefined,
            status: "",
        });
    });
});

describe("useProfileSectionEditor", () => {
    it("gerencia início, cancelamento e edição apenas para usuário verificado", () => {
        const { result, rerender } = renderHook(() =>
            useProfileSectionEditor(profile),
        );

        expect(result.current.canEdit).toBe(true);
        act(() => result.current.start("bio"));
        expect(result.current.active).toBe("bio");
        expect(result.current.isEditing("bio")).toBe(true);
        act(() => result.current.cancel());
        expect(result.current.active).toBeNull();

        authState.user = { ...authState.user, verified: false };
        rerender();
        expect(result.current.canEdit).toBe(false);
        act(() => result.current.start("status"));
        expect(result.current.active).toBeNull();
    });

    it("salva seção, atualiza usuário, mostra toast e chama callback", async () => {
        const updated = { ...profile, status: "Novo status" };
        updateAboutMock.mockResolvedValue(updated as never);
        const onSaved = vi.fn().mockResolvedValue(undefined);

        const { result } = renderHook(() =>
            useProfileSectionEditor(profile, onSaved),
        );
        act(() => result.current.start("status"));

        let saved = false;
        await act(async () => {
            saved = await result.current.save({ status: "Novo status" });
        });

        expect(saved).toBe(true);
        expect(updateAboutMock).toHaveBeenCalledWith(
            expect.objectContaining({ status: "Novo status" }),
        );
        expect(authState.updateUser).toHaveBeenCalledWith(updated);
        expect(showToastMock).toHaveBeenCalledWith(
            expect.objectContaining({ type: "success" }),
        );
        expect(onSaved).toHaveBeenCalledTimes(1);
        expect(result.current.active).toBeNull();
        expect(result.current.saving).toBe(false);
        expect(result.current.error).toBeNull();
    });

    it("expõe erro e retorna false quando a API falha", async () => {
        updateAboutMock.mockRejectedValue(new Error("falhou salvar"));
        const onSaved = vi.fn();

        const { result } = renderHook(() =>
            useProfileSectionEditor(profile, onSaved),
        );
        act(() => result.current.start("bio"));

        let saved = true;
        await act(async () => {
            saved = await result.current.save({ bio: "x" });
        });

        expect(saved).toBe(false);
        expect(result.current.error).toBe("falhou salvar");
        expect(showToastMock).toHaveBeenCalledWith(
            expect.objectContaining({ type: "error", message: "falhou salvar" }),
        );
        expect(onSaved).not.toHaveBeenCalled();
        expect(result.current.active).toBe("bio");
        expect(result.current.saving).toBe(false);
    });

    it("ignora save sem perfil e save concorrente", async () => {
        const withoutProfile = renderHook(() =>
            useProfileSectionEditor(null),
        );
        expect(
            await withoutProfile.result.current.save({ bio: "x" }),
        ).toBe(false);
        expect(updateAboutMock).not.toHaveBeenCalled();

        let resolveSave!: (
            value: Awaited<ReturnType<typeof updateAbout>>,
        ) => void;
        updateAboutMock.mockImplementation(
            () =>
                new Promise<Awaited<ReturnType<typeof updateAbout>>>(
                    (resolve) => {
                        resolveSave = resolve;
                    },
                ),
        );
        const { result } = renderHook(() => useProfileSectionEditor(profile));

        let first!: Promise<boolean>;
        await act(async () => {
            first = result.current.save({ bio: "a" });
        });
        expect(result.current.saving).toBe(true);
        expect(await result.current.save({ bio: "b" })).toBe(false);

        await act(async () => {
            resolveSave({ ...authState.user, bio: "a" });
            expect(await first).toBe(true);
        });
        expect(updateAboutMock).toHaveBeenCalledTimes(1);
    });
});
