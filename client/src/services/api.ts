import axios from "axios";
import { BASE_URL } from "../lib/apiUrl";
import type { Session } from "../types";

let accessToken: string | null = null;
let expectedUserId: string | null = null;

export class SessionIdentityMismatchError extends Error {
    constructor() {
        super("Session identity changed in another tab");
        this.name = "SessionIdentityMismatchError";
    }
}

export function setAccessToken(token: string | null): void {
    accessToken = token;
}

export function getAccessToken(): string | null {
    return accessToken;
}

export function setExpectedUserId(userId: string | null): void {
    expectedUserId = userId;
}

export function getExpectedUserId(): string | null {
    return expectedUserId;
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: () => void): void {
    unauthorizedHandler = handler;
}

let identityMismatchHandler:
    | ((info: { expectedUserId: string; actualUserId: string }) => void)
    | null = null;

export function setIdentityMismatchHandler(
    handler:
        | ((info: { expectedUserId: string; actualUserId: string }) => void)
        | null,
): void {
    identityMismatchHandler = handler;
}

const api = axios.create({
    baseURL: BASE_URL,
    withCredentials: true,
});

const SESSION_FLAG_KEY = "chat_has_session";

let refreshing: Promise<string | null> | null = null;

export async function refreshAccessToken(): Promise<string | null> {
    if (!refreshing) {
        const expectedAtStart = expectedUserId;
        let mismatch: { expectedUserId: string; actualUserId: string } | null =
            null;
        refreshing = axios
            .post(`${BASE_URL}/auth/refresh`, {}, { withCredentials: true })
            .then((res) => {
                const returnedUserId = res.data?.user?._id as
                    | string
                    | undefined;
                if (
                    expectedAtStart &&
                    returnedUserId &&
                    returnedUserId !== expectedAtStart
                ) {
                    accessToken = null;
                    mismatch = {
                        expectedUserId: expectedAtStart,
                        actualUserId: returnedUserId,
                    };
                    throw new SessionIdentityMismatchError();
                }
                accessToken = res.data.token;
                localStorage.setItem(SESSION_FLAG_KEY, "1");
                return accessToken;
            })
            .catch((error) => {
                if (error instanceof SessionIdentityMismatchError) {
                    throw error;
                }
                accessToken = null;
                const status = error?.response?.status;
                if (status === undefined) {
                    throw error;
                }
                localStorage.removeItem(SESSION_FLAG_KEY);
                return null;
            })
            .finally(() => {
                refreshing = null;
                if (mismatch) {
                    const info = mismatch;
                    mismatch = null;
                    identityMismatchHandler?.(info);
                }
            });
    }
    return refreshing;
}

export function clearSessionFlag(): void {
    localStorage.removeItem(SESSION_FLAG_KEY);
}

export async function getSessions(): Promise<Session[]> {
    const response = await api.get("/sessions");
    return response.data.sessions;
}

export async function deleteSession(sessionId: string): Promise<void> {
    await api.delete(`/sessions/${sessionId}`);
}

export async function deleteAllSessions(): Promise<void> {
    await api.delete("/sessions");
}

api.interceptors.request.use((config) => {
    if (accessToken) {
        config.headers.Authorization = `Bearer ${accessToken}`;
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    async (error) => {
        const original = error.config;
        if (!error.response || !original) {
            return Promise.reject(error);
        }

        const url = original.url ?? "";
        const isAuthEndpoint = /^\/auth\//.test(url);

        if (
            error.response.status === 401 &&
            !original._retry &&
            !isAuthEndpoint
        ) {
            original._retry = true;
            const newToken = await refreshAccessToken();
            if (newToken) {
                original.headers.Authorization = `Bearer ${newToken}`;
                return api(original);
            }
            unauthorizedHandler?.();
            return Promise.reject(error);
        }

        if (error.response.status === 401 && url.includes("/auth/refresh")) {
            unauthorizedHandler?.();
        }

        return Promise.reject(error);
    },
);

export default api;
