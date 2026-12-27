import { createRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import MessageActions from "../../components/Chat/MessageActions";
import TouchActions from "../../components/Chat/TouchActions";

function allProps() {
    return {
        isOwn: true,
        isPinned: true,
        onTogglePicker: vi.fn(),
        onReact: vi.fn(),
        onReply: vi.fn(),
        onOpenThread: vi.fn(),
        onTogglePin: vi.fn(),
        onEdit: vi.fn(),
        onDelete: vi.fn(),
    };
}

describe("MessageActions", () => {
    it("mostra seletor de emojis e dispara reação ao escolher", () => {
        const props = allProps();
        const pickerRef = createRef<HTMLDivElement>();
        const { container } = render(
            <MessageActions
                {...props}
                showPicker
                pickerRef={pickerRef}
            />,
        );

        const buttons = container.querySelectorAll("button");
        expect(buttons).toHaveLength(12);
        expect(pickerRef.current).not.toBeNull();

        fireEvent.click(buttons[0]);
        expect(props.onTogglePicker).toHaveBeenCalledTimes(1);

        fireEvent.click(buttons[1]);
        expect(props.onReact).toHaveBeenCalledTimes(1);
        expect(typeof props.onReact.mock.calls[0][0]).toBe("string");
        expect(props.onTogglePicker).toHaveBeenCalledTimes(2);

        fireEvent.click(buttons[7]);
        fireEvent.click(buttons[8]);
        fireEvent.click(buttons[9]);
        fireEvent.click(buttons[10]);
        fireEvent.click(buttons[11]);
        expect(props.onReply).toHaveBeenCalledTimes(1);
        expect(props.onOpenThread).toHaveBeenCalledTimes(1);
        expect(props.onTogglePin).toHaveBeenCalledTimes(1);
        expect(props.onEdit).toHaveBeenCalledTimes(1);
        expect(props.onDelete).toHaveBeenCalledTimes(1);
    });

    it("oculta ações opcionais e edição/exclusão de mensagens alheias", () => {
        const onTogglePicker = vi.fn();
        const { container } = render(
            <MessageActions
                isOwn={false}
                isPinned={false}
                showPicker={false}
                onTogglePicker={onTogglePicker}
                onReact={vi.fn()}
                onEdit={vi.fn()}
                onDelete={vi.fn()}
                pickerRef={createRef()}
            />,
        );

        const buttons = container.querySelectorAll("button");
        expect(buttons).toHaveLength(1);
        fireEvent.click(buttons[0]);
        expect(onTogglePicker).toHaveBeenCalledTimes(1);
    });
});

describe("TouchActions", () => {
    it("não renderiza sem posição", () => {
        const { container } = render(
            <TouchActions
                isOwn
                isPinned={false}
                onTogglePicker={vi.fn()}
                onEdit={vi.fn()}
                onDelete={vi.fn()}
                actionsRef={createRef()}
                position={null}
            />,
        );
        expect(container).toBeEmptyDOMElement();
    });

    it("posiciona ações e dispara todos os comandos", () => {
        const props = allProps();
        const actionsRef = createRef<HTMLDivElement>();
        render(
            <TouchActions
                {...props}
                actionsRef={actionsRef}
                position={{ top: 120, left: 40 }}
            />,
        );

        expect(actionsRef.current?.style.top).toBe("120px");
        expect(actionsRef.current?.style.left).toBe("40px");
        const buttons = screen.getAllByRole("button");
        expect(buttons).toHaveLength(6);
        buttons.forEach((button) => fireEvent.click(button));
        expect(props.onTogglePicker).toHaveBeenCalledTimes(1);
        expect(props.onReply).toHaveBeenCalledTimes(1);
        expect(props.onOpenThread).toHaveBeenCalledTimes(1);
        expect(props.onTogglePin).toHaveBeenCalledTimes(1);
        expect(props.onEdit).toHaveBeenCalledTimes(1);
        expect(props.onDelete).toHaveBeenCalledTimes(1);
    });

    it("oculta ações opcionais quando ausentes", () => {
        render(
            <TouchActions
                isOwn={false}
                isPinned={false}
                onTogglePicker={vi.fn()}
                onEdit={vi.fn()}
                onDelete={vi.fn()}
                actionsRef={createRef()}
                position={{ top: 0, left: 0 }}
            />,
        );
        expect(screen.getAllByRole("button")).toHaveLength(1);
    });
});
