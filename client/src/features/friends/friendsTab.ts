export type FriendsTab = "friends" | "incoming" | "outgoing";

export interface ParsedFriendsTab {
    tab: FriendsTab;
    canonicalize: boolean;
}

export function parseFriendsTab(rawTab: string | null): ParsedFriendsTab {
    if (rawTab === "incoming" || rawTab === "outgoing") {
        return { tab: rawTab, canonicalize: false };
    }
    return { tab: "friends", canonicalize: rawTab !== null };
}

export function friendsTabHref(tab: FriendsTab): string {
    return tab === "friends" ? "/friends" : `/friends?tab=${tab}`;
}
