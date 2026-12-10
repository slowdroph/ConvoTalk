const DO_NOT_SELL_KEY = "convotalk:do-not-sell-share";

interface NavigatorWithGpc extends Navigator {
    globalPrivacyControl?: boolean;
}

export function isGlobalPrivacyControlOn(): boolean {
    if (typeof navigator === "undefined") return false;
    return (navigator as NavigatorWithGpc).globalPrivacyControl === true;
}

export function getStoredDoNotSellOrShare(): boolean {
    try {
        return window.localStorage.getItem(DO_NOT_SELL_KEY) === "1";
    } catch {
        return false;
    }
}

export function setDoNotSellOrShare(enabled: boolean): void {
    try {
        if (enabled) {
            window.localStorage.setItem(DO_NOT_SELL_KEY, "1");
        } else {
            window.localStorage.removeItem(DO_NOT_SELL_KEY);
        }
    } catch {
        // Storage unavailable (private mode, quota): choice falls back to GPC only.
    }
}

export function isDoNotSellOrShare(): boolean {
    return isGlobalPrivacyControlOn() || getStoredDoNotSellOrShare();
}
