import "@testing-library/jest-dom/vitest";
import { beforeEach } from "vitest";
import i18n from "../i18n";
import { clearAllCache } from "../lib/dataCache";

beforeEach(async () => {
    await i18n.changeLanguage("pt-BR");
    localStorage.clear();
    clearAllCache();
});
