import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MentionAutocomplete from "../../components/Chat/MentionAutocomplete";
import type { PublicUser } from "../../types";
import i18n from "../../i18n";

const originalScrollIntoView = Element.prototype.scrollIntoView;

const users: PublicUser[] = [
    { _id: "me", name: "Maria", publicId: "me" },
    { _id: "u1", name: "Marcos", publicId: "u1", avatar: "a.png" },
    { _id: "u2", name: "Mariana", publicId: "u2" },
    { _id: "u3", name: "Mateus", publicId: "u3" },
    { _id: "u4", name: "Marta", publicId: "u4" },
    { _id: "u5", name: "Mauro", publicId: "u5" },
    { _id: "u6", name: "Mario", publicId: "u6" },
    { _id: "u7", name: "Marina", publicId: "u7" },
    { _id: "u8", name: "Manoel", publicId: "u8" },
    { _id: "u9", name: "Mafalda", publicId: "u9" },
    { _id: "u10", name: "Carlos", publicId: "u10" },
] as PublicUser[];

beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
    if (originalScrollIntoView) {
        Element.prototype.scrollIntoView = originalScrollIntoView;
    } else {
        Reflect.deleteProperty(Element.prototype, "scrollIntoView");
    }
});

function renderAutocomplete(
    overrides: Partial<React.ComponentProps<typeof MentionAutocomplete>> = {},
) {
    const props = {
        isOpen: true,
        participants: users,
        currentUserId: "me",
        query: "ma",
        onSelect: vi.fn(),
        onClose: vi.fn(),
        ...overrides,
    };
    return { ...render(<MentionAutocomplete {...props} />), props };
}

describe("MentionAutocomplete", () => {
    it("não renderiza quando fechado, sem query ou sem correspondência", () => {
        const { container, rerender } = renderAutocomplete({ isOpen: false });
        expect(container).toBeEmptyDOMElement();

        rerender(
            <MentionAutocomplete
                isOpen
                participants={users}
                currentUserId="me"
                query=""
                onSelect={vi.fn()}
                onClose={vi.fn()}
            />,
        );
        expect(container).toBeEmptyDOMElement();

        rerender(
            <MentionAutocomplete
                isOpen
                participants={users}
                currentUserId="me"
                query="zzz"
                onSelect={vi.fn()}
                onClose={vi.fn()}
            />,
        );
        expect(container).toBeEmptyDOMElement();
    });

    it("filtra participantes, limita a oito e posiciona lista", () => {
        renderAutocomplete({
            position: { left: 10, top: 210 },
        });
        const options = screen.getAllByRole("option");
        expect(options).toHaveLength(8);
        expect(screen.queryByText("Maria")).not.toBeInTheDocument();
        expect(screen.queryByText("Carlos")).not.toBeInTheDocument();
        expect(screen.getByText("#u1")).toBeInTheDocument();
        expect(screen.getByText("Mariana")).toBeInTheDocument();

        const listbox = screen.getByRole("listbox", {
            name: i18n.t("chat:mention.suggestions"),
        });
        expect(listbox).toHaveStyle({ left: "14px", top: "10px" });
        expect(listbox).toHaveAttribute(
            "aria-activedescendant",
            "mention-option-u1",
        );
    });

    it("navega por teclado, seleciona e fecha", () => {
        const { props } = renderAutocomplete();
        const options = screen.getAllByRole("option");
        expect(options[0]).toHaveAttribute("aria-selected", "true");

        fireEvent.keyDown(document, { key: "ArrowDown" });
        expect(screen.getAllByRole("option")[1]).toHaveAttribute(
            "aria-selected",
            "true",
        );
        fireEvent.keyDown(document, { key: "ArrowUp" });
        expect(screen.getAllByRole("option")[0]).toHaveAttribute(
            "aria-selected",
            "true",
        );
        fireEvent.keyDown(document, { key: "ArrowUp" });
        expect(screen.getAllByRole("option")[7]).toHaveAttribute(
            "aria-selected",
            "true",
        );

        fireEvent.keyDown(document, { key: "Enter" });
        expect(props.onSelect).toHaveBeenCalledWith(
            expect.objectContaining({ _id: "u8" }),
        );
        fireEvent.keyDown(document, { key: "Tab" });
        expect(props.onSelect).toHaveBeenCalledTimes(2);

        fireEvent.keyDown(document, { key: "Escape" });
        expect(props.onClose).toHaveBeenCalledTimes(1);
    });

    it("seleciona por clique, hover e fecha ao clicar fora", () => {
        const { props } = renderAutocomplete();
        const options = screen.getAllByRole("option");
        fireEvent.mouseEnter(options[2]);
        expect(screen.getAllByRole("option")[2]).toHaveAttribute(
            "aria-selected",
            "true",
        );
        fireEvent.click(options[2]);
        expect(props.onSelect).toHaveBeenCalledWith(
            expect.objectContaining({ _id: "u3" }),
        );

        fireEvent.mouseDown(document.body);
        expect(props.onClose).toHaveBeenCalledTimes(1);

        fireEvent.mouseDown(screen.getAllByRole("option")[0]);
        expect(props.onClose).toHaveBeenCalledTimes(1);
    });

    it("ignora navegação quando a lista filtrada está vazia", () => {
        renderAutocomplete({ query: "x" });
        fireEvent.keyDown(document, { key: "ArrowDown" });
        fireEvent.keyDown(document, { key: "Enter" });
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    });
});
