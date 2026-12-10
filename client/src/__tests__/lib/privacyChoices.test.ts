import { describe, expect, it, afterEach } from "vitest";
import {
    getStoredDoNotSellOrShare,
    isDoNotSellOrShare,
    isGlobalPrivacyControlOn,
    setDoNotSellOrShare,
} from "../../lib/privacyChoices";

afterEach(() => {
    delete (navigator as { globalPrivacyControl?: boolean })
        .globalPrivacyControl;
});

describe("privacyChoices", () => {
    it("defaults to opt-in when nothing is stored and GPC is off", () => {
        expect(getStoredDoNotSellOrShare()).toBe(false);
        expect(isGlobalPrivacyControlOn()).toBe(false);
        expect(isDoNotSellOrShare()).toBe(false);
    });

    it("persists the opt-out in localStorage until turned off", () => {
        setDoNotSellOrShare(true);
        expect(getStoredDoNotSellOrShare()).toBe(true);
        expect(isDoNotSellOrShare()).toBe(true);

        setDoNotSellOrShare(false);
        expect(getStoredDoNotSellOrShare()).toBe(false);
        expect(isDoNotSellOrShare()).toBe(false);
    });

    it("honors the Global Privacy Control signal", () => {
        (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl =
            true;
        expect(isGlobalPrivacyControlOn()).toBe(true);
        expect(isDoNotSellOrShare()).toBe(true);
    });
});
