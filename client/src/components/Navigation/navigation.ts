export interface NavItem {
    to: string;
    labelKey: string;
    shortLabelKey?: string;
    icon: string;
    badge?: "unread";
}

export const NAV_ITEMS: NavItem[] = [
    {
        to: "/chat",
        labelKey: "nav.chat",
        shortLabelKey: "nav.chatShort",
        icon: "M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z",
        badge: "unread",
    },
    {
        to: "/feed",
        labelKey: "nav.feed",
        shortLabelKey: "nav.feedShort",
        icon: "M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v12a2 2 0 01-2 2zM7 8h10M7 12h10M7 16h6",
    },
    {
        to: "/discover",
        labelKey: "nav.discover",
        shortLabelKey: "nav.discoverShort",
        icon: "M21 21l-4.35-4.35M17 10.5a6.5 6.5 0 11-13 0 6.5 6.5 0 0113 0z",
    },
    {
        to: "/friends",
        labelKey: "nav.friends",
        shortLabelKey: "nav.friendsShort",
        icon: "M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87m6-1.13a4 4 0 10-4-6.9M15 7a4 4 0 11-8 0 4 4 0 018 0z",
    },
    {
        to: "/profile",
        labelKey: "nav.profile",
        shortLabelKey: "nav.profileShort",
        icon: "M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z",
    },
];

export const SETTINGS_ITEM: NavItem = {
    to: "/settings",
    labelKey: "nav.settings",
    shortLabelKey: "nav.settingsShort",
    icon: "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065zM15 12a3 3 0 11-6 0 3 3 0 016 0z",
};

export const ACTIVITY_ITEM: NavItem = {
    to: "/activity",
    labelKey: "nav.activity",
    shortLabelKey: "nav.activityShort",
    icon: "M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9",
};

export const MOBILE_NAV_ITEMS: NavItem[] = NAV_ITEMS;

export function isNavItemActive(pathname: string, to: string): boolean {
    return pathname === to || pathname.startsWith(`${to}/`);
}

export function isSettingsRoute(pathname: string): boolean {
    return pathname === SETTINGS_ITEM.to || pathname.startsWith(`${SETTINGS_ITEM.to}/`);
}

export function isActivityRoute(pathname: string): boolean {
    return pathname === ACTIVITY_ITEM.to || pathname.startsWith(`${ACTIVITY_ITEM.to}/`);
}

export function formatBadgeCount(count: number): string {
    return count > 99 ? "99+" : String(count);
}
