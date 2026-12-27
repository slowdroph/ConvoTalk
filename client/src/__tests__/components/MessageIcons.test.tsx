import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
    EditIcon,
    PinIcon,
    ReplyIcon,
    SmileIcon,
    ThreadIcon,
    TrashIcon,
} from "../../components/Chat/MessageIcons";

describe("MessageIcons", () => {
    it("renderiza todos os ícones com propriedades extras", () => {
        const { container } = render(
            <div>
                <SmileIcon data-testid="smile" />
                <ReplyIcon data-testid="reply" />
                <ThreadIcon data-testid="thread" />
                <PinIcon filled />
                <EditIcon data-testid="edit" />
                <TrashIcon data-testid="trash" />
            </div>,
        );
        expect(container.querySelectorAll("svg")).toHaveLength(6);
        expect(container.querySelector('[data-testid="smile"]')).toBeTruthy();
        expect(container.querySelector('[data-testid="reply"]')).toBeTruthy();
        expect(container.querySelector('[data-testid="thread"]')).toBeTruthy();
        expect(container.querySelector('[data-testid="edit"]')).toBeTruthy();
        expect(container.querySelector('[data-testid="trash"]')).toBeTruthy();
        expect(container.querySelector('svg[fill="currentColor"]')).toBeTruthy();
    });
});
