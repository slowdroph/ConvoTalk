export const DEFAULT_TITLE = "ConvoTalk";

let baseTitle = DEFAULT_TITLE;
let unreadCount = 0;
let badgeEnabled = true;

function applyTitle() {
    if (typeof document === "undefined") return;
    const badge =
        badgeEnabled && unreadCount > 0 ? `(${unreadCount}) ` : "";
    document.title = `${badge}${baseTitle}`;
}

export function setPageTitle(title?: string | null) {
    const trimmed = title?.trim();
    baseTitle = trimmed ? `${trimmed} | ${DEFAULT_TITLE}` : DEFAULT_TITLE;
    applyTitle();
}

export function setNotificationBadge(count: number, enabled = true) {
    unreadCount = Math.max(0, count);
    badgeEnabled = enabled;
    applyTitle();
}
