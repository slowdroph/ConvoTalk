import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import i18n from "../../../i18n";
import GettingStarted from "../../../features/onboarding/components/GettingStarted";

function renderChecklist(
    overrides: Partial<Parameters<typeof GettingStarted>[0]> = {},
) {
    const props = {
        roomId: undefined,
        rooms: [],
        roomsLoading: false,
        roomsError: null,
        activeRoomData: null,
        user: { verified: true, status: "" },
        ...overrides,
    };
    return render(
        <MemoryRouter>
            <GettingStarted {...props} />
        </MemoryRouter>,
    );
}

afterEach(() => {
    cleanup();
});

describe("GettingStarted", () => {
    it("shows localized checklist on canonical empty chat", async () => {
        await i18n.changeLanguage("en");
        const t = i18n.getFixedT("en", "chat");
        renderChecklist();

        expect(
            screen.getByRole("region", { name: t("gettingStarted.title") }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: t("gettingStarted.discoverPeople") }),
        ).toHaveAttribute("href", "/discover");
        expect(
            screen.getByRole("link", { name: t("gettingStarted.exploreGroups") }),
        ).toHaveAttribute("href", "/discover/groups");
        expect(
            screen.getByText(t("gettingStarted.description")),
        ).toBeInTheDocument();
    });

    it.each([
        ["loading", { roomsLoading: true }],
        ["error", { roomsError: "failed" }],
        ["existing rooms", { rooms: [{ _id: "room-1" }] }],
        ["active room data", { activeRoomData: { _id: "room-1" } }],
        ["conversation route", { roomId: "room-1" }],
    ])("is hidden when %s", (_, overrides) => {
        renderChecklist(overrides);
        expect(screen.queryByRole("region")).not.toBeInTheDocument();
    });

    it("stays visible for unverified users without the optional status action", async () => {
        await i18n.changeLanguage("es");
        const t = i18n.getFixedT("es", "chat");
        renderChecklist({ user: { verified: false, status: "" } });
        expect(
            screen.getByRole("region", { name: t("gettingStarted.title") }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: t("gettingStarted.discoverPeople") }),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: new RegExp(t("gettingStarted.addStatus")) }),
        ).not.toBeInTheDocument();
    });

    it("offers the optional status link only to verified users with a blank status", () => {
        const { rerender } = renderChecklist({
            user: { verified: true, status: "   " },
        });
        const statusLink = screen.getByRole("link", {
            name: /Adicionar um status/,
        });
        expect(statusLink).toHaveAttribute("href", "/profile/edit#status");
        expect(screen.getByText("Opcional")).toBeInTheDocument();

        rerender(
            <MemoryRouter>
                <GettingStarted
                    roomId={undefined}
                    rooms={[]}
                    roomsLoading={false}
                    roomsError={null}
                    activeRoomData={null}
                    user={{ verified: true, status: "Hello" }}
                />
            </MemoryRouter>,
        );
        expect(
            screen.queryByRole("link", { name: /Adicionar um status/ }),
        ).not.toBeInTheDocument();

        rerender(
            <MemoryRouter>
                <GettingStarted
                    roomId={undefined}
                    rooms={[]}
                    roomsLoading={false}
                    roomsError={null}
                    activeRoomData={null}
                    user={{ verified: false, status: "" }}
                />
            </MemoryRouter>,
        );
        expect(
            screen.queryByRole("link", { name: /Adicionar um status/ }),
        ).not.toBeInTheDocument();

        rerender(
            <MemoryRouter>
                <GettingStarted
                    roomId={undefined}
                    rooms={[]}
                    roomsLoading={false}
                    roomsError={null}
                    activeRoomData={null}
                    user={null}
                />
            </MemoryRouter>,
        );
        expect(
            screen.queryByRole("link", { name: /Adicionar um status/ }),
        ).not.toBeInTheDocument();
    });

    it("renders optional status action for missing status too", () => {
        renderChecklist({ user: { verified: true } });
        expect(
            screen.getByRole("link", { name: /Adicionar um status/ }),
        ).toBeInTheDocument();
    });

    it("performs no requests or storage writes", () => {
        const fetchSpy = vi.spyOn(globalThis, "fetch");
        const storageSpy = vi.spyOn(Storage.prototype, "setItem");
        renderChecklist();

        expect(fetchSpy).not.toHaveBeenCalled();
        expect(storageSpy).not.toHaveBeenCalled();
        fetchSpy.mockRestore();
        storageSpy.mockRestore();
    });
});
