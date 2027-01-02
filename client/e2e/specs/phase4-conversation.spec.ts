import {
    test,
    expect,
    type Browser,
    type BrowserContext,
    type Locator,
    type Page,
    type Route,
} from "@playwright/test";
import {
    E2E_PASSWORD,
    apiCreateDirectRoom,
    apiCreateGroupRoom,
    apiDeleteRoom,
    apiLogin,
    apiMarkRoomRead,
    apiMarkRoomUnread,
    apiRequest,
    apiRooms,
    apiSetRoomPreferences,
    expectMinTarget,
    expectNoHorizontalOverflow,
    installNotificationSpies,
    login,
    menuTrigger,
    openRowMenu,
    readNotificationControl,
    readSpies,
    resolveDeferredServiceWorkerReady,
    restoreNotificationSpies,
    rowFor,
    sendMessageViaApi,
    setDocumentHidden,
    type E2EAuthSession,
} from "../helpers";
import { actionContrast, focusOutlineContrast } from "../contrast";

const ACCOUNTS = {
    wren: { email: "wren@e2e.com", name: "Wren E2E" },
    xena: { email: "xena@e2e.com", name: "Xena E2E" },
    yuri: { email: "yuri@e2e.com", name: "Yuri E2E" },
    zara: { email: "zara@e2e.com", name: "Zara E2E" },
} as const;

async function createAccountSessions(accounts: Array<keyof typeof ACCOUNTS>) {
    const entries = await Promise.all(
        accounts.map(async (key) => {
            const session = await apiLogin(ACCOUNTS[key].email, E2E_PASSWORD);
            return [key, session] as const;
        }),
    );
    return Object.fromEntries(entries) as Record<
        (typeof accounts)[number],
        E2EAuthSession
    >;
}

async function deleteDirectRoomForBoth(
    roomId: string,
    sessions: E2EAuthSession[],
) {
    for (const session of sessions) {
        try {
            await apiDeleteRoom(session.token, roomId);
        } catch {
            // Cleanup is best-effort after the test outcome is known.
        }
    }
}

async function deleteRoomBestEffort(token: string, roomId: string) {
    try {
        await apiDeleteRoom(token, roomId);
    } catch {
        // Cleanup is best-effort after the test outcome is known.
    }
}

function chatHeaderMenuTrigger(page: Page) {
    return page.locator(
        'button[aria-haspopup="menu"]:has(path[d^="M12 5v.01"])',
    );
}

async function openChatHeaderMenu(page: Page) {
    await chatHeaderMenuTrigger(page).click();
    return page.getByRole("menu");
}

function captureServerFrames(page: Page, frames: string[]) {
    return page.routeWebSocket(/socket\.io/, (ws) => {
        const server = ws.connectToServer();
        ws.onMessage((message) => {
            server.send(message);
        });
        server.onMessage((message) => {
            frames.push(
                typeof message === "string"
                    ? message
                    : Buffer.from(message).toString("utf8"),
            );
            ws.send(message);
        });
    });
}

async function openNewContextPage(browser: Browser) {
    const context = await browser.newContext();
    const page = await context.newPage();
    return { context, page };
}

async function expectUnreadBadgeOnRail(page: Page, count: number) {
    const chatLink = page
        .getByRole("navigation", { name: "Main navigation" })
        .getByRole("link", { name: /^Chat/ });
    await expect(chatLink).toHaveAccessibleName(
        new RegExp(`${count} unread conversation`),
    );
}

function deferred() {
    let resolve!: () => void;
    const promise = new Promise<void>((done) => {
        resolve = done;
    });
    return { promise, resolve };
}

async function flushPageTasks(page: Page) {
    await page.evaluate(
        () =>
            new Promise<void>((resolve) => {
                const channel = new MessageChannel();
                channel.port1.onmessage = () => {
                    channel.port1.close();
                    resolve();
                };
                channel.port2.postMessage(null);
            }),
    );
}

async function expectDeferredNotificationPending(page: Page) {
    expect(await readNotificationControl(page)).toEqual({
        readyRequests: 1,
        readyPending: true,
        readyResolved: false,
        getSubscriptionCalls: 0,
    });
    expect((await readSpies(page)).notifications).toHaveLength(0);
}

async function resolveDeferredReadyAndExpectSuppressed(page: Page) {
    await resolveDeferredServiceWorkerReady(page);
    await expect
        .poll(async () => (await readNotificationControl(page)).getSubscriptionCalls, {
            timeout: 10_000,
        })
        .toBe(1);
    await flushPageTasks(page);
    expect(await readNotificationControl(page)).toEqual({
        readyRequests: 1,
        readyPending: false,
        readyResolved: true,
        getSubscriptionCalls: 1,
    });
    expect((await readSpies(page)).notifications).toHaveLength(0);
}

function captureSocketFrames(
    page: Page,
    sink: { client: string[]; server: string[] },
) {
    return page.routeWebSocket(/socket\.io/, (ws) => {
        const server = ws.connectToServer();
        ws.onMessage((message) => {
            sink.client.push(
                typeof message === "string"
                    ? message
                    : Buffer.from(message).toString("utf8"),
            );
            server.send(message);
        });
        server.onMessage((message) => {
            sink.server.push(
                typeof message === "string"
                    ? message
                    : Buffer.from(message).toString("utf8"),
            );
            ws.send(message);
        });
    });
}

interface ApiMessage {
    _id: string;
    content: string;
    edited?: boolean;
    readBy?: string[];
}

async function apiRoomMessages(token: string, roomId: string) {
    return apiRequest<{ messages: ApiMessage[]; hasMore: boolean }>(
        token,
        "GET",
        `/messages/${roomId}`,
    );
}

function messageBubble(page: Page, text: string) {
    return page
        .getByLabel("Conversation messages")
        .locator("div.group")
        .filter({
            has: page.getByText(text, { exact: true }),
        })
        .first();
}

type LocaleKey = "en" | "fr";

const CONV7_COPY: Record<
    LocaleKey,
    {
        sidebarAria: string;
        openList: string;
        closeList: string;
        archivedEntry: (count: number) => string;
        back: string;
        menuFor: (name: string) => string;
        mute: string;
        markUnread: string;
        unarchive: string;
        leaveGroup: string;
        leave: string;
        leaveTitle: string;
        leaveSuccess: string;
        deleteChat: string;
        delete: string;
        deleteTitle: string;
        deleteSuccess: string;
        cancel: string;
        close: string;
        heading: string;
    }
> = {
    en: {
        sidebarAria: "Conversation list",
        openList: "Open conversation list",
        closeList: "Close conversation list",
        archivedEntry: (count) => `Archived conversations: ${count}`,
        back: "Back to chats",
        menuFor: (name) => `Conversation actions for ${name}`,
        mute: "Mute",
        markUnread: "Mark as unread",
        unarchive: "Unarchive",
        leaveGroup: "Leave group",
        leave: "Leave",
        leaveTitle: "Leave group",
        leaveSuccess: "You left the group.",
        deleteChat: "Delete chat",
        delete: "Delete",
        deleteTitle: "Delete conversation",
        deleteSuccess: "Conversation deleted.",
        cancel: "Cancel",
        close: "Close",
        heading: "Conversations",
    },
    fr: {
        sidebarAria: "Liste des conversations",
        openList: "Ouvrir la liste des conversations",
        closeList: "Fermer la liste des conversations",
        archivedEntry: (count) => `Conversations archivées : ${count}`,
        back: "Retour aux discussions",
        menuFor: (name) => `Actions de la conversation avec ${name}`,
        mute: "Mettre en sourdine",
        markUnread: "Marquer comme non lu",
        unarchive: "Désarchiver",
        leaveGroup: "Quitter le groupe",
        leave: "Quitter",
        leaveTitle: "Quitter le groupe",
        leaveSuccess: "Vous avez quitté le groupe.",
        deleteChat: "Supprimer la discussion",
        delete: "Supprimer",
        deleteTitle: "Supprimer la conversation",
        deleteSuccess: "Conversation supprimée.",
        cancel: "Annuler",
        close: "Fermer",
        heading: "Conversations",
    },
};

function archiveSidebar(page: Page, locale: LocaleKey) {
    return page.locator(
        `aside[aria-label="${CONV7_COPY[locale].sidebarAria}"]`,
    );
}

function archiveRow(page: Page, locale: LocaleKey, name: string) {
    return archiveSidebar(page, locale)
        .getByRole("listitem")
        .filter({
            has: page.getByRole("button", { name }),
        })
        .first();
}

function archiveMenuTrigger(page: Page, locale: LocaleKey, name: string) {
    return page.getByRole("button", {
        name: CONV7_COPY[locale].menuFor(name),
        exact: true,
    });
}

async function expectReducedDurations(
    locator: Locator,
    properties: string[],
    label: string,
) {
    const values = await locator.evaluate(
        (element, names) =>
            names.map((name) => ({
                name,
                value: getComputedStyle(element).getPropertyValue(name),
            })),
        properties,
    );
    for (const entry of values) {
        const parts = entry.value
            .split(",")
            .map((part) => part.trim())
            .filter(Boolean);
        expect(parts.length, `${label} ${entry.name}`).toBeGreaterThan(0);
        for (const part of parts) {
            const seconds = part.endsWith("ms")
                ? parseFloat(part) / 1000
                : parseFloat(part);
            expect(
                Number.isFinite(seconds),
                `${label} ${entry.name}: ${entry.value}`,
            ).toBe(true);
            expect(
                seconds,
                `${label} ${entry.name}: ${entry.value}`,
            ).toBeLessThanOrEqual(0.0001);
        }
    }
}

interface Conv7FlowConfig {
    viewport: { width: number; height: number };
    touch: boolean;
    locale: LocaleKey;
    theme: "dark" | "light";
}

async function runConv7Flow(
    browser: Browser,
    sessions: {
        wren: E2EAuthSession;
        xena: E2EAuthSession;
        yuri: E2EAuthSession;
    },
    config: Conv7FlowConfig,
    flowIndex: number,
) {
    const { wren, xena, yuri } = sessions;
    const L = CONV7_COPY[config.locale];
    const groupName = `Atelier international conception produit ${flowIndex}`;
    const group = await apiCreateGroupRoom(xena.token, groupName, [
        wren.user._id,
    ]);
    const dm = await apiCreateDirectRoom(wren.token, xena.user._id);
    const anchor = await apiCreateDirectRoom(wren.token, yuri.user._id);
    let context: BrowserContext | null = null;

    try {
        await apiSetRoomPreferences(wren.token, group._id, {
            archived: true,
        });
        await apiSetRoomPreferences(wren.token, dm._id, {
            archived: true,
        });

        context = await browser.newContext({
            viewport: config.viewport,
            hasTouch: config.touch,
        });
        const page = await context.newPage();
        const isDesktop = config.viewport.width >= 1024;
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.addInitScript((theme) => {
            window.localStorage.setItem("convo-talk-theme", theme);
        }, config.theme);

        await login(page, wren.user.email, E2E_PASSWORD);
        await page.evaluate((locale) => {
            window.localStorage.setItem("convo-talk-language", locale);
        }, config.locale);
        await page.reload();
        await expect(page.locator("html")).toHaveAttribute(
            "data-theme",
            config.theme,
        );
        expect(
            await page.evaluate(
                () =>
                    window.matchMedia("(prefers-reduced-motion: reduce)")
                        .matches,
            ),
        ).toBe(true);

        const sidebar = archiveSidebar(page, config.locale);
        await expect(sidebar).toBeAttached({ timeout: 10_000 });
        await expect(page.locator("[data-bottom-nav] a")).toHaveCount(5, {
            timeout: 10_000,
        });

        const initialPath = new URL(page.url()).pathname;
        expect(initialPath).toMatch(/^\/chat/);

        const bottomHrefs = await page
            .locator("[data-bottom-nav] a")
            .evaluateAll((links) =>
                links.map((link) => link.getAttribute("href")),
            );
        expect(bottomHrefs).toEqual([
            "/chat",
            "/feed",
            "/discover",
            "/friends",
            "/profile",
        ]);
        const navHrefs = await page
            .locator("nav a[href]")
            .evaluateAll((links) =>
                links.map((link) => link.getAttribute("href")),
            );
        expect(navHrefs.some((href) => /archiv/i.test(href ?? ""))).toBe(
            false,
        );
        for (const destination of [
            "/chat",
            "/feed",
            "/discover",
            "/friends",
            "/profile",
        ]) {
            expect(navHrefs).toContain(destination);
        }
        await expect(
            page.locator("nav").getByRole("button", { name: /archiv/i }),
        ).toHaveCount(0);

        if (!isDesktop) {
            const openDrawer = page.getByRole("button", {
                name: L.openList,
                exact: true,
            });
            await expect(openDrawer).toBeVisible({ timeout: 10_000 });
            await expectMinTarget(openDrawer);
            if (config.touch) await openDrawer.tap();
            else await openDrawer.click();
            await expect(
                page.getByRole("dialog", { name: L.sidebarAria }),
            ).toBeVisible();
        }
        await expect(sidebar).toBeVisible();

        const entry = sidebar.getByRole("button", {
            name: L.archivedEntry(2),
            exact: true,
        });
        await expect(entry).toBeVisible({ timeout: 10_000 });
        await expectMinTarget(entry);
        await expectNoHorizontalOverflow(page);
        await expectReducedDurations(
            entry,
            ["transition-duration"],
            `${config.locale} ${config.theme} archived entry`,
        );
        const entryFocus = await focusOutlineContrast(page, entry);
        expect(
            entryFocus.focusVisible,
            `${config.locale} ${config.theme} archived entry focus-visible`,
        ).toBe(true);
        expect(entryFocus.style).not.toBe("none");
        expect(entryFocus.width).toBeGreaterThanOrEqual(2);
        expect(entryFocus.ratio).toBeGreaterThanOrEqual(3);
        expect(
            await actionContrast(entry),
            `${config.locale} ${config.theme} archived entry contrast`,
        ).toBeGreaterThanOrEqual(4.5);

        if (config.touch) await entry.tap();
        else await entry.click();
        await expect(entry).toHaveCount(0);
        const back = sidebar.getByRole("button", {
            name: L.back,
            exact: true,
        });
        await expect(back).toBeVisible();
        await expect(back).toBeFocused();
        await expectMinTarget(back);
        expect(new URL(page.url()).pathname).toBe(initialPath);
        await expectNoHorizontalOverflow(page);

        const groupRow = archiveRow(page, config.locale, groupName);
        const dmRow = archiveRow(page, config.locale, xena.user.name);
        await expect(groupRow).toBeVisible();
        await expect(dmRow).toBeVisible();
        if (config.touch) await back.tap();
        else await back.click();
        await expect(entry).toBeVisible();
        await expect(entry).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(back).toBeVisible();

        const groupTrigger = archiveMenuTrigger(
            page,
            config.locale,
            groupName,
        );
        const dmTrigger = archiveMenuTrigger(
            page,
            config.locale,
            xena.user.name,
        );
        await expect(groupTrigger).toBeVisible();
        await expect(dmTrigger).toBeVisible();
        await expectMinTarget(groupTrigger);
        await expectMinTarget(dmTrigger);
        expect(
            await actionContrast(groupTrigger),
            `${config.locale} ${config.theme} row menu trigger contrast`,
        ).toBeGreaterThanOrEqual(4.5);
        await expectReducedDurations(
            groupTrigger,
            ["transition-duration"],
            `${config.locale} ${config.theme} row menu trigger`,
        );

        await groupTrigger.focus();
        await page.keyboard.press("ArrowDown");
        const menu = page.getByRole("menu");
        await expect(menu).toBeVisible();
        await expect(groupTrigger).toHaveAttribute("aria-expanded", "true");
        await expectNoHorizontalOverflow(page);
        const menuItems = menu.getByRole("menuitem");
        await expect(menuItems).toHaveCount(4);
        await expect(menuItems.nth(0)).toHaveText(L.mute);
        await expect(menuItems.nth(1)).toHaveText(L.markUnread);
        await expect(menuItems.nth(2)).toHaveText(L.unarchive);
        await expect(menuItems.nth(3)).toHaveText(L.leaveGroup);
        await expect(menuItems.nth(0)).toBeFocused();
        for (let index = 0; index < 4; index += 1) {
            expect(
                await actionContrast(menuItems.nth(index)),
                `${config.locale} ${config.theme} menu item ${index}`,
            ).toBeGreaterThanOrEqual(4.5);
            const box = await menuItems.nth(index).boundingBox();
            expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
        }
        await menuItems.nth(0).hover();
        expect(
            await actionContrast(menuItems.nth(0)),
            `${config.locale} ${config.theme} menu item hover`,
        ).toBeGreaterThanOrEqual(4.5);
        await menuItems.nth(3).hover();
        expect(
            await actionContrast(menuItems.nth(3)),
            `${config.locale} ${config.theme} destructive menu item hover`,
        ).toBeGreaterThanOrEqual(4.5);

        await menuItems.nth(0).focus();
        await page.keyboard.press("ArrowDown");
        await expect(menuItems.nth(1)).toBeFocused();
        await page.keyboard.press("End");
        await expect(menuItems.nth(3)).toBeFocused();
        await page.keyboard.press("Home");
        await expect(menuItems.nth(0)).toBeFocused();
        await page.keyboard.press("ArrowUp");
        await expect(menuItems.nth(3)).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(menu).toHaveCount(0);
        await expect(groupTrigger).toHaveAttribute("aria-expanded", "false");
        await expect(groupTrigger).toBeFocused();

        await page.keyboard.press("ArrowDown");
        await expect(menu).toBeVisible();
        expect(
            await menu.evaluate(
                (element) => getComputedStyle(element).animationName,
            ),
        ).not.toBe("none");
        await expectReducedDurations(
            menu,
            ["animation-duration", "transition-duration"],
            `${config.locale} ${config.theme} menu panel`,
        );
        await expectReducedDurations(
            menuItems.nth(0),
            ["transition-duration"],
            `${config.locale} ${config.theme} menu item`,
        );
        await page.keyboard.press("Escape");
        await expect(groupTrigger).toBeFocused();

        if (config.touch) {
            await dmTrigger.tap();
            await expect(menu).toBeVisible();
            await expect(
                menu.getByRole("menuitem", {
                    name: L.deleteChat,
                    exact: true,
                }),
            ).toBeVisible();
            await dmTrigger.tap();
            await expect(menu).toHaveCount(0);
        }

        const openGroupMenu = async () => {
            await groupTrigger.focus();
            await page.keyboard.press("ArrowDown");
            await expect(menu).toBeVisible();
        };

        await openGroupMenu();
        await menu
            .getByRole("menuitem", { name: L.leaveGroup, exact: true })
            .click();
        let dialog = page.getByRole("dialog", {
            name: L.leaveTitle,
            exact: true,
        });
        await expect(dialog).toBeVisible();
        await expectNoHorizontalOverflow(page);
        const closeButton = dialog.getByRole("button", {
            name: L.close,
            exact: true,
        });
        const cancelButton = dialog.getByRole("button", {
            name: L.cancel,
            exact: true,
        });
        const leaveConfirm = dialog.getByRole("button", {
            name: L.leave,
            exact: true,
        });
        await expect(cancelButton).toBeFocused();
        expect(
            await actionContrast(cancelButton),
            `${config.locale} ${config.theme} dialog cancel contrast`,
        ).toBeGreaterThanOrEqual(4.5);
        expect(
            await actionContrast(leaveConfirm),
            `${config.locale} ${config.theme} dialog leave contrast`,
        ).toBeGreaterThanOrEqual(4.5);
        expect(
            await dialog.evaluate(
                (element) => getComputedStyle(element).animationName,
            ),
        ).not.toBe("none");
        await expectReducedDurations(
            dialog,
            ["animation-duration"],
            `${config.locale} ${config.theme} confirm dialog`,
        );
        await page.keyboard.press("Tab");
        await expect(leaveConfirm).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(closeButton).toBeFocused();
        await page.keyboard.press("Shift+Tab");
        await expect(leaveConfirm).toBeFocused();
        await page.keyboard.press("Shift+Tab");
        await expect(cancelButton).toBeFocused();
        const cancelFocus = await focusOutlineContrast(page, cancelButton);
        expect(cancelFocus.focusVisible).toBe(true);
        expect(cancelFocus.style).not.toBe("none");
        expect(cancelFocus.width).toBeGreaterThanOrEqual(2);
        expect(cancelFocus.ratio).toBeGreaterThanOrEqual(3);
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await expect(groupTrigger).toBeFocused();
        await expect
            .poll(async () => {
                const rooms = await apiRooms(wren.token);
                return rooms.find((room) => room._id === group._id)
                    ?.preferences?.archived;
            })
            .toBe(true);

        await openGroupMenu();
        await page.keyboard.press("End");
        await expect(menuItems.nth(3)).toBeFocused();
        await page.keyboard.press("Enter");
        dialog = page.getByRole("dialog", {
            name: L.leaveTitle,
            exact: true,
        });
        await expect(dialog).toBeVisible();
        await expect(
            dialog.getByRole("button", { name: L.cancel, exact: true }),
        ).toBeFocused();
        await dialog
            .getByRole("button", { name: L.leave, exact: true })
            .click();
        await expect(
            page.getByRole("status").filter({ hasText: L.leaveSuccess }),
        ).toBeVisible({ timeout: 10_000 });
        await expect(groupRow).toHaveCount(0);
        const dmOpen = dmRow
            .locator('button:not([aria-haspopup="menu"])')
            .first();
        await expect(dmOpen).toBeFocused();
        await expect(
            page.getByRole("dialog", { name: L.leaveTitle, exact: true }),
        ).toHaveCount(0);
        await expect
            .poll(async () => {
                const rooms = await apiRooms(wren.token);
                return rooms.some((room) => room._id === group._id);
            })
            .toBe(false);

        if (config.touch) await dmTrigger.tap();
        else await dmTrigger.click();
        let dmMenu = page.getByRole("menu");
        await expect(dmMenu).toBeVisible();
        await dmMenu
            .getByRole("menuitem", { name: L.deleteChat, exact: true })
            .click();
        let deleteDialog = page.getByRole("dialog", {
            name: L.deleteTitle,
            exact: true,
        });
        await expect(deleteDialog).toBeVisible();
        await expect(
            deleteDialog.getByRole("button", {
                name: L.cancel,
                exact: true,
            }),
        ).toBeFocused();
        expect(
            await actionContrast(
                deleteDialog.getByRole("button", {
                    name: L.delete,
                    exact: true,
                }),
            ),
            `${config.locale} ${config.theme} delete confirm contrast`,
        ).toBeGreaterThanOrEqual(4.5);
        await deleteDialog
            .getByRole("button", { name: L.close, exact: true })
            .click();
        await expect(deleteDialog).toHaveCount(0);
        await expect(dmTrigger).toBeFocused();

        if (config.touch) await dmTrigger.tap();
        else await dmTrigger.click();
        dmMenu = page.getByRole("menu");
        await expect(dmMenu).toBeVisible();
        await dmMenu
            .getByRole("menuitem", { name: L.deleteChat, exact: true })
            .click();
        deleteDialog = page.getByRole("dialog", {
            name: L.deleteTitle,
            exact: true,
        });
        await expect(deleteDialog).toBeVisible();
        await deleteDialog
            .getByRole("button", { name: L.delete, exact: true })
            .click();
        await expect(
            page.getByRole("status").filter({ hasText: L.deleteSuccess }),
        ).toBeVisible({ timeout: 10_000 });
        const heading = sidebar.locator("h2.sr-only");
        await expect(heading).toBeFocused();
        await expect(heading).toHaveText(L.heading);
        await expect(back).toHaveCount(0);
        await expect(entry).toHaveCount(0);
        await expect(
            archiveRow(page, config.locale, yuri.user.name),
        ).toBeVisible();
        expect(new URL(page.url()).pathname).toBe(initialPath);
        await expectNoHorizontalOverflow(page);
    } finally {
        if (context) await context.close().catch(() => {});
        await deleteRoomBestEffort(xena.token, group._id);
        await deleteDirectRoomForBoth(dm._id, [wren, xena]);
        await deleteDirectRoomForBoth(anchor._id, [wren, yuri]);
    }
}

test.describe("Phase 4 WS3 conversation", () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test("E2E-CONV-1 non-active live delivery and global bridge", async ({
        browser,
    }) => {
        test.setTimeout(120_000);
        const stamp = Date.now();
        const first = `conv1-first-${stamp}`;
        const second = `conv1-second-${stamp}`;
        const third = `conv1-hidden-${stamp}`;

        const sessions = await createAccountSessions(["wren", "xena"]);
        const wren = sessions.wren;
        const xena = sessions.xena;
        const room = await apiCreateDirectRoom(wren.token, xena.user._id);

        const a = await openNewContextPage(browser);
        const b = await openNewContextPage(browser);
        const aPage = a.page;
        const bPage = b.page;

        try {
            await installNotificationSpies(bPage);
            let sendFrameToPage: ((frame: string) => void) | null = null;
            let capturedFirstFrame: string | null = null;
            let resolveSocketRoute: (() => void) | null = null;
            const socketRouteReady = new Promise<void>((resolve) => {
                resolveSocketRoute = resolve;
            });

            await bPage.routeWebSocket(/socket\.io/, (ws) => {
                const server = ws.connectToServer();
                sendFrameToPage = (frame) => ws.send(frame);
                resolveSocketRoute?.();
                ws.onMessage((message) => {
                    server.send(message);
                });
                server.onMessage((message) => {
                    ws.send(message);
                    if (
                        typeof message === "string" &&
                        message.includes('"conversation:message"') &&
                        message.includes(first)
                    ) {
                        capturedFirstFrame = message;
                    }
                });
            });

            await login(bPage, xena.user.email, E2E_PASSWORD);
            await bPage.goto("/friends");
            await expect(
                bPage.getByRole("heading", { level: 1, name: "Friends" }),
            ).toBeVisible({ timeout: 10_000 });
            await socketRouteReady;

            await login(aPage, wren.user.email, E2E_PASSWORD);
            await aPage.goto(`/chat/${room._id}`);
            const messageInput = aPage.getByLabel("Write a message");
            await expect(messageInput).toBeVisible({ timeout: 10_000 });
            await messageInput.fill(first);
            await aPage.getByRole("button", { name: "Send message" }).click();

            const firstToast = bPage
                .getByRole("status")
                .filter({ hasText: first });
            await expect(firstToast).toHaveCount(1, { timeout: 10_000 });
            await expect(firstToast).toContainText(wren.user.name);
            await expect(bPage).toHaveTitle(`(1) Friends | ConvoTalk`, {
                timeout: 10_000,
            });
            await expectUnreadBadgeOnRail(bPage, 1);
            await expect
                .poll(async () => (await readSpies(bPage)).sounds)
                .toBe(1);
            expect((await readSpies(bPage)).notifications).toHaveLength(0);

            await expect
                .poll(() => capturedFirstFrame)
                .not.toBeNull();
            expect(sendFrameToPage).not.toBeNull();
            sendFrameToPage!(capturedFirstFrame!);

            await sendMessageViaApi(wren.token, {
                roomId: room._id,
                content: second,
            });

            const secondToast = bPage
                .getByRole("status")
                .filter({ hasText: second });
            await expect(secondToast).toHaveCount(1, { timeout: 10_000 });
            await expect(bPage).toHaveTitle(`(2) Friends | ConvoTalk`, {
                timeout: 10_000,
            });
            await expectUnreadBadgeOnRail(bPage, 2);
            await expect(
                bPage.getByRole("status").filter({ hasText: first }),
            ).toHaveCount(1);
            await expect
                .poll(async () => (await readSpies(bPage)).sounds)
                .toBe(2);
            expect((await readSpies(bPage)).notifications).toHaveLength(0);

            let readRequested = false;
            let releaseRead: (() => void) | null = null;
            const readGate = new Promise<void>((resolve) => {
                releaseRead = resolve;
            });
            await bPage.route(`**/api/rooms/${room._id}/read`, async (route) => {
                readRequested = true;
                await readGate;
                await route.continue();
            });

            await bPage
                .getByRole("navigation", { name: "Main navigation" })
                .getByRole("link", { name: /^Chat/ })
                .click();
            await expect(bPage).toHaveURL(/\/chat$/);
            const row = rowFor(bPage, wren.user.name);
            await expect(row).toBeVisible({ timeout: 10_000 });
            await expect(row.locator("button[aria-current]")).toHaveAttribute(
                "aria-current",
                "true",
            );
            await expect(row.getByText(second, { exact: true })).toBeVisible();
            const time = row.locator("time");
            await expect(time).toBeVisible();
            await expect(time).toHaveText(/\d{1,2}:\d{2}/);
            await expect(row).toContainText("2 unread messages");
            await expect.poll(() => readRequested).toBe(true);
            releaseRead!();
            await expect(row).not.toContainText("2 unread messages");

            await bPage
                .getByRole("navigation", { name: "Main navigation" })
                .getByRole("link", { name: /^Friends/ })
                .click();
            await expect(bPage).toHaveURL(/\/friends$/);
            await setDocumentHidden(bPage, true);
            await sendMessageViaApi(wren.token, {
                roomId: room._id,
                content: third,
            });

            await expect(bPage).toHaveTitle(`(1) Friends | ConvoTalk`, {
                timeout: 10_000,
            });
            await expectUnreadBadgeOnRail(bPage, 1);
            await expect
                .poll(async () => (await readSpies(bPage)).sounds)
                .toBe(3);
            await expect
                .poll(async () => (await readSpies(bPage)).notifications.length)
                .toBe(1);
            const spies = await readSpies(bPage);
            expect(spies.notifications[0]?.title).toBe(wren.user.name);
            expect(spies.notifications[0]?.options?.body).toBe(third);
            await expect(
                bPage.getByRole("status").filter({ hasText: third }),
            ).toHaveCount(0);
        } finally {
            await setDocumentHidden(bPage, false).catch(() => {});
            await a.context.close();
            await b.context.close();
            await deleteDirectRoomForBoth(room._id, [wren, xena]);
        }
    });

    test("E2E-CONV-2 pin/mute/archive persistence, isolation and unread", async ({
        browser,
    }) => {
        test.setTimeout(120_000);
        const stamp = Date.now();
        const first = `conv2-first-${stamp}`;
        const second = `conv2-second-${stamp}`;

        const sessions = await createAccountSessions(["yuri", "zara"]);
        const yuri = sessions.yuri;
        const zara = sessions.zara;
        const room = await apiCreateDirectRoom(yuri.token, zara.user._id);

        const b = await openNewContextPage(browser);
        const bPage = b.page;

        try {
            await installNotificationSpies(bPage);
            await login(bPage, zara.user.email, E2E_PASSWORD);
            await bPage.goto(`/chat/${room._id}`);
            await expect(bPage.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });

            const row = rowFor(bPage, yuri.user.name);
            await expect(row).toBeVisible();

            let menu = await openRowMenu(bPage, yuri.user.name);
            await menu.getByRole("menuitem", { name: "Pin" }).click();
            await expect(
                bPage.getByRole("status").filter({
                    hasText: "Conversation pinned.",
                }),
            ).toBeVisible();
            await expect(
                bPage.locator("#sidebar-pinned-heading"),
            ).toBeVisible();
            await expect(row.getByRole("img", { name: "Pinned" })).toBeVisible();

            menu = await openRowMenu(bPage, yuri.user.name);
            await menu.getByRole("menuitem", { name: "Mute" }).click();
            await expect(
                bPage.getByRole("status").filter({
                    hasText: "Conversation muted.",
                }),
            ).toBeVisible();
            await expect(row.getByRole("img", { name: "Muted" })).toBeVisible();

            menu = await openRowMenu(bPage, yuri.user.name);
            await menu.getByRole("menuitem", { name: "Archive" }).click();
            await expect(
                bPage.getByRole("status").filter({
                    hasText: "Conversation archived.",
                }),
            ).toBeVisible();
            const archivedEntry = bPage.getByRole("button", {
                name: /^Archived conversations: 1/,
            });
            await expect(archivedEntry).toBeVisible();
            await expect(rowFor(bPage, yuri.user.name)).toHaveCount(0);

            await bPage.reload();
            await expect(archivedEntry).toBeVisible({ timeout: 10_000 });
            await expect(archivedEntry).toHaveText(/Archived/);
            await expect(archivedEntry).toContainText("1");
            await archivedEntry.click();
            await expect(
                bPage.getByRole("button", { name: "Back to chats" }),
            ).toBeVisible();
            const archivedRow = rowFor(bPage, yuri.user.name);
            await expect(archivedRow).toBeVisible();
            await expect(
                archivedRow.getByRole("img", { name: "Pinned" }),
            ).toBeVisible();
            await expect(
                archivedRow.getByRole("img", { name: "Muted" }),
            ).toBeVisible();

            const zaraRooms = await apiRooms(zara.token);
            expect(zaraRooms.find((item) => item._id === room._id)?.preferences)
                .toEqual({
                    pinned: true,
                    muted: true,
                    archived: true,
                    markedUnread: false,
                });
            const yuriRooms = await apiRooms(yuri.token);
            expect(yuriRooms.find((item) => item._id === room._id)?.preferences)
                .toEqual({
                    pinned: false,
                    muted: false,
                    archived: false,
                    markedUnread: false,
                });

            await bPage.getByRole("button", { name: "Back to chats" }).click();
            await bPage
                .getByRole("navigation", { name: "Main navigation" })
                .getByRole("link", { name: /^Friends/ })
                .click();
            await expect(bPage).toHaveURL(/\/friends$/);
            await expect(bPage).toHaveTitle("Friends | ConvoTalk");

            await sendMessageViaApi(yuri.token, {
                roomId: room._id,
                content: first,
            });
            await expectUnreadBadgeOnRail(bPage, 1);
            expect(await readSpies(bPage)).toEqual({
                sounds: 0,
                notifications: [],
            });
            await expect(
                bPage.getByRole("status").filter({ hasText: first }),
            ).toHaveCount(0);
            await expect(bPage).toHaveTitle("Friends | ConvoTalk");

            await setDocumentHidden(bPage, true);
            await sendMessageViaApi(yuri.token, {
                roomId: room._id,
                content: second,
            });
            await expectUnreadBadgeOnRail(bPage, 2);
            expect(await readSpies(bPage)).toEqual({
                sounds: 0,
                notifications: [],
            });
            await expect(
                bPage.getByRole("status").filter({ hasText: second }),
            ).toHaveCount(0);
            await expect(bPage).toHaveTitle("Friends | ConvoTalk");
            await setDocumentHidden(bPage, false);

            await bPage
                .getByRole("navigation", { name: "Main navigation" })
                .getByRole("link", { name: /^Chat/ })
                .click();
            await expect(bPage).toHaveURL(/\/chat$/);

            const unreadArchivedEntry = bPage.getByRole("button", {
                name: /^Archived conversations: 1, some with unread messages or mentions$/,
            });
            await expect(unreadArchivedEntry).toBeVisible();
            await expect(unreadArchivedEntry).toHaveAttribute(
                "title",
                "Some archived conversations have unread messages or mentions",
            );
            await expect(rowFor(bPage, yuri.user.name)).toHaveCount(0);
            await unreadArchivedEntry.click();
            const unarchivedRow = rowFor(bPage, yuri.user.name);
            await expect(unarchivedRow).toBeVisible();
            await expect(
                unarchivedRow.getByText(second, { exact: true }),
            ).toBeVisible();
            await expect(unarchivedRow).toContainText("2 unread messages");
            await expect(
                unarchivedRow.getByRole("img", { name: "Pinned" }),
            ).toBeVisible();
            await expect(
                unarchivedRow.getByRole("img", { name: "Muted" }),
            ).toBeVisible();

            menu = await openRowMenu(bPage, yuri.user.name);
            await expect(
                menu.getByRole("menuitem", { name: "Pin", exact: true }),
            ).toHaveCount(0);
            await menu.getByRole("menuitem", { name: "Unarchive" }).click();
            await expect(
                bPage.getByRole("status").filter({
                    hasText: "Conversation unarchived.",
                }),
            ).toBeVisible();
            await expect(archivedEntry).toHaveCount(0);
            const pinnedSection = bPage.locator(
                'section[aria-labelledby="sidebar-pinned-heading"]',
            );
            await expect(pinnedSection).toBeVisible();
            const restoredRow = rowFor(bPage, yuri.user.name);
            await expect(restoredRow).toBeVisible();
            await expect(
                restoredRow.getByRole("img", { name: "Pinned" }),
            ).toBeVisible();
            await expect(
                restoredRow.getByRole("img", { name: "Muted" }),
            ).toBeVisible();
            await expect(
                restoredRow.getByText(second, { exact: true }),
            ).toBeVisible();
            await expect(
                pinnedSection.getByRole("listitem"),
            ).toHaveCount(1);

            const zaraAfter = await apiRooms(zara.token);
            expect(
                zaraAfter.find((item) => item._id === room._id)?.preferences,
            ).toEqual({
                pinned: true,
                muted: true,
                archived: false,
                markedUnread: false,
            });
            const yuriAfter = await apiRooms(yuri.token);
            expect(
                yuriAfter.find((item) => item._id === room._id)?.preferences,
            ).toEqual({
                pinned: false,
                muted: false,
                archived: false,
                markedUnread: false,
            });
        } finally {
            await setDocumentHidden(bPage, false).catch(() => {});
            await b.context.close();
            await deleteDirectRoomForBoth(room._id, [zara, yuri]);
        }
    });

    test("E2E-CONV-3 unread/read across tabs and activation", async ({
        browser,
    }) => {
        test.setTimeout(120_000);
        const stamp = Date.now();
        const sessions = await createAccountSessions([
            "wren",
            "yuri",
            "xena",
        ]);
        const wren = sessions.wren;
        const yuri = sessions.yuri;
        const xena = sessions.xena;
        const room = await apiCreateDirectRoom(wren.token, yuri.user._id);
        const otherName = `Conv3 Other ${stamp}`;
        const other = await apiCreateGroupRoom(wren.token, otherName, [
            xena.user._id,
        ]);
        const liveMessage = `conv3-live-${stamp}`;

        const wrenBrowser = await openNewContextPage(browser);
        const page1 = wrenBrowser.page;
        const page2 = await wrenBrowser.context.newPage();
        const page1Frames = { client: [] as string[], server: [] as string[] };

        try {
            await captureSocketFrames(page1, page1Frames);
            await login(page1, wren.user.email, E2E_PASSWORD);
            await page1.goto(`/chat/${other._id}`);
            await expect(page1.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            await page2.goto(`/chat/${other._id}`);
            await expect(page2.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });

            const targetRow = rowFor(page1, yuri.user.name);
            await expect(targetRow).toBeVisible({ timeout: 10_000 });
            await expect(
                targetRow.locator("button[aria-current]"),
            ).toHaveCount(0);

            let menu = await openRowMenu(page1, yuri.user.name);
            await menu.getByRole("menuitem", { name: "Mark as unread" }).click();
            await expect(
                page1.getByRole("status").filter({
                    hasText: "Marked as unread.",
                }),
            ).toBeVisible();
            await expect(
                targetRow.getByRole("img", { name: "Marked as unread" }),
            ).toBeVisible();

            const markedRooms = await apiRooms(wren.token);
            const markedRoom = markedRooms.find(
                (item) => item._id === room._id,
            );
            expect(markedRoom?.preferences?.markedUnread).toBe(true);
            expect(markedRoom?.unreadCount).toBe(0);

            await page1.reload();
            await expect(
                page1.getByLabel("Write a message"),
            ).toBeVisible({ timeout: 10_000 });
            await expect(
                rowFor(page1, yuri.user.name).getByRole("img", {
                    name: "Marked as unread",
                }),
            ).toBeVisible();

            const readPostRequests: Array<{
                method: string;
                path: string;
            }> = [];
            const readRoute = `**/api/rooms/${room._id}/read`;
            const readPath = `/api/rooms/${room._id}/read`;
            await page1.route(readRoute, async (route) => {
                const request = route.request();
                if (request.method() === "POST") {
                    readPostRequests.push({
                        method: request.method(),
                        path: new URL(request.url()).pathname,
                    });
                }
                await route.continue();
            });
            const firstReadResponsePromise = page1.waitForResponse(
                (response) =>
                    response.request().method() === "POST" &&
                    new URL(response.url()).pathname === readPath,
            );

            const reloadedRow = rowFor(page1, yuri.user.name);
            await reloadedRow
                .getByRole("heading", { name: yuri.user.name })
                .click();
            await expect(page1).toHaveURL(new RegExp(`/chat/${room._id}$`));
            await expect(page1.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            const firstReadResponse = await firstReadResponsePromise;
            expect(firstReadResponse.ok()).toBe(true);
            expect(await firstReadResponse.finished()).toBeNull();
            const firstReadState = (await firstReadResponse.json()) as {
                roomId: string;
                preferences: { markedUnread: boolean };
            };
            expect(firstReadState.roomId).toBe(room._id);
            expect(firstReadState.preferences.markedUnread).toBe(false);
            await expect.poll(() => readPostRequests.length).toBe(1);
            expect(readPostRequests).toEqual([
                { method: "POST", path: readPath },
            ]);
            await expect(
                rowFor(page1, yuri.user.name).getByRole("img", {
                    name: "Marked as unread",
                }),
            ).toHaveCount(0);

            menu = await openRowMenu(page1, yuri.user.name);
            await expect(
                menu.getByRole("menuitem", { name: "Mark as unread" }),
            ).toHaveCount(0);
            await page1.keyboard.press("Escape");
            await expect.poll(() => readPostRequests.length).toBe(1);

            const readReceiptFrames = () =>
                page1Frames.client.filter(
                    (frame) =>
                        frame.includes('"read_messages"') &&
                        frame.includes(room._id),
                );
            const readReceiptFramesBefore = readReceiptFrames().length;
            await sendMessageViaApi(yuri.token, {
                roomId: room._id,
                content: liveMessage,
            });
            await expect(
                page1
                    .getByLabel("Conversation messages")
                    .getByText(liveMessage, { exact: true }),
            ).toBeVisible({ timeout: 10_000 });
            await expect
                .poll(() => readReceiptFrames().length, { timeout: 10_000 })
                .toBeGreaterThan(readReceiptFramesBefore);
            await flushPageTasks(page1);
            await expect.poll(() => readPostRequests.length).toBe(1);
            expect(readPostRequests).toEqual([
                { method: "POST", path: readPath },
            ]);
            await page1.unroute(readRoute);

            const readRooms = await apiRooms(wren.token);
            const readRoom = readRooms.find((item) => item._id === room._id);
            expect(readRoom?.preferences?.markedUnread).toBe(false);

            await page1.reload();
            await expect(
                page1.getByLabel("Write a message"),
            ).toBeVisible({ timeout: 10_000 });
            await expect(
                rowFor(page1, yuri.user.name).getByRole("img", {
                    name: "Marked as unread",
                }),
            ).toHaveCount(0);
            menu = await openRowMenu(page1, yuri.user.name);
            await expect(
                menu.getByRole("menuitem", { name: "Mark as unread" }),
            ).toHaveCount(0);
            await page1.keyboard.press("Escape");

            await page1.goto(`/chat/${other._id}`);
            await expect(page1.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            await expect(
                rowFor(page2, yuri.user.name),
            ).toBeVisible({ timeout: 10_000 });

            let resolveUnreadCommitted!: () => void;
            const unreadCommitted = new Promise<void>((resolve) => {
                resolveUnreadCommitted = resolve;
            });
            let releaseUnreadResponse!: () => void;
            const unreadResponseGate = new Promise<void>((resolve) => {
                releaseUnreadResponse = resolve;
            });
            let resolveUnreadFulfilled!: () => void;
            const unreadFulfilled = new Promise<void>((resolve) => {
                resolveUnreadFulfilled = resolve;
            });
            let unreadStatePayload: {
                preferences: { markedUnread: boolean };
                revision: number;
            } | null = null;
            const unreadRoute = `**/api/rooms/${room._id}/unread`;
            await page1.route(unreadRoute, async (route) => {
                const response = await route.fetch();
                const body = await response.body();
                unreadStatePayload = JSON.parse(
                    body.toString("utf8"),
                ) as typeof unreadStatePayload;
                resolveUnreadCommitted();
                await unreadResponseGate;
                await route.fulfill({ response, body });
                resolveUnreadFulfilled();
            });

            menu = await openRowMenu(page1, yuri.user.name);
            await menu.getByRole("menuitem", { name: "Mark as unread" }).click();
            await unreadCommitted;
            expect(unreadStatePayload?.preferences.markedUnread).toBe(true);
            const unreadRevision = unreadStatePayload?.revision ?? 0;

            const readResponsePromise = page2.waitForResponse(
                (response) =>
                    response.url().includes(`/api/rooms/${room._id}/read`) &&
                    response.request().method() === "POST",
            );
            const row2 = rowFor(page2, yuri.user.name);
            await row2.getByRole("heading", { name: yuri.user.name }).click();
            await expect(page2).toHaveURL(new RegExp(`/chat/${room._id}$`));
            await expect(page2.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            const readResponse = await readResponsePromise;
            expect(readResponse.ok()).toBe(true);
            const readState = (await readResponse.json()) as {
                roomId: string;
                preferences: { markedUnread: boolean };
                revision: number;
            };
            expect(readState.roomId).toBe(room._id);
            expect(readState.preferences.markedUnread).toBe(false);
            expect(readState.revision).toBe(unreadRevision + 1);

            await expect
                .poll(() =>
                    page1Frames.server.some(
                        (frame) =>
                            frame.includes('"conversation:updated"') &&
                            frame.includes(`"roomId":"${room._id}"`) &&
                            frame.includes(`"revision":${readState.revision}`),
                    ),
                )
                .toBe(true);

            releaseUnreadResponse();
            await unreadFulfilled;
            await page1.unroute(unreadRoute);
            await expect(
                page1.getByRole("status").filter({
                    hasText: "Marked as unread.",
                }),
            ).toBeVisible();
            await expect(
                rowFor(page1, yuri.user.name).getByRole("img", {
                    name: "Marked as unread",
                }),
            ).toHaveCount(0);
            await expect(
                rowFor(page2, yuri.user.name).getByRole("img", {
                    name: "Marked as unread",
                }),
            ).toHaveCount(0);

            menu = await openRowMenu(page2, yuri.user.name);
            await expect(
                menu.getByRole("menuitem", { name: "Mark as unread" }),
            ).toHaveCount(0);
            await page2.keyboard.press("Escape");

            const finalRooms = await apiRooms(wren.token);
            const finalRoom = finalRooms.find((item) => item._id === room._id);
            expect(finalRoom?.preferences?.markedUnread).toBe(false);
            expect(finalRoom?.revision).toBe(readState.revision);
        } finally {
            await wrenBrowser.context.close();
            await deleteDirectRoomForBoth(room._id, [wren, yuri]);
            await deleteRoomBestEffort(wren.token, other._id);
        }
    });

    test("E2E-CONV-4 leave/delete and socket stop", async ({ browser }) => {
        test.setTimeout(120_000);
        const stamp = Date.now();
        const sessions = await createAccountSessions(["wren", "xena", "zara"]);
        const wren = sessions.wren;
        const xena = sessions.xena;
        const zara = sessions.zara;
        const targetName = `Conv4 Target ${stamp}`;
        const keepName = `Conv4 Keep ${stamp}`;
        const target = await apiCreateGroupRoom(wren.token, targetName, [
            xena.user._id,
        ]);
        const keep = await apiCreateGroupRoom(wren.token, keepName, [
            xena.user._id,
        ]);
        let dmId: string | null = null;

        const baseline = `conv4-baseline-${stamp}`;
        const afterLeave = `conv4-after-leave-${stamp}`;
        const keepSync = `conv4-keep-sync-${stamp}`;
        const dmBaseline = `conv4-dm-baseline-${stamp}`;
        const dmLive = `conv4-dm-live-${stamp}`;
        const dmAfterDelete = `conv4-dm-after-delete-${stamp}`;
        const keepSync2 = `conv4-keep-sync2-${stamp}`;

        const wrenBrowser = await openNewContextPage(browser);
        const xenaBrowser = await openNewContextPage(browser);
        const wrenPage = wrenBrowser.page;
        const xenaPage = xenaBrowser.page;
        const xenaFrames: string[] = [];

        try {
            await captureServerFrames(xenaPage, xenaFrames);
            await login(wrenPage, wren.user.email, E2E_PASSWORD);
            await wrenPage.goto(`/chat/${target._id}`);
            await expect(wrenPage.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            await expect(
                wrenPage.getByText("1 online", { exact: true }),
            ).toBeVisible({ timeout: 10_000 });

            await login(xenaPage, xena.user.email, E2E_PASSWORD);
            await expect(xenaPage).toHaveURL(/\/chat/);
            await expect(
                wrenPage.getByText("2 online", { exact: true }),
            ).toBeVisible({ timeout: 10_000 });

            await rowFor(xenaPage, keepName)
                .getByRole("heading", { name: keepName })
                .click();
            await expect(xenaPage).toHaveURL(new RegExp(`/chat/${keep._id}$`));
            await expect(xenaPage.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            await rowFor(xenaPage, targetName)
                .getByRole("heading", { name: targetName })
                .click();
            await expect(xenaPage).toHaveURL(
                new RegExp(`/chat/${target._id}$`),
            );
            await expect(xenaPage.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });

            const wrenLog = wrenPage.getByRole("log", {
                name: "Conversation messages",
            });
            const xenaLog = xenaPage.getByRole("log", {
                name: "Conversation messages",
            });
            await xenaPage.getByLabel("Write a message").fill(baseline);
            await xenaPage
                .getByRole("button", { name: "Send message" })
                .click();
            await expect(
                wrenLog.getByText(baseline, { exact: true }),
            ).toBeVisible({ timeout: 10_000 });
            await expect(
                xenaLog.getByText(baseline, { exact: true }),
            ).toBeVisible({ timeout: 10_000 });
            await expect
                .poll(() =>
                    xenaFrames.some(
                        (frame) =>
                            frame.includes('["message"') &&
                            frame.includes(baseline),
                    ),
                )
                .toBe(true);

            const wrenMenu = await openRowMenu(wrenPage, targetName);
            await expect(
                wrenMenu.getByRole("menuitem", { name: "Delete chat" }),
            ).toHaveCount(0);
            await expect(
                wrenMenu.getByRole("menuitem", { name: "Leave group" }),
            ).toHaveAttribute("aria-disabled", "true");
            await wrenPage.keyboard.press("Escape");

            await wrenPage.getByTitle("View group information").click();
            const groupInfo = wrenPage.getByRole("dialog", {
                name: "Group information",
            });
            await expect(groupInfo).toBeVisible();
            await expect(groupInfo.getByText("Wren E2E")).toBeVisible();
            await expect(groupInfo.getByText("Xena E2E")).toBeVisible();

            const xenaTargetRow = rowFor(xenaPage, targetName);
            await expect(xenaTargetRow).toBeVisible();
            await expect(
                xenaTargetRow.locator("button[aria-current]"),
            ).toHaveAttribute("aria-current", "true");

            const xenaMenu = await openRowMenu(xenaPage, targetName);
            await xenaMenu
                .getByRole("menuitem", { name: "Leave group" })
                .click();
            const leaveDialog = xenaPage.getByRole("dialog", {
                name: "Leave group",
            });
            await expect(leaveDialog).toBeVisible();
            await expect(leaveDialog).toContainText(targetName);
            await expect(leaveDialog).toContainText(
                "You will lose access to this group",
            );
            await leaveDialog
                .getByRole("button", { name: "Leave", exact: true })
                .click();
            await expect(
                xenaPage.getByRole("status").filter({
                    hasText: "You left the group.",
                }),
            ).toBeVisible();
            await expect(rowFor(xenaPage, targetName)).toHaveCount(0);
            await expect(xenaPage).toHaveURL(
                new RegExp(`/chat/${keep._id}$`),
            );
            await expect(
                rowFor(xenaPage, keepName).locator("button[aria-current]"),
            ).toHaveAttribute("aria-current", "true");

            const xenaRoomsAfterLeave = await apiRooms(xena.token);
            expect(
                xenaRoomsAfterLeave.find((item) => item._id === target._id),
            ).toBeUndefined();
            const wrenRoomsAfterLeave = await apiRooms(wren.token);
            const targetForWren = wrenRoomsAfterLeave.find(
                (item) => item._id === target._id,
            );
            expect(
                targetForWren?.participants?.map((member) => member.name),
            ).toEqual(["Wren E2E"]);

            await expect(groupInfo.getByText("Xena E2E")).toHaveCount(0);
            await expect(
                groupInfo.getByText("1 participant", { exact: true }),
            ).toBeVisible();
            await wrenPage.keyboard.press("Escape");
            await expect(groupInfo).toHaveCount(0);

            xenaFrames.length = 0;
            await sendMessageViaApi(wren.token, {
                roomId: target._id,
                content: afterLeave,
            });
            await expect(
                wrenLog.getByText(afterLeave, { exact: true }),
            ).toBeVisible({ timeout: 10_000 });
            await sendMessageViaApi(wren.token, {
                roomId: keep._id,
                content: keepSync,
            });
            await expect(
                xenaPage
                    .getByRole("log", { name: "Conversation messages" })
                    .getByText(keepSync, { exact: true }),
            ).toBeVisible({ timeout: 10_000 });
            expect(xenaFrames.some((frame) => frame.includes(keepSync))).toBe(
                true,
            );
            expect(xenaFrames.some((frame) => frame.includes(afterLeave))).toBe(
                false,
            );
            await expect(xenaPage.getByText(afterLeave)).toHaveCount(0);

            const dm = await apiCreateDirectRoom(xena.token, zara.user._id);
            dmId = dm._id;
            await sendMessageViaApi(zara.token, {
                roomId: dm._id,
                content: dmBaseline,
            });
            const zaraRow = rowFor(xenaPage, zara.user.name);
            await expect(zaraRow).toBeVisible();
            await zaraRow
                .getByRole("heading", { name: zara.user.name })
                .click();
            await expect(xenaPage).toHaveURL(new RegExp(`/chat/${dm._id}$`));
            await expect(xenaPage.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            const xenaDmLog = xenaPage.getByRole("log", {
                name: "Conversation messages",
            });
            await expect(
                xenaDmLog.getByText(dmBaseline, { exact: true }),
            ).toBeVisible({ timeout: 10_000 });
            await sendMessageViaApi(zara.token, {
                roomId: dm._id,
                content: dmLive,
            });
            await expect(
                xenaDmLog.getByText(dmLive, { exact: true }),
            ).toBeVisible({ timeout: 10_000 });

            xenaFrames.length = 0;
            const dmMenu = await openRowMenu(xenaPage, zara.user.name);
            await dmMenu
                .getByRole("menuitem", { name: "Delete chat" })
                .click();
            const deleteDialog = xenaPage.getByRole("dialog", {
                name: "Delete conversation",
            });
            await expect(deleteDialog).toBeVisible();
            await expect(deleteDialog).toContainText(zara.user.name);
            await expect(deleteDialog).toContainText("keeps their copy");
            await deleteDialog
                .getByRole("button", { name: "Delete", exact: true })
                .click();
            await expect(
                xenaPage.getByRole("status").filter({
                    hasText: "Conversation deleted.",
                }),
            ).toBeVisible();
            await expect(rowFor(xenaPage, zara.user.name)).toHaveCount(0);
            await expect(xenaPage).toHaveURL(
                new RegExp(`/chat/${keep._id}$`),
            );
            await expect(
                rowFor(xenaPage, keepName).locator("button[aria-current]"),
            ).toHaveAttribute("aria-current", "true");

            const xenaRoomsAfterDmDelete = await apiRooms(xena.token);
            expect(
                xenaRoomsAfterDmDelete.find((item) => item._id === dm._id),
            ).toBeUndefined();
            const zaraRooms = await apiRooms(zara.token);
            const zaraDm = zaraRooms.find((item) => item._id === dm._id);
            expect(zaraDm).toBeDefined();
            expect(
                zaraDm?.participants?.map((member) => member.name),
            ).toEqual(["Zara E2E"]);

            await sendMessageViaApi(zara.token, {
                roomId: dm._id,
                content: dmAfterDelete,
            });
            await expect
                .poll(async () => {
                    const rooms = await apiRooms(zara.token);
                    return rooms.find((item) => item._id === dm._id)
                        ?.lastMessagePreview;
                })
                .toBe(dmAfterDelete);
            const dmMessages = await apiRequest<{
                messages: Array<{ content: string }>;
            }>(zara.token, "GET", `/messages/${dm._id}`);
            expect(dmMessages.messages.map((item) => item.content)).toEqual(
                expect.arrayContaining([dmBaseline, dmLive, dmAfterDelete]),
            );

            await sendMessageViaApi(wren.token, {
                roomId: keep._id,
                content: keepSync2,
            });
            await expect(
                xenaPage
                    .getByRole("log", { name: "Conversation messages" })
                    .getByText(keepSync2, { exact: true }),
            ).toBeVisible({ timeout: 10_000 });
            expect(xenaFrames.some((frame) => frame.includes(keepSync2))).toBe(
                true,
            );
            expect(
                xenaFrames.some((frame) => frame.includes(dmAfterDelete)),
            ).toBe(false);
            await expect(xenaPage.getByText(dmAfterDelete)).toHaveCount(0);

            await rowFor(wrenPage, keepName)
                .getByRole("heading", { name: keepName })
                .click();
            await expect(wrenPage).toHaveURL(new RegExp(`/chat/${keep._id}$`));
            await expect(wrenPage.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            const headerMenu = await openChatHeaderMenu(wrenPage);
            await headerMenu
                .getByRole("menuitem", { name: "Group settings" })
                .click();
            const settingsDialog = wrenPage.getByRole("dialog", {
                name: "Group settings",
            });
            await expect(settingsDialog).toBeVisible();
            await settingsDialog
                .getByRole("button", { name: "Delete group" })
                .click();
            const deleteGroupDialog = wrenPage.getByRole("dialog", {
                name: "Delete group",
            });
            await expect(deleteGroupDialog).toBeVisible();
            await expect(deleteGroupDialog).toContainText(keepName);
            await deleteGroupDialog
                .getByRole("button", { name: "Delete", exact: true })
                .click();

            await expect(rowFor(wrenPage, keepName)).toHaveCount(0);
            await expect(wrenPage).toHaveURL(
                new RegExp(`/chat/${target._id}$`),
            );
            await expect(rowFor(xenaPage, keepName)).toHaveCount(0);
            await expect(xenaPage).toHaveURL(/\/chat$/);
            await expect(
                xenaPage.getByRole("heading", { name: "No conversations yet" }),
            ).toBeVisible({ timeout: 10_000 });
            expect(await apiRooms(xena.token)).toHaveLength(0);
            const wrenRoomsFinal = await apiRooms(wren.token);
            expect(
                wrenRoomsFinal.find((item) => item._id === keep._id),
            ).toBeUndefined();
        } finally {
            await wrenBrowser.context.close();
            await xenaBrowser.context.close();
            if (dmId) {
                await deleteDirectRoomForBoth(dmId, [xena, zara]);
            }
            await deleteRoomBestEffort(wren.token, target._id);
            await deleteRoomBestEffort(wren.token, keep._id);
        }
    });

    test("E2E-CONV-5 concurrent mutations, rollback and read failure", async ({
        browser,
    }) => {
        test.setTimeout(150_000);
        const stamp = Date.now();
        const sessions = await createAccountSessions(["wren", "xena"]);
        const wren = sessions.wren;
        const xena = sessions.xena;
        const target = await apiCreateDirectRoom(wren.token, xena.user._id);
        const anchorName = `Conv5 Anchor ${stamp}`;
        const anchor = await apiCreateGroupRoom(wren.token, anchorName, [
            xena.user._id,
        ]);
        const wrenBrowser = await openNewContextPage(browser);
        const page = wrenBrowser.page;

        try {
            await login(page, wren.user.email, E2E_PASSWORD);
            await page.goto(`/chat/${anchor._id}`);
            await expect(page.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            const targetRow = rowFor(page, xena.user.name);
            await expect(targetRow).toBeVisible({ timeout: 10_000 });
            await expect(
                page.getByRole("heading", { name: "Pinned", exact: true }),
            ).toHaveCount(0);

            const preferenceRoute = `**/api/rooms/${target._id}/preferences`;
            const firstPreferenceStarted = deferred();
            const releaseFirstPreference = deferred();
            const preferenceBodies: unknown[] = [];
            let preferenceRequests = 0;

            await page.route(preferenceRoute, async (route) => {
                preferenceRequests += 1;
                preferenceBodies.push(route.request().postDataJSON());
                if (preferenceRequests === 1) {
                    firstPreferenceStarted.resolve();
                    await releaseFirstPreference.promise;
                }
                await route.continue();
            });

            let menu = await openRowMenu(page, xena.user.name);
            await menu.getByRole("menuitem", { name: "Pin" }).click();
            await firstPreferenceStarted.promise;
            await expect(
                page.getByRole("heading", { name: "Pinned", exact: true }),
            ).toBeVisible();
            await expect(
                rowFor(page, xena.user.name).getByRole("img", {
                    name: "Pinned",
                }),
            ).toBeVisible();

            menu = await openRowMenu(page, xena.user.name);
            await menu.getByRole("menuitem", { name: "Unpin" }).click();
            await expect(
                page.getByRole("heading", { name: "Pinned", exact: true }),
            ).toHaveCount(0);
            await expect(
                rowFor(page, xena.user.name).getByRole("img", {
                    name: "Pinned",
                }),
            ).toHaveCount(0);

            menu = await openRowMenu(page, xena.user.name);
            await menu.getByRole("menuitem", { name: "Archive" }).click();
            await expect(rowFor(page, xena.user.name)).toHaveCount(0);
            const archivedEntry = page.getByRole("button", {
                name: /^Archived conversations: 1$/,
            });
            await expect(archivedEntry).toBeVisible();
            await archivedEntry.click();
            await expect(
                page.getByRole("button", { name: "Back to chats" }),
            ).toBeVisible();
            await expect(rowFor(page, xena.user.name)).toBeVisible();

            menu = await openRowMenu(page, xena.user.name);
            await expect(
                menu.getByRole("menuitem", { name: "Pin" }),
            ).toHaveCount(0);
            await expect(
                menu.getByRole("menuitem", { name: "Unarchive" }),
            ).toBeVisible();
            await menu
                .getByRole("menuitem", { name: "Unarchive" })
                .click();
            await expect(
                page.getByRole("button", { name: "Back to chats" }),
            ).toHaveCount(0);
            await expect(rowFor(page, xena.user.name)).toBeVisible();
            await expect(
                page.getByRole("heading", { name: "Pinned", exact: true }),
            ).toHaveCount(0);
            await expect(archivedEntry).toHaveCount(0);
            expect(preferenceRequests).toBe(1);
            expect(preferenceBodies).toHaveLength(1);

            releaseFirstPreference.resolve();
            await expect
                .poll(async () => {
                    const rooms = await apiRooms(wren.token);
                    const room = rooms.find(
                        (item) => item._id === target._id,
                    );
                    return {
                        revision: room?.revision,
                        pinned: room?.preferences?.pinned,
                        archived: room?.preferences?.archived,
                    };
                })
                .toEqual({
                    revision: 4,
                    pinned: false,
                    archived: false,
                });
            expect(preferenceBodies).toEqual([
                { pinned: true },
                { pinned: false },
                { archived: true },
                { archived: false },
            ]);
            await page.unroute(preferenceRoute);

            await page.reload();
            await expect(page.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            await expect(rowFor(page, xena.user.name)).toBeVisible();
            await expect(
                page.getByRole("heading", { name: "Pinned", exact: true }),
            ).toHaveCount(0);
            await expect(
                page.getByRole("button", {
                    name: /^Archived conversations: 1$/,
                }),
            ).toHaveCount(0);
            const afterReloadRooms = await apiRooms(wren.token);
            const afterReloadRoom = afterReloadRooms.find(
                (item) => item._id === target._id,
            );
            expect(afterReloadRoom?.revision).toBe(4);
            expect(afterReloadRoom?.preferences?.pinned).toBe(false);
            expect(afterReloadRoom?.preferences?.archived).toBe(false);

            const failureStarted = deferred();
            const releaseFailure = deferred();
            let failureRequests = 0;
            await page.route(preferenceRoute, async (route) => {
                failureRequests += 1;
                if (failureRequests === 1) {
                    failureStarted.resolve();
                    await releaseFailure.promise;
                    await route.fulfill({
                        status: 500,
                        contentType: "application/json",
                        body: JSON.stringify({
                            success: false,
                            error: {
                                code: "INTERNAL_SERVER_ERROR",
                                message: "forced failure",
                            },
                        }),
                    });
                    return;
                }
                await route.continue();
            });

            menu = await openRowMenu(page, xena.user.name);
            await menu.getByRole("menuitem", { name: "Pin" }).click();
            await failureStarted.promise;
            await expect(
                rowFor(page, xena.user.name).getByRole("img", {
                    name: "Pinned",
                }),
            ).toBeVisible();
            await expect(
                page.getByRole("heading", { name: "Pinned", exact: true }),
            ).toBeVisible();
            releaseFailure.resolve();
            await expect(
                page.getByRole("status").filter({
                    hasText: "Internal server error.",
                }),
            ).toBeVisible({ timeout: 10_000 });
            await expect(
                page.getByRole("heading", { name: "Pinned", exact: true }),
            ).toHaveCount(0);
            await expect(
                rowFor(page, xena.user.name).getByRole("img", {
                    name: "Pinned",
                }),
            ).toHaveCount(0);
            await expect(menuTrigger(page, xena.user.name)).toBeFocused();
            const failedRooms = await apiRooms(wren.token);
            const failedRoom = failedRooms.find(
                (item) => item._id === target._id,
            );
            expect(failedRoom?.revision).toBe(4);
            expect(failedRoom?.preferences?.pinned).toBe(false);

            const focusRefresh = page.waitForResponse(
                (response) =>
                    /\/api\/rooms$/.test(response.url()) &&
                    response.request().method() === "GET",
            );
            await page.evaluate(() => {
                window.dispatchEvent(new Event("focus"));
            });
            await focusRefresh;
            expect(failureRequests).toBe(1);

            menu = await openRowMenu(page, xena.user.name);
            await menu.getByRole("menuitem", { name: "Pin" }).click();
            await expect(
                page.getByRole("status").filter({
                    hasText: "Conversation pinned.",
                }),
            ).toBeVisible({ timeout: 10_000 });
            await expect(
                rowFor(page, xena.user.name).getByRole("img", {
                    name: "Pinned",
                }),
            ).toBeVisible();
            await expect
                .poll(async () => {
                    const rooms = await apiRooms(wren.token);
                    return rooms.find((item) => item._id === target._id)
                        ?.revision;
                })
                .toBe(5);
            await page.unroute(preferenceRoute);

            const marked = await apiMarkRoomUnread(wren.token, target._id);
            expect(marked.revision).toBe(6);
            await expect(
                rowFor(page, xena.user.name).getByRole("img", {
                    name: "Marked as unread",
                }),
            ).toBeVisible({ timeout: 10_000 });

            const readRoute = `**/api/rooms/${target._id}/read`;
            const firstReadStarted = deferred();
            const releaseReadFailure = deferred();
            let readRequests = 0;
            await page.route(readRoute, async (route) => {
                readRequests += 1;
                if (readRequests === 1) {
                    firstReadStarted.resolve();
                    await releaseReadFailure.promise;
                    await route.fulfill({
                        status: 500,
                        contentType: "application/json",
                        body: JSON.stringify({
                            success: false,
                            error: {
                                code: "INTERNAL_SERVER_ERROR",
                                message: "forced read failure",
                            },
                        }),
                    });
                    return;
                }
                await route.continue();
            });

            await rowFor(page, xena.user.name)
                .getByRole("heading", { name: xena.user.name })
                .click();
            await expect(page).toHaveURL(new RegExp(`/chat/${target._id}$`));
            await firstReadStarted.promise;
            await expect(
                rowFor(page, xena.user.name).getByRole("img", {
                    name: "Marked as unread",
                }),
            ).toBeVisible();
            releaseReadFailure.resolve();
            await expect(
                page.getByRole("status").filter({
                    hasText:
                        "Could not mark this conversation as read. Try again later.",
                }),
            ).toBeVisible({ timeout: 10_000 });
            await expect(
                rowFor(page, xena.user.name).getByRole("img", {
                    name: "Marked as unread",
                }),
            ).toBeVisible();
            const afterReadFailureRooms = await apiRooms(wren.token);
            const afterReadFailureRoom = afterReadFailureRooms.find(
                (item) => item._id === target._id,
            );
            expect(afterReadFailureRoom?.revision).toBe(6);
            expect(
                afterReadFailureRoom?.preferences?.markedUnread,
            ).toBe(true);

            const readFocusRefresh = page.waitForResponse(
                (response) =>
                    /\/api\/rooms$/.test(response.url()) &&
                    response.request().method() === "GET",
            );
            await page.evaluate(() => {
                window.dispatchEvent(new Event("focus"));
            });
            await readFocusRefresh;
            expect(readRequests).toBe(1);

            await rowFor(page, anchorName)
                .getByRole("heading", { name: anchorName })
                .click();
            await expect(page).toHaveURL(
                new RegExp(`/chat/${anchor._id}$`),
            );
            await expect(page.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            const retryReadResponse = page.waitForResponse(
                (response) =>
                    response.url().includes(`/api/rooms/${target._id}/read`) &&
                    response.request().method() === "POST",
            );
            await rowFor(page, xena.user.name)
                .getByRole("heading", { name: xena.user.name })
                .click();
            await expect(page).toHaveURL(new RegExp(`/chat/${target._id}$`));
            const retryRead = await retryReadResponse;
            expect(retryRead.ok()).toBe(true);
            const retryReadState = (await retryRead.json()) as {
                roomId: string;
                revision: number;
                preferences: { markedUnread: boolean };
            };
            expect(retryReadState.roomId).toBe(target._id);
            expect(retryReadState.revision).toBe(7);
            expect(retryReadState.preferences.markedUnread).toBe(false);
            await expect(
                rowFor(page, xena.user.name).getByRole("img", {
                    name: "Marked as unread",
                }),
            ).toHaveCount(0);
            await page.unroute(readRoute);

            const reloadReadResponse = page.waitForResponse(
                (response) =>
                    response.url().includes(`/api/rooms/${target._id}/read`) &&
                    response.request().method() === "POST",
            );
            await page.reload();
            await expect(page.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            const reloadRead = await reloadReadResponse;
            expect(reloadRead.ok()).toBe(true);
            const reloadReadState = (await reloadRead.json()) as {
                roomId: string;
                revision: number;
                preferences: { markedUnread: boolean };
            };
            expect(reloadReadState.roomId).toBe(target._id);
            expect(reloadReadState.revision).toBe(8);
            expect(reloadReadState.preferences.markedUnread).toBe(false);
            await expect(
                rowFor(page, xena.user.name).getByRole("img", {
                    name: "Marked as unread",
                }),
            ).toHaveCount(0);
            const finalRooms = await apiRooms(wren.token);
            const finalRoom = finalRooms.find(
                (item) => item._id === target._id,
            );
            expect(finalRoom?.revision).toBe(8);
            expect(finalRoom?.preferences?.markedUnread).toBe(false);
            expect(finalRoom?.preferences?.pinned).toBe(true);
        } finally {
            await wrenBrowser.context.close();
            await deleteDirectRoomForBoth(target._id, [wren, xena]);
            await deleteRoomBestEffort(wren.token, anchor._id);
        }
    });

    test("E2E-CONV-10 queue/removal race and archived-only fallback", async ({
        browser,
    }) => {
        test.setTimeout(150_000);
        const stamp = Date.now();
        const sessions = await createAccountSessions([
            "wren",
            "xena",
            "yuri",
            "zara",
        ]);
        const wren = sessions.wren;
        const xena = sessions.xena;
        const yuri = sessions.yuri;
        const zara = sessions.zara;
        const target = await apiCreateDirectRoom(wren.token, yuri.user._id);
        const archived = await apiCreateDirectRoom(wren.token, zara.user._id);
        await apiSetRoomPreferences(wren.token, archived._id, {
            archived: true,
        });
        const leaveName = `Conv10 Leave ${stamp}`;
        let leaveId: string | null = null;

        const wrenBrowser = await openNewContextPage(browser);
        const page = wrenBrowser.page;

        try {
            await login(page, wren.user.email, E2E_PASSWORD);
            await page.goto(`/chat/${target._id}`);
            await expect(page.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            const archivedEntry = page.getByRole("button", {
                name: /^Archived conversations: 1$/,
            });
            await expect(archivedEntry).toBeVisible({ timeout: 10_000 });

            const latePatchStarted = deferred();
            const releaseLatePatch = deferred();
            const latePatchDelivered = deferred();
            let latePatchState: {
                revision: number;
                preferences: { pinned: boolean };
            } | null = null;
            const targetPrefRoute = `**/api/rooms/${target._id}/preferences`;
            await page.route(targetPrefRoute, async (route) => {
                const response = await route.fetch();
                const body = await response.body();
                latePatchState = JSON.parse(
                    body.toString("utf8"),
                ) as typeof latePatchState;
                latePatchStarted.resolve();
                await releaseLatePatch.promise;
                await route.fulfill({ response, body });
                latePatchDelivered.resolve();
            });

            let menu = await openRowMenu(page, yuri.user.name);
            await menu.getByRole("menuitem", { name: "Pin" }).click();
            await latePatchStarted.promise;
            expect(latePatchState?.preferences.pinned).toBe(true);
            await expect(
                rowFor(page, yuri.user.name).getByRole("img", {
                    name: "Pinned",
                }),
            ).toBeVisible();
            menu = await openRowMenu(page, yuri.user.name);
            await menu.getByRole("menuitem", { name: "Delete chat" }).click();
            const deleteDialog = page.getByRole("dialog", {
                name: "Delete conversation",
            });
            await expect(deleteDialog).toBeVisible();
            await deleteDialog
                .getByRole("button", { name: "Delete", exact: true })
                .click();
            await expect(
                page.getByRole("status").filter({
                    hasText: "Conversation deleted.",
                }),
            ).toBeVisible({ timeout: 10_000 });
            await expect(rowFor(page, yuri.user.name)).toHaveCount(0);
            await expect(page).toHaveURL(/\/chat$/);
            await expect(
                page.getByRole("heading", { name: "No conversations yet" }),
            ).toBeVisible({ timeout: 10_000 });
            await expect(
                page.getByText(
                    "Start a new conversation with someone below or create a group.",
                ),
            ).toBeVisible();
            await expect(page.getByLabel("Write a message")).toHaveCount(0);
            await expect(archivedEntry).toBeVisible();
            await expect(
                page.getByRole("heading", { name: "No conversations yet" }),
            ).toBeVisible();

            releaseLatePatch.resolve();
            await latePatchDelivered.promise;
            const postLateRefresh = page.waitForResponse(
                (response) =>
                    /\/api\/rooms$/.test(response.url()) &&
                    response.request().method() === "GET",
            );
            await page.evaluate(() => {
                window.dispatchEvent(new Event("focus"));
            });
            await postLateRefresh;
            await expect(rowFor(page, yuri.user.name)).toHaveCount(0);
            await expect(page).toHaveURL(/\/chat$/);
            await expect(
                page.getByRole("heading", { name: "No conversations yet" }),
            ).toBeVisible();
            await expect(
                page.getByRole("status").filter({
                    hasText: "Conversation pinned.",
                }),
            ).toHaveCount(0);
            await expect(
                page.getByRole("status").filter({
                    hasText: "Could not update the conversation",
                }),
            ).toHaveCount(0);
            await page.unroute(targetPrefRoute);

            const leaveGroup = await apiCreateGroupRoom(xena.token, leaveName, [
                wren.user._id,
            ]);
            leaveId = leaveGroup._id;
            await page.goto(`/chat/${leaveId}`);
            await expect(page).toHaveURL(new RegExp(`/chat/${leaveId}$`));
            await expect(page.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            await expect(rowFor(page, leaveName)).toBeVisible();

            const lateLeavePatchStarted = deferred();
            const releaseLateLeavePatch = deferred();
            const lateLeavePatchDelivered = deferred();
            let lateLeaveStatus = 0;
            const leavePrefRoute = `**/api/rooms/${leaveId}/preferences`;
            await page.route(leavePrefRoute, async (route) => {
                lateLeavePatchStarted.resolve();
                await releaseLateLeavePatch.promise;
                const response = await route.fetch();
                lateLeaveStatus = response.status();
                const body = await response.body();
                await route.fulfill({ response, body });
                lateLeavePatchDelivered.resolve();
            });

            menu = await openRowMenu(page, leaveName);
            await menu.getByRole("menuitem", { name: "Pin" }).click();
            await lateLeavePatchStarted.promise;
            await expect(
                rowFor(page, leaveName).getByRole("img", {
                    name: "Pinned",
                }),
            ).toBeVisible();
            menu = await openRowMenu(page, leaveName);
            await menu.getByRole("menuitem", { name: "Leave group" }).click();
            const leaveDialog = page.getByRole("dialog", {
                name: "Leave group",
            });
            await expect(leaveDialog).toBeVisible();
            await leaveDialog
                .getByRole("button", { name: "Leave", exact: true })
                .click();
            await expect(
                page.getByRole("status").filter({
                    hasText: "You left the group.",
                }),
            ).toBeVisible({ timeout: 10_000 });
            await expect(rowFor(page, leaveName)).toHaveCount(0);
            await expect(page).toHaveURL(/\/chat$/);
            await expect(
                page.getByRole("heading", { name: "No conversations yet" }),
            ).toBeVisible({ timeout: 10_000 });
            await expect(archivedEntry).toBeVisible();
            await expect(page.getByLabel("Write a message")).toHaveCount(0);

            releaseLateLeavePatch.resolve();
            await lateLeavePatchDelivered.promise;
            expect(lateLeaveStatus).toBeGreaterThanOrEqual(400);
            const postLeaveRefresh = page.waitForResponse(
                (response) =>
                    /\/api\/rooms$/.test(response.url()) &&
                    response.request().method() === "GET",
            );
            await page.evaluate(() => {
                window.dispatchEvent(new Event("focus"));
            });
            await postLeaveRefresh;
            await expect(rowFor(page, leaveName)).toHaveCount(0);
            await expect(page).toHaveURL(/\/chat$/);
            await expect(
                page.getByRole("heading", { name: "No conversations yet" }),
            ).toBeVisible();
            await expect(
                page.getByRole("status").filter({
                    hasText: "Conversation pinned.",
                }),
            ).toHaveCount(0);
            await expect(
                page.getByRole("status").filter({
                    hasText:
                        "You don't have permission to do this.",
                }),
            ).toHaveCount(0);
            await expect(
                page.getByRole("status").filter({
                    hasText: "Could not update the conversation",
                }),
            ).toHaveCount(0);
            const wrenRoomsFinal = await apiRooms(wren.token);
            expect(
                wrenRoomsFinal.find((item) => item._id === leaveId),
            ).toBeUndefined();
            expect(
                wrenRoomsFinal.find((item) => item._id === target._id),
            ).toBeUndefined();
            expect(
                wrenRoomsFinal.find((item) => item._id === archived._id),
            ).toBeDefined();
        } finally {
            await wrenBrowser.context.close();
            await deleteDirectRoomForBoth(target._id, [wren, yuri]);
            await deleteDirectRoomForBoth(archived._id, [wren, zara]);
            if (leaveId) {
                await deleteRoomBestEffort(xena.token, leaveId);
            }
        }
    });

    test("E2E-CONV-6 existing chat and read receipts regression", async ({
        browser,
    }) => {
        test.setTimeout(120_000);
        const stamp = Date.now();
        const original = `conv6-original-${stamp}`;
        const edited = `conv6-edited-${stamp}`;
        const reply = `conv6-reply-${stamp}`;

        const sessions = await createAccountSessions(["wren", "xena"]);
        const wren = sessions.wren;
        const xena = sessions.xena;
        const room = await apiCreateDirectRoom(wren.token, xena.user._id);

        const a = await openNewContextPage(browser);
        const b = await openNewContextPage(browser);
        const aPage = a.page;
        const bPage = b.page;
        const aFrames = { client: [] as string[], server: [] as string[] };
        const bFrames = { client: [] as string[], server: [] as string[] };
        let readPosts = 0;

        try {
            await captureSocketFrames(aPage, aFrames);
            await captureSocketFrames(bPage, bFrames);
            bPage.on("request", (request) => {
                if (
                    request.method() === "POST" &&
                    new URL(request.url()).pathname ===
                        `/api/rooms/${room._id}/read`
                ) {
                    readPosts += 1;
                }
            });

            await login(aPage, wren.user.email, E2E_PASSWORD);
            await aPage.goto(`/chat/${room._id}`);
            await expect(aPage.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });

            await login(bPage, xena.user.email, E2E_PASSWORD);
            await bPage.goto("/friends");
            await expect(
                bPage.getByRole("heading", { level: 1, name: "Friends" }),
            ).toBeVisible({ timeout: 10_000 });
            readPosts = 0;

            await aPage.getByLabel("Write a message").fill(original);
            await aPage
                .getByRole("button", { name: "Send message" })
                .click();

            let messageId = "";
            await expect
                .poll(async () => {
                    const data = await apiRoomMessages(wren.token, room._id);
                    const match = data.messages.find(
                        (message) => message.content === original,
                    );
                    messageId = match?._id ?? "";
                    return messageId;
                })
                .not.toBe("");
            await expectUnreadBadgeOnRail(bPage, 1);

            await bPage.goto(`/chat/${room._id}`);
            await expect(bPage.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            await expect(
                bPage
                    .getByLabel("Conversation messages")
                    .getByText(original, { exact: true }),
            ).toBeVisible({ timeout: 10_000 });
            await expect(messageBubble(aPage, original)).toContainText(
                "Read",
                { timeout: 10_000 },
            );

            await expect.poll(() => readPosts).toBe(1);
            await expect
                .poll(() =>
                    bFrames.client.some(
                        (frame) =>
                            frame.includes('"read_messages"') &&
                            frame.includes(messageId),
                    ),
                )
                .toBe(true);
            await expect
                .poll(() =>
                    aFrames.server.some(
                        (frame) =>
                            frame.includes('"messages_read"') &&
                            frame.includes(messageId),
                    ),
                )
                .toBe(true);
            expect(
                bFrames.client.filter(
                    (frame) =>
                        frame.includes('"read_messages"') &&
                        frame.includes(messageId),
                ),
            ).toHaveLength(1);

            const persisted = await apiRoomMessages(wren.token, room._id);
            const persistedMessage = persisted.messages.find(
                (message) => message._id === messageId,
            );
            expect(persistedMessage?.readBy?.map(String)).toContain(
                xena.user._id,
            );
            const readDetails = await apiRequest<{
                readDetails: Array<{
                    userId: string;
                    name: string;
                    sessionId: string;
                    readAt: string;
                }>;
            }>(wren.token, "GET", `/messages/${messageId}/read-details`);
            expect(
                readDetails.readDetails.some(
                    (detail) =>
                        detail.userId === xena.user._id &&
                        detail.name === xena.user.name &&
                        Boolean(detail.sessionId) &&
                        Boolean(detail.readAt),
                ),
            ).toBe(true);
            await expect(
                rowFor(bPage, wren.user.name).locator("time"),
            ).toBeVisible();

            const replyBubbleOnB = messageBubble(bPage, original);
            await replyBubbleOnB.hover();
            await replyBubbleOnB
                .getByRole("button", { name: "Reply", exact: true })
                .click();
            await expect(bPage.getByText("Replying to Wren E2E")).toBeVisible();
            await bPage.getByLabel("Write a message").fill(reply);
            await bPage
                .getByRole("button", { name: "Send message" })
                .click();

            const replyOnA = messageBubble(aPage, reply);
            await expect(replyOnA).toBeVisible({ timeout: 10_000 });
            await expect(replyOnA).toContainText(original);
            await expect(replyOnA).toContainText(wren.user.name);
            await expect(messageBubble(bPage, reply)).toBeVisible();
            await expect(rowFor(aPage, xena.user.name)).toContainText(reply);
            await expect(rowFor(bPage, wren.user.name)).toContainText(reply);
            await expect(
                rowFor(aPage, xena.user.name).locator("time"),
            ).toHaveText(/\d{1,2}:\d{2}/);

            const ownBubbleOnA = messageBubble(aPage, original);
            await ownBubbleOnA.hover();
            await ownBubbleOnA
                .getByRole("button", { name: "Edit message", exact: true })
                .click();
            const editInput = aPage.locator('input[name="editContent"]');
            await expect(editInput).toBeVisible();
            await editInput.fill(edited);
            await editInput.press("Enter");
            await expect(messageBubble(aPage, edited)).toContainText(
                "(edited)",
                { timeout: 10_000 },
            );
            await expect(messageBubble(bPage, edited)).toContainText(
                "(edited)",
                { timeout: 10_000 },
            );
            await expect
                .poll(async () => {
                    const data = await apiRoomMessages(wren.token, room._id);
                    const match = data.messages.find(
                        (message) => message._id === messageId,
                    );
                    return match
                        ? `${match.content}|${Boolean(match.edited)}`
                        : "";
                })
                .toBe(`${edited}|true`);

            const replyBubbleOnBForDelete = messageBubble(bPage, reply);
            await replyBubbleOnBForDelete.hover();
            await replyBubbleOnBForDelete
                .getByRole("button", { name: "Delete message", exact: true })
                .click();
            const deleteDialog = bPage.getByRole("dialog", {
                name: "Delete message",
            });
            await expect(deleteDialog).toBeVisible();
            await deleteDialog
                .getByRole("button", { name: "For everyone", exact: true })
                .click();
            await expect(
                aPage.getByLabel("Conversation messages").getByText(reply, {
                    exact: true,
                }),
            ).toHaveCount(0, { timeout: 10_000 });
            await expect(
                bPage.getByLabel("Conversation messages").getByText(reply, {
                    exact: true,
                }),
            ).toHaveCount(0);
            await expect(rowFor(aPage, xena.user.name)).toContainText(edited);
            await expect(rowFor(bPage, wren.user.name)).toContainText(edited);
            await expect.poll(() => readPosts).toBe(1);
        } finally {
            await a.context.close();
            await b.context.close();
            await deleteDirectRoomForBoth(room._id, [wren, xena]);
        }
    });

    test("E2E-CONV-9 mute mention and active-hidden notification matrix", async ({
        browser,
    }) => {
        test.setTimeout(180_000);
        const stamp = Date.now();
        const groupName = `Conv9 Group ${stamp}`;
        const mentionOne = `conv9-mention-one-${stamp}`;
        const mentionOneContent = `@Xena E2E ${mentionOne}`;
        const mentionMuted = `conv9-mention-muted-${stamp}`;
        const mentionMutedContent = `@Xena E2E ${mentionMuted}`;
        const genericMuted = `conv9-generic-muted-${stamp}`;
        const genericActive = `conv9-generic-active-${stamp}`;
        const mentionActive = `conv9-mention-active-${stamp}`;
        const mentionActiveContent = `@Xena E2E ${mentionActive}`;
        const genericHidden = `conv9-generic-hidden-${stamp}`;
        const mentionHidden = `conv9-mention-hidden-${stamp}`;
        const mentionHiddenContent = `@Xena E2E ${mentionHidden}`;
        const navFirst = `conv9-nav-first-${stamp}`;
        const navSecond = `conv9-nav-second-${stamp}`;

        const sessions = await createAccountSessions([
            "wren",
            "xena",
            "yuri",
        ]);
        const wren = sessions.wren;
        const xena = sessions.xena;
        const yuri = sessions.yuri;
        const group = await apiCreateGroupRoom(wren.token, groupName, [
            xena.user._id,
        ]);
        const anchor = await apiCreateDirectRoom(xena.token, yuri.user._id);

        const b = await openNewContextPage(browser);
        const bPage = b.page;
        const bFrames = { client: [] as string[], server: [] as string[] };

        try {
            await installNotificationSpies(bPage);
            await captureSocketFrames(bPage, bFrames);
            await login(bPage, xena.user.email, E2E_PASSWORD);
            await bPage.goto("/friends");
            await expect(
                bPage.getByRole("heading", { level: 1, name: "Friends" }),
            ).toBeVisible({ timeout: 10_000 });

            await sendMessageViaApi(wren.token, {
                roomId: group._id,
                content: mentionOneContent,
            });
            const mentionToast = bPage
                .getByRole("status")
                .filter({ hasText: mentionOne });
            await expect(mentionToast).toHaveCount(1, { timeout: 10_000 });
            await expect(mentionToast).toContainText(
                `@${wren.user.name} mentioned you`,
            );
            await expect(
                bPage.getByRole("status").filter({
                    has: bPage.getByText(wren.user.name, { exact: true }),
                }),
            ).toHaveCount(0);
            await expect
                .poll(async () => (await readSpies(bPage)).sounds)
                .toBe(1);
            expect((await readSpies(bPage)).notifications).toHaveLength(0);
            await expect(bPage).toHaveTitle("Friends | ConvoTalk");
            await expectUnreadBadgeOnRail(bPage, 1);
            await expect
                .poll(() =>
                    bFrames.server.some(
                        (frame) =>
                            frame.includes('"mention:new"') &&
                            frame.includes(mentionOne),
                    ),
                )
                .toBe(true);
            await expect
                .poll(() =>
                    bFrames.server.some(
                        (frame) =>
                            frame.includes('"conversation:message"') &&
                            frame.includes(mentionOne),
                    ),
                )
                .toBe(true);
            await expect
                .poll(async () => {
                    const rooms = await apiRequest<
                        Array<{
                            _id: string;
                            unreadCount?: number;
                            mentionUnreadCount?: number;
                        }>
                    >(xena.token, "GET", "/rooms");
                    const room = rooms.find(
                        (item) => item._id === group._id,
                    );
                    return room
                        ? `${room.unreadCount}|${room.mentionUnreadCount}`
                        : "";
                })
                .toBe("1|1");

            await bPage.goto(`/chat/${anchor._id}`);
            await expect(bPage.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            const groupRow = rowFor(bPage, groupName);
            await expect(groupRow).toBeVisible({ timeout: 10_000 });
            await expect(
                groupRow.getByText(mentionOneContent, { exact: true }),
            ).toBeVisible();
            await expect(groupRow).toContainText("1 mention");
            await expect(
                groupRow.getByRole("img", { name: "Muted" }),
            ).toHaveCount(0);
            await expectUnreadBadgeOnRail(bPage, 1);

            let menu = await openRowMenu(bPage, groupName);
            await menu
                .getByRole("menuitem", { name: "Mute", exact: true })
                .click();
            await expect(
                bPage.getByRole("status").filter({
                    hasText: "Conversation muted.",
                }),
            ).toBeVisible({ timeout: 10_000 });
            await expect(
                rowFor(bPage, groupName).getByRole("img", {
                    name: "Muted",
                }),
            ).toBeVisible();
            await expect
                .poll(async () => {
                    const rooms = await apiRooms(xena.token);
                    return rooms.find((item) => item._id === group._id)
                        ?.preferences?.muted;
                })
                .toBe(true);

            await bPage
                .getByRole("navigation", { name: "Main navigation" })
                .getByRole("link", { name: /^Friends/ })
                .click();
            await expect(bPage).toHaveURL(/\/friends$/);
            await expect(
                bPage.getByRole("heading", { level: 1, name: "Friends" }),
            ).toBeVisible({ timeout: 10_000 });
            const mutedBaseline = await readSpies(bPage);

            const framesBeforeMutedMention = bFrames.server.length;
            await sendMessageViaApi(wren.token, {
                roomId: group._id,
                content: mentionMutedContent,
            });
            await expect
                .poll(() =>
                    bFrames.server
                        .slice(framesBeforeMutedMention)
                        .some(
                            (frame) =>
                                frame.includes('"mention:new"') &&
                                frame.includes(mentionMuted),
                        ),
                )
                .toBe(true);
            await expect
                .poll(() =>
                    bFrames.server
                        .slice(framesBeforeMutedMention)
                        .some(
                            (frame) =>
                                frame.includes('"conversation:message"') &&
                                frame.includes(mentionMuted),
                        ),
                )
                .toBe(true);
            await expectUnreadBadgeOnRail(bPage, 2);
            await expect(
                bPage.getByRole("status").filter({ hasText: mentionMuted }),
            ).toHaveCount(0);
            expect(await readSpies(bPage)).toEqual(mutedBaseline);
            await expect(bPage).toHaveTitle("Friends | ConvoTalk");

            const framesBeforeMutedGeneric = bFrames.server.length;
            await sendMessageViaApi(wren.token, {
                roomId: group._id,
                content: genericMuted,
            });
            await expect
                .poll(() =>
                    bFrames.server
                        .slice(framesBeforeMutedGeneric)
                        .some(
                            (frame) =>
                                frame.includes('"conversation:message"') &&
                                frame.includes(genericMuted),
                        ),
                )
                .toBe(true);
            await expectUnreadBadgeOnRail(bPage, 3);
            await expect(
                bPage.getByRole("status").filter({ hasText: genericMuted }),
            ).toHaveCount(0);
            expect(await readSpies(bPage)).toEqual(mutedBaseline);
            await expect(bPage).toHaveTitle("Friends | ConvoTalk");

            await bPage.goto(`/chat/${anchor._id}`);
            await expect(bPage.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            const mutedRow = rowFor(bPage, groupName);
            await expect(mutedRow).toBeVisible({ timeout: 10_000 });
            await expect(
                mutedRow.getByText(genericMuted, { exact: true }),
            ).toBeVisible();
            await expect(mutedRow).toContainText("2 mentions");
            await expect(
                mutedRow.getByRole("img", { name: "Muted" }),
            ).toBeVisible();
            await expectUnreadBadgeOnRail(bPage, 3);

            menu = await openRowMenu(bPage, groupName);
            await menu
                .getByRole("menuitem", { name: "Unmute", exact: true })
                .click();
            await expect(
                bPage.getByRole("status").filter({
                    hasText: "Conversation unmuted.",
                }),
            ).toBeVisible({ timeout: 10_000 });
            await expect(
                rowFor(bPage, groupName).getByRole("img", {
                    name: "Muted",
                }),
            ).toHaveCount(0);

            await rowFor(bPage, groupName).locator("button").first().click();
            await expect(bPage).toHaveURL(
                new RegExp(`/chat/${group._id}$`),
            );
            await expect(bPage.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            await expect(
                bPage
                    .getByLabel("Conversation messages")
                    .getByText(mentionOneContent, { exact: true }),
            ).toBeVisible({ timeout: 10_000 });
            await expect(bPage).toHaveTitle(`${groupName} | ConvoTalk`);

            const activeBaseline = await readSpies(bPage);
            const framesBeforeActiveGeneric = bFrames.server.length;
            await sendMessageViaApi(wren.token, {
                roomId: group._id,
                content: genericActive,
            });
            await expect
                .poll(() =>
                    bFrames.server
                        .slice(framesBeforeActiveGeneric)
                        .some(
                            (frame) =>
                                frame.includes('"conversation:message"') &&
                                frame.includes(genericActive),
                        ),
                )
                .toBe(true);
            await expect(
                bPage
                    .getByLabel("Conversation messages")
                    .getByText(genericActive, { exact: true }),
            ).toBeVisible({ timeout: 10_000 });
            await expect(
                bPage.getByRole("status").filter({ hasText: genericActive }),
            ).toHaveCount(0);
            expect(await readSpies(bPage)).toEqual(activeBaseline);
            await expect(bPage).toHaveTitle(`${groupName} | ConvoTalk`);

            const framesBeforeActiveMention = bFrames.server.length;
            await sendMessageViaApi(wren.token, {
                roomId: group._id,
                content: mentionActiveContent,
            });
            await expect
                .poll(() =>
                    bFrames.server
                        .slice(framesBeforeActiveMention)
                        .some(
                            (frame) =>
                                frame.includes('"mention:new"') &&
                                frame.includes(mentionActive),
                        ),
                )
                .toBe(true);
            await expect(
                bPage
                    .getByLabel("Conversation messages")
                    .getByText(mentionActiveContent, { exact: true }),
            ).toBeVisible({ timeout: 10_000 });
            await expect(
                bPage.getByRole("status").filter({ hasText: mentionActive }),
            ).toHaveCount(0);
            expect(await readSpies(bPage)).toEqual(activeBaseline);
            await expect(bPage).toHaveTitle(`${groupName} | ConvoTalk`);

            await setDocumentHidden(bPage, true);
            const hiddenBaseline = await readSpies(bPage);
            const framesBeforeHiddenGeneric = bFrames.server.length;
            await sendMessageViaApi(wren.token, {
                roomId: group._id,
                content: genericHidden,
            });
            await expect
                .poll(() =>
                    bFrames.server
                        .slice(framesBeforeHiddenGeneric)
                        .some(
                            (frame) =>
                                frame.includes('"conversation:message"') &&
                                frame.includes(genericHidden),
                        ),
                )
                .toBe(true);
            await expect
                .poll(async () => (await readSpies(bPage)).sounds)
                .toBe(hiddenBaseline.sounds + 1);
            await expect
                .poll(
                    async () =>
                        (await readSpies(bPage)).notifications.length,
                )
                .toBe(hiddenBaseline.notifications.length + 1);
            const hiddenSpies = await readSpies(bPage);
            const genericNotification = hiddenSpies.notifications.at(-1);
            expect(genericNotification?.title).toBe(wren.user.name);
            expect(genericNotification?.options?.body).toBe(genericHidden);
            expect(genericNotification?.options?.tag).toBe(group._id);
            await expect(
                bPage.getByRole("status").filter({ hasText: genericHidden }),
            ).toHaveCount(0);
            await expect(bPage).toHaveTitle(`${groupName} | ConvoTalk`);

            const beforeHiddenMention = await readSpies(bPage);
            const framesBeforeHiddenMention = bFrames.server.length;
            await sendMessageViaApi(wren.token, {
                roomId: group._id,
                content: mentionHiddenContent,
            });
            await expect
                .poll(() =>
                    bFrames.server
                        .slice(framesBeforeHiddenMention)
                        .some(
                            (frame) =>
                                frame.includes('"mention:new"') &&
                                frame.includes(mentionHidden),
                        ),
                )
                .toBe(true);
            await expect
                .poll(async () => (await readSpies(bPage)).sounds)
                .toBe(beforeHiddenMention.sounds + 1);
            await expect
                .poll(
                    async () =>
                        (await readSpies(bPage)).notifications.length,
                )
                .toBe(beforeHiddenMention.notifications.length + 1);
            const hiddenMentionSpies = await readSpies(bPage);
            const mentionNotification =
                hiddenMentionSpies.notifications.at(-1);
            expect(mentionNotification?.title).toBe(
                `@${wren.user.name} mentioned you`,
            );
            expect(mentionNotification?.options?.body).toBe(
                mentionHiddenContent,
            );
            expect(mentionNotification?.options?.tag).toBe(
                `mention-${group._id}`,
            );
            await expect(
                bPage.getByRole("status").filter({ hasText: mentionHidden }),
            ).toHaveCount(0);
            await expect(bPage).toHaveTitle(`${groupName} | ConvoTalk`);
            await setDocumentHidden(bPage, false);

            const mainNav = bPage.getByRole("navigation", {
                name: "Main navigation",
            });
            for (let index = 0; index < 2; index += 1) {
                await mainNav
                    .getByRole("link", { name: /^Friends/ })
                    .click();
                await expect(bPage).toHaveURL(/\/friends$/);
                await expect(
                    bPage.getByRole("heading", {
                        level: 1,
                        name: "Friends",
                    }),
                ).toBeVisible({ timeout: 10_000 });
                await mainNav.getByRole("link", { name: /^Chat/ }).click();
                await expect(bPage).toHaveURL(/\/chat$/);
                await expect(
                    bPage.getByLabel("Write a message"),
                ).toBeVisible({ timeout: 10_000 });
            }
            await mainNav.getByRole("link", { name: /^Friends/ }).click();
            await expect(bPage).toHaveURL(/\/friends$/);
            await expect(
                bPage.getByRole("heading", { level: 1, name: "Friends" }),
            ).toBeVisible({ timeout: 10_000 });

            const navigationBaseline = await readSpies(bPage);
            await sendMessageViaApi(wren.token, {
                roomId: group._id,
                content: navFirst,
            });
            await sendMessageViaApi(wren.token, {
                roomId: group._id,
                content: navSecond,
            });
            const firstToast = bPage
                .getByRole("status")
                .filter({ hasText: navFirst });
            const secondToast = bPage
                .getByRole("status")
                .filter({ hasText: navSecond });
            await expect(firstToast).toHaveCount(1, { timeout: 10_000 });
            await expect(secondToast).toHaveCount(1, { timeout: 10_000 });
            await expect(firstToast).toContainText(wren.user.name);
            await expect(secondToast).toContainText(wren.user.name);
            await expect
                .poll(async () => (await readSpies(bPage)).sounds)
                .toBe(navigationBaseline.sounds + 2);
            expect((await readSpies(bPage)).notifications).toHaveLength(
                navigationBaseline.notifications.length,
            );
            await expect(bPage).toHaveTitle("(2) Friends | ConvoTalk");
            await expectUnreadBadgeOnRail(bPage, 2);
        } finally {
            await setDocumentHidden(bPage, false).catch(() => {});
            await b.context.close();
            await deleteRoomBestEffort(wren.token, group._id);
            await deleteDirectRoomForBoth(anchor._id, [xena, yuri]);
        }
    });

    test("E2E-CONV-9 deferred service worker suppresses generic notification after visibility change", async ({
        browser,
    }) => {
        test.setTimeout(120_000);
        const stamp = Date.now();
        const content = `conv9-deferred-visibility-${stamp}`;
        const sessions = await createAccountSessions(["wren", "xena"]);
        const wren = sessions.wren;
        const xena = sessions.xena;
        const room = await apiCreateDirectRoom(wren.token, xena.user._id);
        const deferredBrowser = await openNewContextPage(browser);
        const page = deferredBrowser.page;

        try {
            await installNotificationSpies(page, {
                deferServiceWorkerReady: true,
            });
            await login(page, xena.user.email, E2E_PASSWORD);
            await page.goto("/friends");
            await expect(
                page.getByRole("heading", { level: 1, name: "Friends" }),
            ).toBeVisible({ timeout: 10_000 });

            await setDocumentHidden(page, true);
            await sendMessageViaApi(wren.token, {
                roomId: room._id,
                content,
            });
            await expect
                .poll(
                    async () =>
                        (await readNotificationControl(page)).readyRequests,
                    { timeout: 10_000 },
                )
                .toBe(1);
            await expectDeferredNotificationPending(page);

            await setDocumentHidden(page, false);
            await flushPageTasks(page);
            await expectDeferredNotificationPending(page);

            await resolveDeferredReadyAndExpectSuppressed(page);
        } finally {
            await restoreNotificationSpies(page).catch(() => {});
            await deferredBrowser.context.close();
            await deleteDirectRoomForBoth(room._id, [wren, xena]);
        }
    });

    test("E2E-CONV-9 deferred service worker suppresses mention notification after room becomes active", async ({
        browser,
    }) => {
        test.setTimeout(120_000);
        const stamp = Date.now();
        const groupName = `Conv9 Deferred Active ${stamp}`;
        const mention = `conv9-deferred-active-mention-${stamp}`;
        const mentionContent = `@Xena E2E ${mention}`;
        const sessions = await createAccountSessions(["wren", "xena", "yuri"]);
        const wren = sessions.wren;
        const xena = sessions.xena;
        const yuri = sessions.yuri;
        const group = await apiCreateGroupRoom(wren.token, groupName, [
            xena.user._id,
        ]);
        const anchor = await apiCreateDirectRoom(xena.token, yuri.user._id);
        const deferredBrowser = await openNewContextPage(browser);
        const page = deferredBrowser.page;

        try {
            await installNotificationSpies(page, {
                deferServiceWorkerReady: true,
            });
            await login(page, xena.user.email, E2E_PASSWORD);
            await page.goto(`/chat/${anchor._id}`);
            await expect(page.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            await expect(rowFor(page, groupName)).toBeVisible({
                timeout: 10_000,
            });

            await setDocumentHidden(page, true);
            await sendMessageViaApi(wren.token, {
                roomId: group._id,
                content: mentionContent,
            });
            await expect
                .poll(
                    async () =>
                        (await readNotificationControl(page)).readyRequests,
                    { timeout: 10_000 },
                )
                .toBe(1);
            await expectDeferredNotificationPending(page);

            await rowFor(page, groupName)
                .getByRole("heading", { name: groupName })
                .click();
            await expect(page).toHaveURL(new RegExp(`/chat/${group._id}$`));
            await expect(page.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            await expect(
                page
                    .getByLabel("Conversation messages")
                    .getByText(mentionContent, { exact: true }),
            ).toBeVisible({ timeout: 10_000 });
            await flushPageTasks(page);
            await expectDeferredNotificationPending(page);

            await resolveDeferredReadyAndExpectSuppressed(page);
        } finally {
            await restoreNotificationSpies(page).catch(() => {});
            await deferredBrowser.context.close();
            await deleteRoomBestEffort(wren.token, group._id);
            await deleteDirectRoomForBoth(anchor._id, [xena, yuri]);
        }
    });

    test("E2E-CONV-9 deferred service worker suppresses notification after conversation muted", async ({
        browser,
    }) => {
        test.setTimeout(120_000);
        const stamp = Date.now();
        const groupName = `Conv9 Deferred Mute ${stamp}`;
        const content = `conv9-deferred-mute-${stamp}`;
        const sessions = await createAccountSessions(["wren", "xena", "yuri"]);
        const wren = sessions.wren;
        const xena = sessions.xena;
        const yuri = sessions.yuri;
        const group = await apiCreateGroupRoom(wren.token, groupName, [
            xena.user._id,
        ]);
        const anchor = await apiCreateDirectRoom(xena.token, yuri.user._id);
        const deferredBrowser = await openNewContextPage(browser);
        const page = deferredBrowser.page;

        try {
            await installNotificationSpies(page, {
                deferServiceWorkerReady: true,
            });
            await login(page, xena.user.email, E2E_PASSWORD);
            await page.goto(`/chat/${anchor._id}`);
            await expect(page.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            await expect(rowFor(page, groupName)).toBeVisible({
                timeout: 10_000,
            });

            await setDocumentHidden(page, true);
            await sendMessageViaApi(wren.token, {
                roomId: group._id,
                content,
            });
            await expect
                .poll(
                    async () =>
                        (await readNotificationControl(page)).readyRequests,
                    { timeout: 10_000 },
                )
                .toBe(1);
            await expectDeferredNotificationPending(page);

            const menu = await openRowMenu(page, groupName);
            await menu
                .getByRole("menuitem", { name: "Mute", exact: true })
                .click();
            await expect(
                rowFor(page, groupName).getByRole("img", { name: "Muted" }),
            ).toBeVisible({ timeout: 10_000 });
            await expect
                .poll(
                    async () => {
                        const rooms = await apiRooms(xena.token);
                        return rooms.find((item) => item._id === group._id)
                            ?.preferences?.muted;
                    },
                    { timeout: 10_000 },
                )
                .toBe(true);
            await flushPageTasks(page);
            await expectDeferredNotificationPending(page);

            await resolveDeferredReadyAndExpectSuppressed(page);
        } finally {
            await restoreNotificationSpies(page).catch(() => {});
            await deferredBrowser.context.close();
            await deleteRoomBestEffort(wren.token, group._id);
            await deleteDirectRoomForBoth(anchor._id, [xena, yuri]);
        }
    });

    test("E2E-CONV-7 archived view accessibility, locale, theme and responsive", async ({
        browser,
    }) => {
        test.setTimeout(300_000);
        const sessions = await createAccountSessions([
            "wren",
            "xena",
            "yuri",
        ]);
        const configurations: Conv7FlowConfig[] = [
            {
                viewport: { width: 1440, height: 900 },
                touch: false,
                locale: "en",
                theme: "dark",
            },
            {
                viewport: { width: 1440, height: 900 },
                touch: false,
                locale: "fr",
                theme: "light",
            },
            {
                viewport: { width: 768, height: 1024 },
                touch: true,
                locale: "en",
                theme: "dark",
            },
            {
                viewport: { width: 768, height: 1024 },
                touch: true,
                locale: "fr",
                theme: "light",
            },
            {
                viewport: { width: 390, height: 844 },
                touch: true,
                locale: "en",
                theme: "dark",
            },
            {
                viewport: { width: 390, height: 844 },
                touch: true,
                locale: "fr",
                theme: "light",
            },
        ];
        for (let index = 0; index < configurations.length; index += 1) {
            await runConv7Flow(
                browser,
                sessions,
                configurations[index],
                index,
            );
        }
    });

    test("E2E-CONV-8 two-user, auth-switch isolation and removal recovery", async ({
        browser,
    }) => {
        test.setTimeout(240_000);
        const stamp = Date.now();
        const sharedName = `Conv8 Shared ${stamp}`;
        const groupAName = `Conv8 A ${stamp}`;
        const groupBName = `Conv8 B ${stamp}`;
        const sessions = await createAccountSessions([
            "wren",
            "xena",
            "yuri",
            "zara",
        ]);
        const { wren, xena, yuri, zara } = sessions;
        const shared = await apiCreateGroupRoom(wren.token, sharedName, [
            xena.user._id,
            yuri.user._id,
        ]);
        const privateA = await apiCreateGroupRoom(
            wren.token,
            groupAName,
            [yuri.user._id],
        );
        const privateB = await apiCreateGroupRoom(
            xena.token,
            groupBName,
            [zara.user._id],
        );
        let removedId: string | null = null;
        const contexts: BrowserContext[] = [];
        let phaseBPage: Page | null = null;
        let tab2: Page | null = null;

        try {
            const a = await openNewContextPage(browser);
            const b = await openNewContextPage(browser);
            contexts.push(a.context, b.context);
            await Promise.all([
                login(a.page, wren.user.email, E2E_PASSWORD),
                login(b.page, xena.user.email, E2E_PASSWORD),
            ]);
            await a.page.goto(`/chat/${privateA._id}`);
            await b.page.goto(`/chat/${privateB._id}`);
            await expect(a.page.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            await expect(b.page.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            const aSidebar = a.page.locator(
                'aside[aria-label="Conversation list"]',
            );
            const bSidebar = b.page.locator(
                'aside[aria-label="Conversation list"]',
            );
            await expect(rowFor(a.page, sharedName)).toBeVisible();
            await expect(rowFor(a.page, groupAName)).toBeVisible();
            await expect(aSidebar.getByText(groupBName)).toHaveCount(0);
            await expect(rowFor(b.page, sharedName)).toBeVisible();
            await expect(rowFor(b.page, groupBName)).toBeVisible();
            await expect(bSidebar.getByText(groupAName)).toHaveCount(0);

            let menu = await openRowMenu(a.page, sharedName);
            await menu
                .getByRole("menuitem", { name: "Pin", exact: true })
                .click();
            await expect(
                a.page.getByRole("status").filter({
                    hasText: "Conversation pinned.",
                }),
            ).toBeVisible({ timeout: 10_000 });
            await expect(
                rowFor(a.page, sharedName).getByRole("img", {
                    name: "Pinned",
                }),
            ).toBeVisible();
            menu = await openRowMenu(a.page, sharedName);
            await menu
                .getByRole("menuitem", { name: "Mute", exact: true })
                .click();
            await expect(
                a.page.getByRole("status").filter({
                    hasText: "Conversation muted.",
                }),
            ).toBeVisible({ timeout: 10_000 });
            await expect(
                rowFor(a.page, sharedName).getByRole("img", {
                    name: "Muted",
                }),
            ).toBeVisible();
            await expect(
                rowFor(b.page, sharedName).getByRole("img", {
                    name: "Pinned",
                }),
            ).toHaveCount(0);
            await expect(
                rowFor(b.page, sharedName).getByRole("img", {
                    name: "Muted",
                }),
            ).toHaveCount(0);
            await expect
                .poll(async () => {
                    const rooms = await apiRooms(wren.token);
                    const room = rooms.find(
                        (item) => item._id === shared._id,
                    );
                    return `${room?.preferences?.pinned}|${room?.preferences?.muted}|${room?.preferences?.archived}`;
                })
                .toBe("true|true|false");
            await expect
                .poll(async () => {
                    const rooms = await apiRooms(xena.token);
                    const room = rooms.find(
                        (item) => item._id === shared._id,
                    );
                    return `${room?.preferences?.pinned}|${room?.preferences?.muted}|${room?.preferences?.archived}`;
                })
                .toBe("false|false|false");

            await sendMessageViaApi(yuri.token, {
                roomId: shared._id,
                content: `conv8-shared-1-${stamp}`,
            });
            await expect(rowFor(a.page, sharedName)).toContainText(
                "1 unread message",
                { timeout: 10_000 },
            );
            await expectUnreadBadgeOnRail(a.page, 1);
            await expect(rowFor(b.page, sharedName)).toContainText(
                "1 unread message",
                { timeout: 10_000 },
            );
            await expectUnreadBadgeOnRail(b.page, 1);
            await expect
                .poll(async () => {
                    const rooms = await apiRooms(wren.token);
                    return rooms.find((item) => item._id === shared._id)
                        ?.unreadCount;
                })
                .toBe(1);
            await expect
                .poll(async () => {
                    const rooms = await apiRooms(xena.token);
                    return rooms.find((item) => item._id === shared._id)
                        ?.unreadCount;
                })
                .toBe(1);

            await apiMarkRoomRead(wren.token, shared._id);
            await expect(rowFor(a.page, sharedName)).not.toContainText(
                "unread message",
                { timeout: 10_000 },
            );
            await expect(
                a.page
                    .getByRole("navigation", { name: "Main navigation" })
                    .getByRole("link", { name: /^Chat/ }),
            ).not.toHaveAccessibleName(/unread/i);
            await expect(rowFor(b.page, sharedName)).toContainText(
                "1 unread message",
            );

            await sendMessageViaApi(yuri.token, {
                roomId: shared._id,
                content: `conv8-shared-2-${stamp}`,
            });
            await expect(rowFor(a.page, sharedName)).toContainText(
                "1 unread message",
                { timeout: 10_000 },
            );
            await expectUnreadBadgeOnRail(a.page, 1);
            await expect(rowFor(b.page, sharedName)).toContainText(
                "2 unread messages",
                { timeout: 10_000 },
            );
            await expectUnreadBadgeOnRail(b.page, 2);
            await expect
                .poll(async () => {
                    const rooms = await apiRooms(wren.token);
                    return rooms.find((item) => item._id === shared._id)
                        ?.unreadCount;
                })
                .toBe(1);
            await expect
                .poll(async () => {
                    const rooms = await apiRooms(xena.token);
                    return rooms.find((item) => item._id === shared._id)
                        ?.unreadCount;
                })
                .toBe(2);
            await expect
                .poll(async () =>
                    (await apiRooms(xena.token)).some(
                        (item) => item._id === privateA._id,
                    ),
                )
                .toBe(false);
            await expect
                .poll(async () =>
                    (await apiRooms(wren.token)).some(
                        (item) => item._id === privateB._id,
                    ),
                )
                .toBe(false);

            await a.context.close();
            await b.context.close();

            await apiSetRoomPreferences(wren.token, shared._id, {
                pinned: false,
                muted: false,
                archived: false,
            });
            await apiSetRoomPreferences(xena.token, shared._id, {
                pinned: false,
                muted: false,
                archived: false,
            });
            await apiMarkRoomRead(wren.token, shared._id);
            await apiMarkRoomRead(xena.token, shared._id);

            const context = await browser.newContext({
                viewport: { width: 1440, height: 900 },
            });
            contexts.push(context);
            const page = await context.newPage();
            phaseBPage = page;
            const frames = {
                client: [] as string[],
                server: [] as string[],
            };
            await captureSocketFrames(page, frames);

            const aPatchStarted = deferred();
            const aPatchGate = deferred();
            const bGetHeld = deferred();
            const bGetGate = deferred();
            let holdBGet = false;
            const patchHandler = async (route: Route) => {
                const request = route.request();
                if (
                    request.method() !== "PATCH" ||
                    !request.url().includes(shared._id)
                ) {
                    await route.continue();
                    return;
                }
                aPatchStarted.resolve();
                await aPatchGate.promise;
                await route.continue();
            };
            const roomsGetHandler = async (route: Route) => {
                const request = route.request();
                if (
                    request.method() === "GET" &&
                    new URL(request.url()).pathname === "/api/rooms" &&
                    holdBGet
                ) {
                    bGetHeld.resolve();
                    await bGetGate.promise;
                }
                await route.continue();
            };
            const patchPattern = /\/api\/rooms\/[^/]+\/preferences$/;
            const roomsPattern = /\/api\/rooms$/;
            await page.route(patchPattern, patchHandler);
            await page.route(roomsPattern, roomsGetHandler);

            await login(page, wren.user.email, E2E_PASSWORD);
            await page.goto(`/chat/${privateA._id}`);
            await expect(page.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            await expect(rowFor(page, sharedName)).toBeVisible();

            const patchResponse = page.waitForResponse(
                (response) =>
                    response.request().method() === "PATCH" &&
                    response
                        .url()
                        .includes(`/api/rooms/${shared._id}/preferences`),
            );
            menu = await openRowMenu(page, sharedName);
            await menu
                .getByRole("menuitem", { name: "Archive", exact: true })
                .click();
            await aPatchStarted.promise;

            await page
                .getByRole("button", {
                    name: "Log out of your account",
                    exact: true,
                })
                .click();
            await expect(page).toHaveURL(/\/login$/);

            holdBGet = true;
            await page
                .getByLabel("Email", { exact: true })
                .fill(xena.user.email);
            await page
                .getByLabel("Password", { exact: true })
                .fill(E2E_PASSWORD);
            await page
                .getByRole("button", { name: "Log in", exact: true })
                .click();
            await expect(page).toHaveURL(/\/chat/, { timeout: 10_000 });
            await bGetHeld.promise;
            const sidebar = page.locator(
                'aside[aria-label="Conversation list"]',
            );
            const flushFrames = () =>
                page.evaluate(
                    () =>
                        new Promise<void>((resolve) => {
                            requestAnimationFrame(() =>
                                requestAnimationFrame(() => resolve()),
                            );
                        }),
                );
            await flushFrames();
            await expect(sidebar.getByRole("listitem")).toHaveCount(0);
            await expect(sidebar.getByText(groupAName)).toHaveCount(0);
            await expect(sidebar.getByText(sharedName)).toHaveCount(0);
            await expect(
                page.getByRole("status").filter({
                    hasText: "Conversation archived.",
                }),
            ).toHaveCount(0);

            bGetGate.resolve();
            await expect(rowFor(page, sharedName)).toBeVisible({
                timeout: 10_000,
            });
            await expect(rowFor(page, groupBName)).toBeVisible();
            await expect(sidebar.getByText(groupAName)).toHaveCount(0);
            await expect(
                rowFor(page, sharedName).getByRole("img", {
                    name: "Pinned",
                }),
            ).toHaveCount(0);
            await expect(
                rowFor(page, sharedName).getByRole("img", {
                    name: "Muted",
                }),
            ).toHaveCount(0);
            await expect
                .poll(async () => {
                    const rooms = await apiRooms(xena.token);
                    const room = rooms.find(
                        (item) => item._id === shared._id,
                    );
                    return `${room?.preferences?.pinned}|${room?.preferences?.muted}|${room?.preferences?.archived}`;
                })
                .toBe("false|false|false");

            aPatchGate.resolve();
            const delayedPatch = await patchResponse;
            expect(delayedPatch.status()).toBe(200);
            await expect
                .poll(async () => {
                    const rooms = await apiRooms(wren.token);
                    return rooms.find((item) => item._id === shared._id)
                        ?.preferences?.archived;
                })
                .toBe(true);
            await flushFrames();
            await expect(
                page.getByRole("status").filter({
                    hasText: "Conversation archived.",
                }),
            ).toHaveCount(0);
            await expect(rowFor(page, sharedName)).toBeVisible();
            await expect(rowFor(page, groupBName)).toBeVisible();
            await expect(sidebar.getByText(groupAName)).toHaveCount(0);
            await expect(
                rowFor(page, sharedName).getByRole("img", {
                    name: "Muted",
                }),
            ).toHaveCount(0);
            await expect(
                sidebar.getByRole("button", {
                    name: "Archived conversations: 1",
                    exact: true,
                }),
            ).toHaveCount(0);
            const bRoomsAfter = await apiRooms(xena.token);
            const bShared = bRoomsAfter.find(
                (item) => item._id === shared._id,
            );
            expect(bShared?.preferences).toMatchObject({
                pinned: false,
                muted: false,
                archived: false,
            });
            expect(bShared?.unreadCount ?? 0).toBe(0);

            await page.unroute(patchPattern, patchHandler);
            await page.unroute(roomsPattern, roomsGetHandler);

            await page
                .getByRole("button", {
                    name: "Log out of your account",
                    exact: true,
                })
                .click();
            await expect(page).toHaveURL(/\/login$/);
            await page
                .getByLabel("Email", { exact: true })
                .fill(wren.user.email);
            await page
                .getByLabel("Password", { exact: true })
                .fill(E2E_PASSWORD);
            await page
                .getByRole("button", { name: "Log in", exact: true })
                .click();
            await expect(page).toHaveURL(/\/chat/);
            await expect(rowFor(page, groupAName)).toBeVisible({
                timeout: 10_000,
            });
            await expect(sidebar.getByText(groupBName)).toHaveCount(0);
            const archivedEntry = page.getByRole("button", {
                name: "Archived conversations: 1",
                exact: true,
            });
            await expect(archivedEntry).toBeVisible();
            await archivedEntry.click();
            await expect(rowFor(page, sharedName)).toBeVisible();
            await page
                .getByRole("button", { name: "Back to chats", exact: true })
                .click();
            await expect(archivedEntry).toBeVisible();

            await page.goto(`/chat/${privateB._id}`);
            await expect(page).toHaveURL(
                new RegExp(`/chat/${privateA._id}$`),
                { timeout: 10_000 },
            );
            await expect(page.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            await expect(
                rowFor(page, groupAName).locator(
                    'button[aria-current="true"]',
                ),
            ).toHaveCount(1);

            const removed = await apiCreateDirectRoom(
                wren.token,
                yuri.user._id,
            );
            removedId = removed._id;
            await page.goto(`/chat/${removed._id}`);
            await expect(page).toHaveURL(
                new RegExp(`/chat/${removed._id}$`),
            );
            await expect(page.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            await expect(rowFor(page, yuri.user.name)).toBeVisible();

            tab2 = await context.newPage();
            await tab2.goto(`/chat/${privateA._id}`);
            await expect(tab2.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            await expect(rowFor(tab2, yuri.user.name)).toBeVisible({
                timeout: 10_000,
            });
            const tab2Menu = await openRowMenu(tab2, yuri.user.name);
            await tab2Menu
                .getByRole("menuitem", { name: "Delete chat", exact: true })
                .click();
            const deleteDialog = tab2.getByRole("dialog", {
                name: "Delete conversation",
                exact: true,
            });
            await expect(deleteDialog).toBeVisible();
            await deleteDialog
                .getByRole("button", { name: "Delete", exact: true })
                .click();
            await expect(
                tab2.getByRole("status").filter({
                    hasText: "Conversation deleted.",
                }),
            ).toBeVisible({ timeout: 10_000 });
            await expect(rowFor(tab2, yuri.user.name)).toHaveCount(0);

            await expect(page).toHaveURL(
                new RegExp(`/chat/${privateA._id}$`),
                { timeout: 10_000 },
            );
            await expect(page.getByLabel("Write a message")).toBeVisible({
                timeout: 10_000,
            });
            await expect(rowFor(page, yuri.user.name)).toHaveCount(0);
            await expect(
                rowFor(page, groupAName).locator(
                    'button[aria-current="true"]',
                ),
            ).toHaveCount(1);
            await expect
                .poll(() =>
                    frames.server.some(
                        (frame) =>
                            frame.includes('"conversation:removed"') &&
                            frame.includes(removed._id),
                    ),
                )
                .toBe(true);
            const finalRooms = await apiRooms(wren.token);
            expect(
                finalRooms.some((item) => item._id === removed._id),
            ).toBe(false);
            expect(
                finalRooms.find((item) => item._id === shared._id)
                    ?.preferences?.archived,
            ).toBe(true);
        } finally {
            if (tab2) await tab2.close().catch(() => {});
            if (phaseBPage) await phaseBPage.close().catch(() => {});
            for (const context of contexts) {
                await context.close().catch(() => {});
            }
            await deleteRoomBestEffort(wren.token, privateA._id);
            await deleteRoomBestEffort(wren.token, shared._id);
            await deleteRoomBestEffort(xena.token, privateB._id);
            if (removedId) {
                await deleteDirectRoomForBoth(removedId, [wren, yuri]);
            }
        }
    });
});
