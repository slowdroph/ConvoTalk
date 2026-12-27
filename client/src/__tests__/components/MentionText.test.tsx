import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import MentionText from "../../components/Chat/MentionText";
import type { PublicUser } from "../../types";

const participants = [
    { _id: "u1", name: "Ana" },
    { _id: "u2", name: "Anabel" },
] as PublicUser[];

describe("MentionText", () => {
    it("retorna vazio sem conteúdo e texto simples sem menções", () => {
        const { container, rerender } = render(
            <MentionText content="" participants={participants} />,
        );
        expect(container).toBeEmptyDOMElement();

        rerender(
            <MentionText
                content="Texto normal"
                participants={participants}
            />,
        );
        expect(screen.getByText("Texto normal")).toBeInTheDocument();
    });

    it("renderiza menções como destaque", () => {
        const { container } = render(
            <MentionText
                content="Oi @Ana, tudo bem? @Anabel!"
                participants={participants}
            />,
        );
        expect(screen.getByText("@Ana")).toHaveAttribute("title", "@Ana");
        expect(screen.getByText("@Anabel")).toHaveAttribute("title", "@Anabel");
        expect(container).toHaveTextContent("Oi @Ana, tudo bem? @Anabel!");
        expect(container.querySelectorAll('[title^="@"]')).toHaveLength(2);
    });

    it("destaca busca em texto simples e ao redor de menções", () => {
        const { container, rerender } = render(
            <MentionText
                content="Buscar Ana aqui"
                participants={participants}
                searchQuery="ana"
            />,
        );
        const marks = container.querySelectorAll("mark");
        expect(marks).toHaveLength(1);
        expect(marks[0]).toHaveTextContent("Ana");

        rerender(
            <MentionText
                content="Ana e @Ana"
                participants={participants}
                searchQuery="Ana"
            />,
        );
        const mentionMarks = container.querySelectorAll("mark");
        expect(mentionMarks).toHaveLength(1);
        expect(mentionMarks[0]).toHaveTextContent("Ana");
        expect(screen.getByText("@Ana")).toHaveAttribute("title", "@Ana");
    });

    it("não trata menções coladas em palavras como token", () => {
        const { container, rerender } = render(
            <MentionText
                content="email@Ana @Anabelzinho"
                participants={participants}
            />,
        );
        expect(container.querySelector('[title="@Ana"]')).toBeNull();

        rerender(
            <MentionText
                content="@Ana x"
                participants={participants}
                searchQuery=""
            />,
        );
        expect(screen.getByText("@Ana")).toHaveAttribute("title", "@Ana");
    });
});
