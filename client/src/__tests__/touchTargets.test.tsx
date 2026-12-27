/// <reference types="node" />
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import InlineEditButton from "../features/profile/components/inline/InlineEditButton";
import InlineEditActions from "../features/profile/components/inline/InlineEditActions";
import DiscoverTabs from "../features/discover/components/DiscoverTabs";
import ProfileTabs from "../features/profile/components/ProfileTabs";
import Select from "../components/ui/Select";

const roots = ["src/components", "src/features", "src/pages"];

function collectSources(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        if (entry.name === "__tests__") return [];
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return collectSources(path);
        return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
    });
}

describe("touch targets", () => {
    it("does not use min-h utilities below 44px for interactive targets", () => {
        const root = resolve(process.cwd());
        const violations: string[] = [];

        for (const relative of roots) {
            for (const file of collectSources(resolve(root, relative))) {
                const content = readFileSync(file, "utf8");
                if (/\bmin-h-(?:[1-9]|10)\b/.test(content)) {
                    violations.push(file.slice(root.length + 1));
                }
            }
        }

        expect(violations).toEqual([]);
    });

    it("keeps compact inline edit controls at 44px minimum", () => {
        const { rerender } = render(
            <InlineEditButton label="Edit" onClick={vi.fn()} />,
        );
        expect(screen.getByRole("button", { name: "Edit" })).toHaveClass(
            "min-h-11",
            "min-w-11",
        );

        rerender(
            <InlineEditActions
                saving={false}
                error={null}
                onCancel={vi.fn()}
            />,
        );
        for (const button of screen.getAllByRole("button")) {
            expect(button).toHaveClass("min-h-11");
        }
    });

    it("keeps navigation tabs and select controls at 44px minimum", () => {
        render(
            <MemoryRouter>
                <DiscoverTabs />
            </MemoryRouter>,
        );
        for (const link of screen.getAllByRole("link")) {
            expect(link).toHaveClass("min-h-11");
        }

        render(
            <ProfileTabs
                active="about"
                onChange={vi.fn()}
                postCount={0}
                authoredCount={0}
                photoCount={0}
            />,
        );
        for (const tab of screen.getAllByRole("tab")) {
            expect(tab).toHaveClass("min-h-11");
        }

        render(
            <Select
                value=""
                onChange={vi.fn()}
                options={[
                    { value: "", label: "All" },
                    { value: "br", label: "Brazil" },
                ]}
                ariaLabel="Country"
            />,
        );
        expect(screen.getByLabelText("Country")).toHaveClass("min-h-11");
    });
});
