import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { PublicUser } from "../../types";

interface MentionAutocompleteProps {
    isOpen: boolean;
    participants: PublicUser[];
    currentUserId: string;
    query: string;
    onSelect: (user: PublicUser) => void;
    onClose: () => void;
    position?: { left: number; top: number };
}

export default function MentionAutocomplete({
    isOpen,
    participants,
    currentUserId,
    query,
    onSelect,
    onClose,
    position,
}: MentionAutocompleteProps) {
    const { t } = useTranslation("chat");
    const [selectedIndex, setSelectedIndex] = useState(0);
    const listRef = useRef<HTMLUListElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    const filtered = useMemo(() => {
        if (!isOpen || !query) return [];

        const lowerQuery = query.toLowerCase();
        return participants
            .filter(
                (p) =>
                    p._id !== currentUserId &&
                    p.name.toLowerCase().startsWith(lowerQuery),
            )
            .slice(0, 8);
    }, [isOpen, query, participants, currentUserId]);

    const safeIndex = filtered.length > 0
        ? Math.min(selectedIndex, filtered.length - 1)
        : 0;

    useEffect(() => {
        if (!isOpen) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                onClose();
                return;
            }
            if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelectedIndex((i) =>
                    i < filtered.length - 1 ? i + 1 : 0,
                );
            } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelectedIndex((i) =>
                    i > 0 ? i - 1 : filtered.length - 1,
                );
            } else if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                if (filtered[safeIndex]) {
                    onSelect(filtered[safeIndex]);
                }
            }
        };

        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [isOpen, filtered, safeIndex, onClose, onSelect]);

    useEffect(() => {
        if (!isOpen) return;

        const handleClickOutside = (e: MouseEvent) => {
            if (
                containerRef.current &&
                !containerRef.current.contains(e.target as Node)
            ) {
                onClose();
            }
        };

        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [isOpen, onClose]);

    useEffect(() => {
        if (listRef.current && filtered[safeIndex]) {
            const option = listRef.current.children[safeIndex] as HTMLElement;
            option?.scrollIntoView({ block: "nearest" });
        }
    }, [safeIndex, filtered]);

    if (!isOpen || filtered.length === 0) return null;

    const activeDescendantId = filtered[safeIndex]
        ? `mention-option-${filtered[safeIndex]._id}`
        : undefined;

    return (
        <div
            ref={containerRef}
            className="fixed z-50 bg-surface-container  border border-outline-variant  rounded-lg shadow-lg max-h-60 overflow-y-auto w-64"
            style={{
                left: position ? position.left + 4 : 0,
                top: position ? position.top - 200 : 0,
            }}
            role="listbox"
            aria-label={t("mention.suggestions")}
            aria-activedescendant={activeDescendantId}
        >
            <ul ref={listRef} className="py-1">
                {filtered.map((user, i) => (
                    <li
                        key={user._id}
                        id={`mention-option-${user._id}`}
                        role="option"
                        aria-selected={i === safeIndex}
                        className={`px-3 py-2 flex items-center gap-2 cursor-pointer ${
                            i === safeIndex
                                ? "bg-primary-soft "
                                : "hover:bg-surface-container-low "
                        }`}
                        onClick={() => onSelect(user)}
                        onMouseEnter={() => setSelectedIndex(i)}
                    >
                        <div
                            className="w-7 h-7 rounded-full bg-primary-soft  flex items-center justify-center text-primary  text-xs font-medium shrink-0"
                            style={{
                                backgroundImage: user.avatar
                                    ? `url(${user.avatar})`
                                    : undefined,
                                backgroundSize: "cover",
                                backgroundPosition: "center",
                            }}
                        >
                            {!user.avatar && user.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-on-surface  truncate">
                                {user.name}
                            </p>
                            <p className="text-xs text-on-surface-variant  truncate font-mono">
                                #{user.publicId}
                            </p>
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    );
}