import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LinkPreviewCard from "../../components/Chat/LinkPreviewCard";
import api from "../../services/api";

vi.mock("../../services/api", () => ({
    default: { post: vi.fn() },
}));

const postMock = vi.mocked(api.post);

beforeEach(() => {
    vi.clearAllMocks();
});

describe("LinkPreviewCard", () => {
    it("exibe preview completo e esconde imagem com erro", async () => {
        postMock.mockResolvedValueOnce({
            data: {
                url: "https://example.com/noticia",
                title: "Notícia",
                description: "Resumo",
                image: "https://example.com/img.png",
            },
        } as never);
        render(<LinkPreviewCard url="https://example.com/noticia" />);

        expect(await screen.findByText("Notícia")).toBeInTheDocument();
        expect(postMock).toHaveBeenCalledWith("/links/preview", {
            url: "https://example.com/noticia",
        });
        expect(screen.getByText("example.com")).toBeInTheDocument();
        expect(screen.getByText("Resumo")).toBeInTheDocument();
        const link = screen.getByRole("link");
        expect(link).toHaveAttribute("href", "https://example.com/noticia");
        expect(link).toHaveAttribute("target", "_blank");
        expect(link).toHaveAttribute("rel", "noopener noreferrer");

        const img = document.querySelector("img") as HTMLImageElement;
        expect(img).not.toBeNull();
        fireEvent.error(img);
        expect(img.style.display).toBe("none");
    });

    it("oculta preview em erro", async () => {
        postMock.mockRejectedValueOnce(new Error("falhou"));
        const { container } = render(
            <LinkPreviewCard url="https://falha.example.com/x" />,
        );
        await waitFor(() => expect(container).toBeEmptyDOMElement());
        expect(postMock).toHaveBeenCalledTimes(1);
    });
});
