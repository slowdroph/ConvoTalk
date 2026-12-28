import {
    Fragment,
    useCallback,
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from "react";
import { AuthContext, type LogoutOptions } from "../contexts/AuthContext";
import api, {
    SessionIdentityMismatchError,
    setAccessToken,
    getAccessToken,
    getExpectedUserId,
    setExpectedUserId,
    setUnauthorizedHandler,
    setIdentityMismatchHandler,
    refreshAccessToken,
    clearSessionFlag,
} from "../services/api";
import { setOfflineUserId } from "../lib/offlineStorage";
import { clearAllCache } from "../lib/dataCache";
import {
    publishSessionChange,
    subscribeSessionChanges,
    type SessionChange,
} from "../services/sessionSync";
import { unsubscribeFromPush } from "../services/push";
import type { RegisterInput, User } from "../contexts/AuthContext";
import type { MessageQuotaPayload } from "@shared/types";
import i18n from "../i18n";
import { normalizeLanguage } from "@shared/i18n";

const SESSION_FLAG_KEY = "chat_has_session";

function getInitialUser(): User | null {
    if (!hasSessionFlag()) return null;
    try {
        const stored = localStorage.getItem("user");
        return stored ? JSON.parse(stored) : null;
    } catch {
        return null;
    }
}

function hasSessionFlag(): boolean {
    return localStorage.getItem(SESSION_FLAG_KEY) === "1";
}

function statusOf(error: unknown): number | undefined {
    return (error as { response?: { status?: number } } | undefined)?.response
        ?.status;
}

function noticeForChange(change: SessionChange | null): string | null {
    if (!change) return null;
    if (
        change.reason === "logout" ||
        change.reason === "force_logout"
    ) {
        return i18n.t("common:session.loggedOut");
    }
    return i18n.t("common:session.changed");
}

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(() => {
        const stored = getInitialUser();
        setExpectedUserId(stored?._id ?? null);
        setOfflineUserId(stored?._id ?? null);
        return stored;
    });
    const [token, setToken] = useState<string | null>(getAccessToken);
    const [loading, setLoading] = useState(true);
    const [appKey, setAppKey] = useState(0);
    const [syncing, setSyncing] = useState(false);
    const [syncError, setSyncError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const syncInFlightRef = useRef(false);
    const pendingSyncRef = useRef<SessionChange | null>(null);
    const lastSyncChangeRef = useRef<SessionChange | null>(null);

    const clearIdentity = useCallback((clearSharedStorage: boolean) => {
        setExpectedUserId(null);
        setOfflineUserId(null);
        setAccessToken(null);
        setToken(null);
        setUser(null);
        clearAllCache();
        if (clearSharedStorage) {
            clearSessionFlag();
            localStorage.removeItem("user");
        }
    }, []);

    const applyIdentity = useCallback((nextUser: User, nextToken: string) => {
        setExpectedUserId(nextUser._id);
        setOfflineUserId(nextUser._id);
        localStorage.setItem("user", JSON.stringify(nextUser));
        localStorage.setItem(SESSION_FLAG_KEY, "1");
        setAccessToken(nextToken);
        setToken(nextToken);
        setUser(nextUser);
    }, []);

    const hydrateFromCookie = useCallback(async (): Promise<User | null> => {
        const currentToken = await refreshAccessToken();
        if (!currentToken) throw new Error("Refresh failed");
        const me = await api.get("/user/me");
        applyIdentity(me.data as User, currentToken);
        return me.data as User;
    }, [applyIdentity]);

    const syncExternalSession = useCallback(
        async (change: SessionChange | null) => {
            if (syncInFlightRef.current) {
                pendingSyncRef.current = change;
                return;
            }
            syncInFlightRef.current = true;
            let currentChange = change;
            try {
                while (true) {
                    lastSyncChangeRef.current = currentChange;
                    setSyncing(true);
                    setSyncError(null);
                    const nextNotice = noticeForChange(currentChange);
                    if (nextNotice) setNotice(nextNotice);
                    clearIdentity(false);

                    let failed = false;
                    try {
                        if (hasSessionFlag()) {
                            await hydrateFromCookie();
                        } else {
                            clearSessionFlag();
                            localStorage.removeItem("user");
                        }
                        setAppKey((key) => key + 1);
                    } catch (error) {
                        if (error instanceof SessionIdentityMismatchError) {
                            setSyncError(i18n.t("common:session.syncError"));
                            failed = true;
                        } else if (
                            statusOf(error) !== undefined ||
                            !hasSessionFlag()
                        ) {
                            clearSessionFlag();
                            localStorage.removeItem("user");
                            setAppKey((key) => key + 1);
                        } else {
                            setSyncError(i18n.t("common:session.syncError"));
                            failed = true;
                        }
                    }

                    const pending = pendingSyncRef.current;
                    pendingSyncRef.current = null;
                    if (failed || !pending) break;
                    currentChange = pending;
                }
            } finally {
                syncInFlightRef.current = false;
                setSyncing(false);
            }
        },
        [clearIdentity, hydrateFromCookie],
    );

    useEffect(() => {
        let cancelled = false;

        const init = async () => {
            try {
                if (!hasSessionFlag()) {
                    if (!cancelled) clearIdentity(true);
                    return;
                }
                await hydrateFromCookie();
            } catch (error) {
                if (cancelled) return;
                if (error instanceof SessionIdentityMismatchError) {
                    return;
                }
                const status = statusOf(error);
                if (status !== undefined || !hasSessionFlag()) {
                    clearIdentity(true);
                } else {
                    const stored = getInitialUser();
                    setExpectedUserId(stored?._id ?? null);
                    setOfflineUserId(stored?._id ?? null);
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        void init();
        return () => {
            cancelled = true;
        };
    }, [clearIdentity, hydrateFromCookie]);

    useEffect(() => {
        setUnauthorizedHandler(() => {
            clearIdentity(true);
            setAppKey((key) => key + 1);
            publishSessionChange("logout", null);
        });
        setIdentityMismatchHandler(({ actualUserId }) => {
            void syncExternalSession({
                id: `mismatch-${Date.now()}`,
                reason: "login",
                userId: actualUserId,
                at: Date.now(),
            });
        });
        return () => {
            setUnauthorizedHandler(() => {});
            setIdentityMismatchHandler(null);
        };
    }, [clearIdentity, syncExternalSession]);

    useEffect(() => {
        return subscribeSessionChanges((change) => {
            if (
                change.reason !== "logout" &&
                change.reason !== "force_logout" &&
                change.userId &&
                getExpectedUserId() === change.userId
            ) {
                return;
            }
            void syncExternalSession(change);
        });
    }, [syncExternalSession]);

    useEffect(() => {
        if (!notice) return;
        const timer = window.setTimeout(() => setNotice(null), 10000);
        return () => window.clearTimeout(timer);
    }, [notice]);

    const login = useCallback(
        async (email: string, password: string) => {
            const { data } = await api.post("/auth/login", { email, password });
            clearAllCache();
            applyIdentity(data.user as User, data.token);
            setAppKey((key) => key + 1);
            publishSessionChange("login", data.user?._id ?? null);
        },
        [applyIdentity],
    );

    const register = useCallback(
        async (input: RegisterInput) => {
            const { data } = await api.post("/auth/register", {
                ...input,
                language: normalizeLanguage(i18n.language),
                acceptedTerms: true,
            });
            if (data.token) {
                clearAllCache();
                applyIdentity(data.user as User, data.token);
                setAppKey((key) => key + 1);
                publishSessionChange("register", data.user?._id ?? null);
            }
            return data;
        },
        [applyIdentity],
    );

    const logout = useCallback(
        async (options?: LogoutOptions) => {
            const remote = options?.remote !== false;
            const notify = options?.notify !== false;
            clearIdentity(true);
            setAppKey((key) => key + 1);
            if (notify) {
                publishSessionChange(options?.reason ?? "logout", null);
            }
            if (remote) {
                try {
                    await unsubscribeFromPush();
                } catch {
                    // Ignora falhas ao remover inscrição push
                }
                try {
                    await api.post("/auth/logout");
                } catch {
                    // Ignora falhas na chamada de logout
                }
            }
        },
        [clearIdentity],
    );

    const updateUser = useCallback((updatedUser: User) => {
        localStorage.setItem("user", JSON.stringify(updatedUser));
        setUser(updatedUser);
    }, []);

    const refreshUser = useCallback(async () => {
        try {
            const { data } = await api.get("/user/me");
            const expected = getExpectedUserId();
            if (expected && data?._id && data._id !== expected) {
                await syncExternalSession({
                    id: `mismatch-${Date.now()}`,
                    reason: "login",
                    userId: data._id,
                    at: Date.now(),
                });
                return;
            }
            localStorage.setItem("user", JSON.stringify(data));
            setUser(data);
        } catch {
            // Mantém o estado atual; o fallback de foco tenta novamente.
        }
    }, [syncExternalSession]);

    const setMessageQuota = useCallback(
        (quota: MessageQuotaPayload | null) => {
            setUser((current) => {
                if (!current) return current;
                const next = { ...current, messageQuota: quota };
                localStorage.setItem("user", JSON.stringify(next));
                return next;
            });
        },
        [],
    );

    const contextValue = {
        user,
        token,
        login,
        register,
        updateUser,
        refreshUser,
        setMessageQuota,
        logout,
        loading: loading || syncing,
    };

    if (syncing || syncError) {
        return (
            <AuthContext.Provider value={contextValue}>
                <div
                    role={syncError ? "alert" : "status"}
                    aria-live="polite"
                    className="fixed inset-0 z-200 flex flex-col items-center justify-center gap-4 bg-background px-6 text-center"
                >
                    {syncError ? (
                        <>
                            <p className="text-sm text-error">
                                {syncError}
                            </p>
                            <button
                                type="button"
                                onClick={() => {
                                    void syncExternalSession(
                                        lastSyncChangeRef.current,
                                    );
                                }}
                                className="rounded-lg border border-outline-variant bg-surface-container-high px-4 py-2 text-sm text-on-surface hover:border-primary-border"
                            >
                                {i18n.t("common:actions.retry")}
                            </button>
                        </>
                    ) : (
                        <>
                            <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary-border border-t-transparent" />
                            <p className="text-sm text-on-surface-variant ">
                                {i18n.t("common:session.syncing")}
                            </p>
                        </>
                    )}
                </div>
            </AuthContext.Provider>
        );
    }

    return (
        <AuthContext.Provider value={contextValue}>
            <Fragment key={appKey}>{children}</Fragment>
            {notice && (
                <div
                    role="status"
                    aria-live="polite"
                    className="fixed left-1/2 top-4 z-210 flex w-[min(92vw,28rem)] -translate-x-1/2 items-start gap-3 rounded-xl border border-primary-border bg-surface-container-high px-4 py-3 text-sm text-on-surface shadow-lg"
                >
                    <span className="flex-1">{notice}</span>
                    <button
                        type="button"
                        onClick={() => setNotice(null)}
                        aria-label={i18n.t("common:notifications.close")}
                        className="shrink-0 opacity-70 transition-opacity hover:opacity-100"
                    >
                        ×
                    </button>
                </div>
            )}
        </AuthContext.Provider>
    );
}
