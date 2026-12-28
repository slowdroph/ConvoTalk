import { useState, useRef, useEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useSocket } from "../../hooks/useSocket";
import api from "../../services/api";
import { getErrorMessage } from "../../utils/errors";
import Avatar from "../ui/Avatar";

interface SearchResult {
    _id: string;
    name: string;
    publicId: string;
    avatar?: string;
    status?: string;
}

interface UserSearchProps {
    onConversationCreated: (roomId: string) => void;
}

export default function UserSearch({ onConversationCreated }: UserSearchProps) {
    const { t } = useTranslation("chat");
    const [query, setQuery] = useState("");
    const [results, setResults] = useState<SearchResult[]>([]);
    const [loading, setLoading] = useState(false);
    const [open, setOpen] = useState(false);
    const [error, setError] = useState("");
    const { onlineUsers } = useSocket();
    const inputRef = useRef<HTMLInputElement>(null);
    const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);

    const search = useCallback(async (term: string) => {
        if (term.trim().length < 3) {
            setResults([]);
            return;
        }

        if (term.includes("@")) {
            setResults([]);
            setError(t("sidebar.emailSearchDisabled"));
            setLoading(false);
            return;
        }

        setLoading(true);
        setError("");
        try {
            const { data } = await api.get(
                `/users/search?q=${encodeURIComponent(term)}`,
            );
            const list = Array.isArray(data) ? data : (data?.data ?? []);
            setResults(list);
            setError("");
        } catch (err: unknown) {
            setResults([]);
            setError(getErrorMessage(err, t("sidebar.searchUsersError")));
        } finally {
            setLoading(false);
        }
    }, [t]);

    useEffect(() => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => search(query), 300);
        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
        };
    }, [query, search]);

    useEffect(() => {
        if (open) inputRef.current?.focus();
    }, [open]);

    const handleStartConversation = async (userId: string) => {
        setError("");
        try {
            const { data } = await api.post("/rooms/direct", { userId });
            onConversationCreated(data._id);
            setOpen(false);
            setQuery("");
            setResults([]);
        } catch (err: unknown) {
            setError(getErrorMessage(err, t("sidebar.createConversationError")));
        }
    };

    const isOnline = (userId: string) =>
        onlineUsers.some((u) => u.userId === userId);

    if (!open) {
        return (
            <button
                onClick={() => setOpen(true)}
                className="w-full flex items-center justify-start gap-2 px-4 py-2 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high rounded-lg transition-colors text-sm"
            >
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                >
                    <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                    />
                </svg>
                {t("sidebar.searchUser")}
            </button>
        );
    }

    return (
        <div className="px-2 py-2">
            <div className="flex items-center gap-2">
                <input
                    ref={inputRef}
                    type="text"
                    name="search"
                    id="search"
                    value={query}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        setError("");
                    }}
                    placeholder={t("sidebar.userSearchPlaceholder")}
                    maxLength={50}
                    autoComplete="off"
                    className="flex-1 px-3 py-2 bg-surface-container-low border border-outline-variant rounded-lg text-on-surface text-base placeholder:text-on-surface-variant focus:outline-none focus:border-primary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                />
                <button
                    onClick={() => {
                        setOpen(false);
                        setQuery("");
                        setResults([]);
                    }}
                    className="text-on-surface-variant hover:text-on-surface transition-colors text-sm px-2"
                >
                    {t("common:actions.cancel")}
                </button>
            </div>

            {error && (
                <div className="bg-error-surface border border-error-border text-error px-3 py-1.5 rounded-lg text-xs mt-2">
                    {error}
                </div>
            )}

            {loading && (
                <p className="text-on-surface-variant text-xs mt-2 px-1">{t("sidebar.searching")}</p>
            )}

            {results.length > 0 && (
                <ul className="mt-2 max-h-48 overflow-y-auto custom-scrollbar">
                    {results.map((user) => (
                        <li key={user._id}>
                            <button
                                onClick={() =>
                                    handleStartConversation(user._id)
                                }
                                className="w-full flex items-center gap-3 px-3 py-2 hover:bg-surface-container-high rounded-lg transition-colors"
                            >
                                <div className="relative shrink-0">
                                    <Avatar
                                        src={user.avatar}
                                        name={user.name}
                                        size="sm"
                                    />
                                    {isOnline(user._id) && (
                                        <div className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-surface-container bg-presence-online" />
                                    )}
                                </div>
                                <div className="text-left min-w-0">
                                    <p className="text-sm text-on-surface truncate">
                                        {user.name}
                                    </p>
                                    <p className="text-xs text-on-surface-variant truncate font-mono">
                                        #{user.publicId}
                                    </p>
                                </div>
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            {query.length > 0 && !loading && results.length === 0 && (
                <p className="text-on-surface-variant text-xs mt-2 px-1">
                    {t("sidebar.noUsers")}
                </p>
            )}
        </div>
    );
}
