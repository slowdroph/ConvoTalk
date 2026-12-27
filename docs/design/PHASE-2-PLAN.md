# Phase 2 - Design System Consolidation & Visual Polish

**Status:** Audit and implementation plan only. No application code, tests, configuration, dependencies, `DESIGN.md`, or `docs/TOKEN-CONTRACT.md` were changed.  
**Date:** 2026-12-27  
**Baseline:** `master` at `86facb2` (`Improve accessibility and responsive UI`)  
**Scope:** ConvoTalk client design system and visual consistency, both themes, all user-facing areas.

---

## 1. Executive Summary

ConvoTalk now has a substantially better foundation than the original UI/UX audit described. Phase 0 and Phase 1 are present in the repository: the theme-safe primary-action recipes exist, hard-coded hex values are gone from TSX, authentication follows the theme, modals share a focus-trapping lifecycle, page titles are set, and audited authenticated routes meet the 44 px touch-target requirement.

The remaining problems are not a missing visual direction. They are **enforcement and consolidation gaps**:

1. **The color contract is not yet the actual color system.** Application code still contains **2,369 raw Tailwind palette references** across six prefix groups, led by **854 `noir-*`**, **479 `emerald-*`/`green-*`**, and **690 `slate-*`/`zinc-*`**. Light mode still depends on remapping Tailwind palette names wholesale (`index.css:190-249`). This is already producing real defects: in light mode, Settings' primary save action measures **2.42:1**, active Settings tabs **1.56:1**, and success messages **1.84:1**.
2. **The brand typography is not wired to the utility names the code uses.** All public marketing pages and Settings apply `font-sans`, which resolves to the operating-system sans stack rather than Hanken Grotesk. The loaded and preloaded Geist font has **zero** `font-geist` usages; metadata uses 58 `font-mono` occurrences that resolve to Tailwind's default mono stack. This is a direct contradiction of the "Vibrant Noir Chat" typography identity.
3. **Shared primitives exist but are not adopted consistently.** `Modal`/`Dialog` adoption is good (10 `Modal`, 5 `Dialog`, 9 `ConfirmDialog` usages), but `Button` is used only **7 times in 3 files** versus **267 native `<button>` elements**, and `TextField` is used only in authentication (8 times) versus 39 native inputs. Much of the repeated styling is now expressed as copy-pasted recipes rather than shared components.
4. **Critical mobile auth targets were missed by Phase 1's scope.** At 390 px, Login has **10 of 12** interactive elements below 44 px: auth tabs are 36 px high, inputs 42 px, and inline links 16 px. The Phase 1 touch-target spec does not include auth routes.
5. **Typography density remains below the documented floor.** There are **218 occurrences of 9-11 px text utilities** (77 at 10 px, 139 at 11 px, 2 at 9 px), including the app's 10 px rail/bottom-nav labels. Heading sizes are not documented or governed: in-app page titles are mostly 24 px, Settings is 20 px on mobile, auth headings range from 18 px to 48 px, and public heroes are 60 px.
6. **Documentation is now the weakest artifact, not the strongest.** `DESIGN.md` still describes a neutral `#0F0F10` palette, white-on-green buttons, a 260 px sidebar, 8 px controls, and no light theme; none of those match the current contract or implementation. `docs/TOKEN-CONTRACT.md` is more accurate but incomplete for success, warning, information, presence, and identity roles.
7. **Repeated visual details drift.** Message bubbles change radius and corner treatment between themes; presence dots use at least four sizes (8, 10, 12, 14 px); card shells are duplicated verbatim 12 times; empty/error/loading states use different containers, headings, spacing, and retry styles; and 209 inline SVGs coexist with a separate `Icon` set of 69 usages.

### Recommended approach

Proceed in small, independently verifiable steps, in this order:

1. **Decisions and documentation reconciliation** (authority, semantic roles, type mapping, radius/elevation policy).
2. **Token and font foundation** (`index.css` + tests; no broad component migration).
3. **Critical light-theme remediation and guard expansion** (Settings/Chat menu contrast).
4. **Shared primitives/recipes** (`Button`, field styles/`TextField`, card/state/presence recipes) without mass migration.
5. **Pilot on Discover + Friends** (representative cards, presence, primary/secondary actions, chips, states).
6. **Area waves:** Groups + Feed -> Profile -> Settings + Auth -> Chat -> Public marketing + application shell/cleanup.
7. **Final removal of palette remaps/unused tokens and final documentation pass**, only after raw palette usage reaches zero.

This order keeps high-risk color and typography changes behind decisions and pilots, avoids rewriting the same classes twice, and leaves Chat and the final palette-remap removal until the patterns have already proven themselves.

**Highest-risk workstream:** the color migration in Chat combined with removing the Tailwind palette remaps in `index.css`. Chat has the largest and most stateful set of raw color classes, and the remap removal is only safe after every consumer is migrated. Font wiring is the second-highest risk because it changes text metrics globally.

**Decisions required before implementation are listed in Section 11.7.** The most important are semantic state role names/values, the Hanken/Geist utility mapping, canonical bubble/card radii, and the intended scope of `Button`/form primitive adoption.

---

## 2. Current Baseline and Git State

### 2.1 Repository state (verified)

| Check | Result |
|---|---|
| Branch | `master`, tracking `origin/master` |
| HEAD | `86facb2 Improve accessibility and responsive UI` |
| Previous commit | `3e868e8 Improve theme-aware color contrast` (Phase 0) |
| Working tree | Clean; no staged or unstaged changes |
| Project structure | `client/`, `server/`, `shared/`, `docs/`; client design system lives under `client/src` |
| Local services | Client on `127.0.0.1:5173`, API on `:3001` (`NODE_ENV=production`, MongoDB `ok`), MongoDB on `:27017` |

`git status --short --branch` reported only `## master...origin/master`. `git diff --stat` and `git diff --cached --stat` were empty. Note: the repository `.gitignore` ignores `docs` (line 44), so this newly created plan is intentionally present on disk but will not appear in `git status` unless it is force-added or the ignore policy is changed; no ignore rules were modified in Plan Mode.

### 2.2 Phase 0 and Phase 1 work confirmed present

- **Phase 0 (`3e868e8`)**: semantic primary/action/gradient/focus/bubble tokens in `client/src/index.css`; `client/src/components/ui/buttonStyles.ts`; `docs/TOKEN-CONTRACT.md`; token contrast tests in `client/src/__tests__/tokens.test.ts`; primary-pair guard in `client/src/__tests__/primaryPairs.test.ts`; browser contrast spec in `client/e2e/specs/theme-contrast.spec.ts`.
- **Phase 1 (`86facb2`)**: `Modal` and `useModalDialog`/`modalManager` (`client/src/components/ui/Modal.tsx`, `client/src/hooks/useModalDialog.ts`, `client/src/lib/modalManager.ts`); shared `TextField` (`client/src/components/ui/TextField.tsx`); themed auth layout/styles; page titles via `usePageTitle`; `Home/Navbar.tsx` is no longer imported (only `Marketing/SiteNavbar.tsx` is active); 44 px targets in the audited app routes; skip link in `AppLayout`; focus, hex-color and touch-target tests; E2E specs for tablet chat and touch targets.
- **Tests/guards present:** `client/src/__tests__/hexColors.test.ts`, `focusStyles.test.ts`, `touchTargets.test.tsx`, `components/TextField.test.tsx`, `components/Dialog.test.tsx`, `components/ThemeToggle.test.tsx`; `client/e2e/specs/chat-tablet.spec.ts`, `touch-targets.spec.ts`, `theme-contrast.spec.ts`.

### 2.3 Baseline caveats

- The Phase 1 head improved the shell and audited routes, but left **auth touch targets**, **raw palette utilities**, **legacy tokens**, **font wiring**, and **documentation** outside its effective scope.
- Existing screenshots under `docs/design/screenshots/` predate Phase 1 in part. They were used only as historical visual context; current findings were verified against source and live computed styles.
- `client/src/index.css` is 613 lines and still contains both semantic roles and compatibility/palette layers. It is the executable source of truth today, but not yet a clean contract.

---

## 3. Methodology and Limitations

### 3.1 Static analysis

- **Scope:** `client/src/**/*.{ts,tsx,css}`, excluding `client/src/__tests__`, `*.test.*`, `client/dist`, `client/coverage`, `client/node_modules`, `server`, `shared`, and generated screenshots/logs. Counts of utility colors and typography include only TS/TSX source; `index.css` was analyzed separately as token declarations and literals.
- **Counting method:** each occurrence of a palette-prefixed utility (for example `text-emerald-400`, `dark:bg-noir-surface`, `shadow-emerald-500/20`) is one occurrence. Prefix groups are disjoint; the six-group total (2,369) is the sum of occurrences, not a count of files or CSS declarations.
- **Component counts:** opening JSX tags (`<button`, `<Button`, `<input`, `<textarea`, `<select`, `<TextField`, `<Modal`, `<Dialog`, `<ConfirmDialog`, `<svg`, `<Icon`) in production TSX, not imports alone. Imported shared recipes are reported separately where relevant.
- **Token analysis:** parsed `@theme` and `html[data-theme="light"]` blocks in `index.css`; compared declarations, overrides, duplicate values, and usage classes/`var()` references across source.
- **Reproducibility:** key searches are plain `rg` expressions such as `\bnoir-[a-z0-9-]+`, `\b(?:emerald|green)-[a-z0-9-]+`, `text-\[(?:9|10|11)px\]`, `\[[^\]]*(?:rgba?|hsla?)\([^\]]*\]`, `<button\b`, `<Button\b`, `font-sans`, `font-mono`, `font-geist`, `rounded-(?:lg|xl|2xl)`; the measurements below were produced from those scans, not copied from the historical audit.

### 3.2 Live browser inspection

- Used the running local client (`:5173`) and API (`:3001`) with the provided test account credentials. Browsing was read-only apart from logging in; no messages, requests, profile changes, uploads, calls, or destructive confirmations were submitted.
- Inspected computed styles, DOM structure, screen sizes, overflow, touch-target boxes, tiny-text nodes, and font families in Chromium at **390x844** and **1440x900**; sampled **768/1024** behavior through existing source/E2E coverage and the responsive rules. Tested both `dark` and `light` via the existing `convo-talk-theme` storage key.
- Routes sampled live: `/chat`, `/feed`, `/discover`, `/discover/groups`, `/friends`, `/profile`, `/settings`, `/`, `/features`, `/how-it-works`, `/login`, `/login?mode=register`, `/forgot-password`. Auth was measured in an isolated browser context.
- Locale changed between sessions (English and pt-BR); quoted labels in this plan use source English keys or the measured English page.

### 3.3 Skills consulted

Read from the installed repository skills:

- **`frontend-design`** - distinctiveness/brand restraint; used to separate identity-defining choices from generic defaults and to avoid "polish" as novelty.
- **`ui-ux-pro-max`** - touch targets, type floor, semantic token usage, dark/light contrast principles.
- **`web-design-guidelines`** - focus replacement, text truncation/min-w-0, empty states, motion/reduced-motion checks.
- **`emil-design-eng`** - motion hygiene and intentional animation only where inconsistencies were found; no animation library is proposed.
- **`learn-taste`** - rule ownership and "a check beats a sentence"; shaped the recommendation to encode enforceable guards alongside documentation.

Animation-vocabulary/choreograph/fix-layout-shift were not forced into the audit because no broad animation or layout-shift workstream was evidenced. `learn-taste` is installed as a repository skill (`disable-model-invocation: true`); it was read directly and not invoked to write rules.

### 3.4 Limitations

- No automated test suite, production build, or Lighthouse run was executed in Plan Mode; existing test files were read, not run. Statements about test coverage distinguish "spec exists" from "verified by execution."
- Calls, email/verification delivery, real-time incoming states, uploads, moderation flows, and some less common dialogs were not exercised live. Findings for those are code-derived where cited.
- Some authenticated live navigation sessions were invalidated by the running stack and redirected to login; those routes were sampled again after re-authentication or left to source/E2E evidence. Profile at 1440 px was not captured live after the session drop; its source and existing screenshot were reviewed.
- No new screenshot files were produced; only this planning document was created. The browser automation's own ignored `.playwright-mcp` logs may be refreshed by the tool, but no repository source or artifact was intentionally created except this document.
- Values are measured on the current Windows Chromium environment; font fallback measurements should be rechecked on the target OS/browser matrix during implementation.

---

## 4. Quantitative Findings

### 4.1 Color system usage (production TS/TSX; excluding tests)

| Family | Current occurrences | Files | Historical audit observation |
|---|---:|---:|---|
| `noir-*` | **854** | 78 | 1,217; reduced, still the largest family |
| `emerald-*` / `green-*` | **479** (468 + 11) | 68 | 878 emerald; nearly halved, still the second-largest family |
| `slate-*` / `zinc-*` | **690** (631 + 59) | 80 | Not separately totaled in the historical report |
| `red-*` / `rose-*` | **276** (268 + 8) | 64 | Raw semantic/danger palette remains |
| `amber-*` / `yellow-*` / `orange-*` | **64** (48 + 15 + 1) | 17 | Warning/status colors remain raw |
| Other hues (`blue`, `purple`, `pink`, `indigo`, `teal`, ...) | **6** | 2 | Concentrated in generated avatar identity colors |
| Hard-coded hex in TSX | **0** | 0 | 62 in the historical audit; now blocked by `hexColors.test.ts` |
| Hard-coded `rgb`/`rgba`/`hsl` in TSX | **26** arbitrary utilities | 7 | Mostly marketing glow shadows; not caught by the hex-only guard |
| Inline `style` colors | **0** | 0 | No color-bearing inline style blocks found |
| CSS color literals outside custom-property declarations | **13 lines** | `index.css` only | Scrollbars, chat pattern, glass hover border |

**Raw palette total:** `854 + 479 + 690 + 276 + 64 + 6 = 2,369` occurrences. This is a count of palette utility references, not unique colors or a claim that every one is wrong: several encode identity, success, warning, presence, or decoration. Classification is required before migration.

`color-mix()` is used only in token-aware auth decoration (`index.css:591-612`); it is not a raw-color problem.

### 4.2 Distribution by area

Area classification is path-based; "Shell/Nav" covers navigation/layout files, "Shared UI" covers `components/ui`, and "Other" covers providers/hooks/contexts/misc components not assigned to a feature area. `nInput` counts native inputs + textareas + selects. `TextField` counts JSX uses.

| Area | Code files | `noir-*` | `emerald/green-*` | `slate/zinc-*` | `red/rose-*` | `amber/yellow-*` | Native `<button>` | Native input-ish | `<TextField>` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Chat (+ Sidebar) | 27 | 200 | 106 | 158 | 77 | 23 | 84 | 11 | 0 |
| Feed | 21 | 126 | 97 | 120 | 35 | 6 | 34 | 5 | 0 |
| Profile | 16 | 110 | 61 | 104 | 33 | 4 | 24 | 3 | 0 |
| Discover | 12 | 68 | 56 | 62 | 4 | 2 | 15 | 1 | 0 |
| Groups | 13 | 71 | 44 | 66 | 10 | 0 | 24 | 6 | 0 |
| Friends | 6 | 25 | 21 | 22 | 6 | 0 | 10 | 0 | 0 |
| Settings | 9 | 109 | 33 | 3 | 52 | 10 | 15 | 7 | 0 |
| Auth | 14 | 0 | 0 | 0 | 8 | 13 | 12 | 1 | 8 |
| Public marketing/legal | 17 | 0 | 2 | 0 | 3 | 1 | 18 | 3 | 0 |
| Shared UI | 26 | 9 | 11 | 33 | 17 | 3 | 7 | 7 | 0 |
| Shell/Nav/Layout | 5 | 12 | 10 | 13 | 4 | 0 | 1 | 0 | 0 |
| AI | 8 | 16 | 3 | 11 | 7 | 0 | 8 | 0 | 0 |
| Other | 83 | 108 | 35 | 98 | 20 | 2 | 15 | 1 | 0 |
| **Total** | **257** | **854** | **479** | **690** | **276** | **64** | **267** | **45** | **8** |

Notable pattern: Settings has almost no `slate/zinc` (3) but heavy `noir` and `red` usage and dark-only shade accents; Auth is the only area with zero `noir`/`emerald` and is the only `TextField` consumer.

### 4.3 Shared-component and duplication counts

| Metric | Current measurement |
|---|---:|
| Native `<button>` elements | **267** in 100 files |
| `<Button>` component uses | **7** in 3 files (`ConfirmDialog` 3, `ExportDialog` 2, `DeleteAccountModal` 2) |
| Files importing `ui/Button` | 2 (`ExportDialog`, `DeleteAccountModal`; `ConfirmDialog` imports through its own file) |
| Files importing `ui/buttonStyles` | **47** (mostly `primaryActionClasses`/`focusRingClasses`) |
| Native inputs / textareas / selects | **39 / 6 / 0** (39 inputs in 26 files) |
| Custom `<Select>` uses | 9 in 6 files |
| `<TextField>` uses | **8** in 4 files (all auth) |
| `<Modal>` / `<Dialog>` / `<ConfirmDialog>` uses | 10 / 5 / 9 |
| Literal `role="dialog"` outside `Modal` | 1 (`ImageLightbox`; Sidebar drawer sets the role dynamically through `useModalDialog`) |
| `<Avatar>` / `<Tooltip>` uses | 41 / 18 |
| Inline `<svg>` elements | **209** in 79 files |
| Shared `<Icon>` uses | **69** in 13 files (mostly marketing) |
| Exact repeated card shell (`rounded-2xl border border-slate-200 bg-white p-5`) | **12** in 12 files |
| White card + `dark:bg-noir-surface` pattern | **47** in 28 files |
| Repeated `min-h-11 w-full` input/control pattern | **43** in 29 files |
| Repeated full focus-visible outline trio | **75** in 34 files |
| `rounded-lg` / `rounded-xl` / `rounded-2xl` | **214** / **218** / **85** occurrences |
| Loading markers (`animate-spin`/`animate-pulse`/Skeleton) | 110 in 55 files |
| Empty-state markers | 35 in 24 files |
| Error/retry markers | 30 in 16 files |

### 4.4 Typography counts

| Utility / family | Occurrences | Files |
|---|---:|---:|
| `text-xs` | 390 | 95 |
| `text-sm` | 247 | 98 |
| `text-base` | 64 | 40 |
| `text-lg` | 57 | 19 |
| `text-xl` | 35 | 21 |
| `text-2xl` | 22 | 17 |
| `text-3xl` | 14 | 12 |
| `text-4xl` | 11 | 8 |
| `text-5xl` | 4 | 4 |
| `text-6xl` | 5 | 5 |
| All `text-[Npx]` | 262 | 68 |
| - `text-[9px]` | 2 | 2 |
| - `text-[10px]` | 77 | 29 |
| - `text-[11px]` | 139 | 57 |
| `font-sans` | 12 | 7 |
| `font-mono` | 58 | 27 |
| `font-hanken` | 6 | 4 |
| `font-geist` | **0** | 0 |
| `font-medium` / `font-semibold` / `font-bold` | 198 / 180 / 139 | - |
| `truncate` / `line-clamp-*` / `min-w-0` | 86 / 3 / 81 | - |
| `tabular-nums` / `text-balance` / `text-pretty` | 2 / 0 / 3 | - |

### 4.5 Token declarations and coverage

| Metric | Current measurement |
|---|---:|
| Color tokens declared in `@theme` (dark) | **69** |
| Color declarations in `html[data-theme="light"]` | **87** |
| Light overrides for palette names not declared in `@theme` (Tailwind defaults being remapped) | **38** |
| Dark tokens with no light override | **20** |
| Declared dark tokens with zero detected usage | **19** |
| Dark duplicate value groups | 9 (e.g. `background`/`surface`/`surface-dim`; `primary`/`primary-gradient-to`/`accent-gradient-from`/`primary-fixed-dim`) |
| Light duplicate value groups | 14 |

Examples of dark-only tokens still used: `primary-container` (24 uses), `error` (9), `error-container` (4), `primary-fixed` (1), `secondary-container` (1), `on-accent` (7). `error` is not overridden in light mode: `#ffb4ab` on light `#f8fafc` is **1.62:1**, and text using `text-error` exists in Terms/Preview/Home/Features. The contract currently lists neither the state roles nor all of these dark-only tokens.

### 4.6 Live measurements (representative, verified)

| Measurement | Result |
|---|---|
| Settings light, "Save changes" button | text `rgb(248,250,252)` on `rgb(16,185,129)` = **2.42:1**; computed font 12 px |
| Settings light, active tab | `rgb(52,211,153)` on `rgb(226,232,240)` = **1.56:1**; 12 px |
| Settings light, success text `emerald-400` | `#34d399` on `#f8fafc` = **1.84:1** |
| Settings light, warning `amber-300` / `amber-200` | `#fcd34d` on `#f8fafc` approx. **1.38:1** |
| Settings 1440 computed H1 font | system sans (`-apple-system`, ...), not Hanken Grotesk; H1 24 px |
| Public `/`, `/features`, `/how-it-works` H1 | 60 px at 1440, 36 px at 390; computed family system sans (`-apple-system`, ...) |
| Auth mobile 390, Login | 10 / 12 interactive elements below 44 px: tabs 36 px, inputs 42 px, links 16 px |
| Auth mobile 390, Forgot password | 5 / 7 interactive elements below 44 px |
| Auth mobile 390, Register step 1 | 10 / 12 interactive elements below 44 px |
| Audited authenticated mobile routes | 0 small targets found on `/feed`, `/discover`, `/discover/groups`, `/friends`, `/settings`; existing E2E spec covers `/discover`, `/friends`, `/profile`, `/settings` |
| Tiny text at 390/1440 | 6-13 tiny elements per authenticated page (mostly bottom-nav labels at 10 px and metadata), 39 on Home at 1440 |
| Horizontal overflow | No horizontal overflow observed on sampled authenticated/public routes at 390 or 1440 |
| Fonts on Settings/marketing | `body` reports Hanken via `body`, but page content under `font-sans` computes to system sans; body/app pages without that wrapper compute Hanken |

---

## 5. Design Documentation Reconciliation (2A)

### 5.1 What the documents currently say

`DESIGN.md` mixes a useful brand statement with token YAML and prose that describe an older product. `docs/TOKEN-CONTRACT.md` is the only document that accurately captures the Phase 0 primary-action and light-theme rules, but it is scoped to colors and is itself narrower than the implementation.

| Topic | `DESIGN.md` current claim | Actual implementation / contract | Assessment |
|---|---|---|---|
| Palette | YAML: green-tinted `#0e150e` family. Prose: neutral `#0F0F10`, `#1E1F22`, `#2B2D31`, `#383A40`, `#949BA4` (`DESIGN.md:4-50, 113-117`) | `index.css` semantic tokens use the green-tinted dark values; application components also use `noir-*` values `#0b0f0d`-`#1b2620` | Contradictory within `DESIGN.md`; two dark neutral families coexist |
| Light theme | Not mentioned anywhere | `html[data-theme="light"]` defines 87 color declarations (`index.css:151-250`); official support is tested | Missing/outdated |
| Primary button | "Solid green background with white bold text" (`DESIGN.md:160-163`) | `primaryActionClasses` = `bg-primary text-on-primary`; token tests require 4.5:1 at default/hover/active (`buttonStyles.ts:4-5`, `tokens.test.ts:101-140`) | `DESIGN.md` describes a retired, failing pair |
| Secondary/ghost buttons | Solid dark grey / green text (`DESIGN.md:161-163`) | `Button.tsx:19-28` uses raw `zinc`/`slate`/`noir`; most actions use hand-written classes or recipes | Not representable by current doc; `Button` docs would be premature |
| Outgoing bubble | Primary green with white text, or deep green (`DESIGN.md:170-172`) | `bubble-out-*` tokens: dark `#04220f`-`#072b14` gradient with `#eaf4ee`; light `#d1fae5` with `#0f172a` (`index.css:50-54,179-183`, `MessageBubble.tsx:306-309,382-386`) | Doc outdated; code already tokenized |
| Typography | 7 styles, 11-24 px; Geist for utility metadata, Hanken for content (`DESIGN.md:51-88,119-128`) | 262 arbitrary px sizes; 218 occurrences at 9-11 px; `font-geist` unused; public/Settings use system sans because of `font-sans` | Not operational: font family and scale are disconnected |
| Radius | YAML names/values: `sm .25rem`, `DEFAULT .5rem`, `md .75rem`, `lg 1rem`, `xl 1.5rem`; prose controls 8 px, bubbles 12 px (`DESIGN.md:89-95,149-156`) | Tailwind classes: `rounded-lg` 8 px, `rounded-xl` 12 px, `rounded-2xl` 16 px used 214/218/85 times; controls/cards/dialogs mix them | Names do not map to Tailwind scale; roles not defined |
| Spacing/layout | 4 px grid, `sidebar-width: 260px`, fixed left sidebar, three-pane desktop (`DESIGN.md:96-102,130-137`) | Chat: 76 px rail + 340-420 px conversation sidebar + fluid chat; below `lg` single-pane drawer with bottom nav; Settings has its own subnav; content pages vary | Only `/chat` is three-pane; values outdated |
| Elevation | "No traditional shadows"; tonal layering only (`DESIGN.md:139-147`) | Cards use `shadow-sm`; Settings uses `shadow-xl`; dialogs `shadow-2xl`; marketing uses arbitrary glow shadows; light/dark both carry shadows | Contradiction needs an explicit elevation policy |
| Component states | Buttons/inputs prose only; no loading/disabled/error/focus spec | Focus is global + recipe; loading/disabled states are hand-written; empty/error states diverge | Incomplete |
| Motion | Absent | Many keyframes/infinite animations; `.theme-transition *` global transition; global reduced-motion override (`index.css:310-470`) | Missing guidance and one known blunt rule |
| Accessibility | Absent | `TOKEN-CONTRACT.md` records contrast rules; tests cover selected pairs | Visual doc should point to a stable contract, not duplicate it |

### 5.2 Documentation authority decision

Recommend this ownership:

1. **`DESIGN.md` is authoritative for stable design decisions:** brand identity ("Vibrant Noir Chat"), typography roles and usage rules, layout archetypes, shape/elevation policy, component principles, motion principles, accessibility expectations, and do/don't guidance. It should not duplicate exact token hex tables or per-route pixel values that drift.
2. **`docs/TOKEN-CONTRACT.md` is authoritative for the semantic color contract:** role names, dark/light mapping, contrast requirements, and allowed exceptions (for example identity colors and decorative illustration roles). Extend it with success, warning, information, danger, presence, identity, and soft/selected-action roles.
3. **`client/src/index.css` is the only executable source of literal color values.** Tests parse it; documentation links to the role contract rather than maintaining a second hex table.
4. `DESIGN.md` should say "Before building or changing UI, read DESIGN.md and the token contract" in its opening section (or `AGENTS.md` should point to it). The existing `AGENTS.md` is the right place for that pointer.

### 5.3 Required reconciliation edits (Phase 2 implementation, not now)

- Rewrite `DESIGN.md` **Colors** with the green-tinted palette and link to `TOKEN-CONTRACT.md`; delete the neutral obsidian values and the white-on-green primary instruction.
- Replace the YAML palette with a short role table or an explicit reference to the contract; remove unused `secondary`, `tertiary`, `*-fixed`, and `inverse-*` roles unless a real consumer is found.
- Add a **Themes** section: dark is canonical, light is supported, components must consume semantic roles, and palette-name remapping is not part of the contract.
- Rewrite **Typography** around roles (display, page title, section heading, body, label, metadata) and the Hanken/Geist split; state the minimum functional size and allowed uppercase micro-label size.
- Rewrite **Layout** as archetypes: chat shell (rail + list + thread, single-pane below `lg`), content pages (Discover/Feed/Friends/Profile), Settings (app shell + subnav), auth split/form, and public marketing/legal. Do not document every max-width.
- Replace **Shapes/Elevation** with the chosen radius roles and a short rule: tonal surfaces and borders for in-page hierarchy; shadows reserved for overlays/raised states, with explicit light-theme exception if retained.
- Add concise **Component**, **Motion**, **Accessibility**, and **Iconography** sections. Keep each short; point to tests where a rule is enforceable. Avoid documenting unstable implementation details (exact Tailwind class strings, page-specific column widths, arbitrary mock layout).
- Remove the orphaned `client/src/components/Home/Navbar.tsx` from the component inventory and repository (Section 9); do not document it.

### 5.4 Status of historical `UI-UX-AUDIT.md` findings

The historical report remains useful as an evidence index, but must not be re-run blindly. Current status:

| Historical finding | Current status | Evidence |
|---|---|---|
| A11Y-01 primary CTA contrast | **Partially resolved** - recipes fixed most paths; Settings save buttons still fail in light mode | `buttonStyles.ts`; `PasswordForm.tsx:204`, `ProfileForm.tsx:195`; Section 6.3 |
| A11Y-02 light primary text contrast | **Resolved** - light `primary` is `#065f46`; tokens test enforces it | `index.css:167`, `tokens.test.ts:197-201`, marketing tokens |
| A11Y-03 auth ignores theme / placeholder | **Resolved** for theme and placeholder contrast; auth touch targets remain unresolved | `AuthTheme.test.tsx`, `TextField.tsx`, live light auth; DS-04 |
| A11Y-04 modal traps/inert/scroll lock | **Resolved** for shared `Modal`/`Dialog` consumers; one custom lightbox remains intentionally separate | `modalManager.ts`, `Modal.tsx`, `Dialog.tsx`; 10 `Modal` + 5 `Dialog` uses |
| A11Y-05 / RSP-03 touch targets | **Partially resolved** - app routes pass; auth pages still fail and are outside the E2E spec | `touch-targets.spec.ts:81`; live auth 10/12 below 44 px |
| A11Y-06 call overlay as dialog | **Resolved** in code - `CallModal` uses fullscreen `Modal` | `CallModal.tsx:5,164,467`; not live-called |
| A11Y-07 theme switch name | **Resolved** - `aria-labelledby`/`aria-describedby` | `ThemeToggle.tsx:47-48` |
| A11Y-08 blank page titles | **Resolved** - `usePageTitle` used by all six authenticated routes; titles observed | `usePageTitle`; `ChatPage.tsx:277`, `FeedPage.tsx:24`, etc. |
| A11Y-09 tiny text | **Unresolved** - counts remain essentially unchanged | 218 occurrences at 9-11 px; Section 8 |
| A11Y-10 focus-visible | **Largely resolved** - global base focus + 255 `focus-visible` occurrences in 38 files; 40 `focus:outline-none` usages are mostly paired with a replacement | `index.css:125-144`; `focusStyles.test.ts`; remaining repetitive input recipes |
| A11Y-11 reduced motion | **Partially unresolved** - blunt 0.01 ms override; smooth scroll remains | `index.css:146-149,462-470`; Section 10 DS-15 |
| A11Y-12 skip link | **Partially resolved** - app shell has one; public pages do not | `AppLayout.tsx:27-32`; no public skip link found |
| VIS-01/02/03 docs + token families | **Unresolved / core of Phase 2** | Sections 5-6 |
| VIS-04 hard-coded hex in TSX | **Resolved** for hex; rgba/rgb glow values remain | `hexColors.test.ts`; 26 arbitrary `rgba()` utilities |
| VIS-05 Button adoption | **Partially resolved** - primary recipe adopted in 47 files; `Button` still 7 uses | Section 7 |
| VIS-06 duplicate navbars / settings shell | **Partially resolved** - one active marketing navbar; orphan `Home/Navbar.tsx` remains; Settings still has rail + subnav | Active imports use `SiteNavbar`; `Home/Navbar.tsx` unimported |
| VIS-07 type scale/hierarchy | **Unresolved** | Section 8 |
| VIS-08 icon drift | **Unresolved** | 209 inline SVGs vs 69 `Icon` uses |
| VIS-09 global theme transition | **Unresolved** | `index.css:398-408`, `ThemeProvider.tsx:38-43` |
| UX-02, UX-03, UX-04, UX-05, UX-07, UX-08, UX-09, UX-10, UX-11, UX-12 | **Open product/UX work; deferred** | See Section 15; not design-system blockers |
| A11Y-13 dropdown keyboard/mock input | Out of Phase 2 scope unless a migrated component touches it; do not re-audit broadly | Deferred |

---

## 6. Color-System Audit (2B)

### 6.1 Four color systems currently coexist

1. **Semantic roles** (`primary`, `on-primary`, `surface-container-*`, `on-surface*`, `outline*`, `focus-ring`, `bubble-out-*`) in `index.css:27-88`. These are the intended contract and are contrast-tested for selected pairs.
2. **Legacy `noir-*` tokens** (`noir-base`, `noir-surface`, `noir-surface-alt`, `noir-card`, `noir-border`, `noir-border-light`, `noir-text-muted`, `noir-text-bright`) in `index.css:90-97`, remapped to light values at `index.css:237-244`. They are a second neutral ramp: for example dark `noir-base` is `#0b0f0d` while semantic `background` is `#0e150e`.
3. **Raw Tailwind palette utilities** (`emerald-*`, `green-*`, `slate-*`, `zinc-*`, `red-*`, `amber-*`, `yellow-*`, etc.). In light mode, 38 palette names are overridden (`index.css:190-235`) so a class named `zinc-800` renders white. This coupling is implicit and fragile.
4. **Literal colors outside the token system**: 26 arbitrary `rgba()` utilities in 7 marketing/shared files and 13 CSS literal lines (scrollbars, chat pattern, glass hover border). The hex-only guard does not catch these.

### 6.2 Classification of current palette usage

Do not replace by prefix. Classify by intent first:

| Current use | Examples | Correct target | Notes |
|---|---|---|---|
| App/page surfaces and neutral text/borders | `bg-noir-base`, `bg-noir-card`, `border-noir-border`, `text-noir-text-muted`, `bg-white dark:bg-noir-surface`, `text-slate-900 dark:text-noir-text-bright` | `background`, `surface-container-*`, `on-surface`, `on-surface-variant`, `outline`, `outline-variant` | Remove duplicated light/dark pairs after migration; do not preserve `noir` as a second semantic ramp |
| Primary actions and selected/active affordances | `primaryActionClasses`, active nav `text-emerald-700 dark:text-emerald-400`, selected tabs/chips `bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400` | Existing `primary`/`on-primary`/`primary-hover` for solid actions; new `primary-soft`/`primary-border` or equivalent for tinted selected surfaces | `text-emerald-700 dark:text-emerald-400` is usually a *primary text/selected* role, not a raw green |
| Success states | Success banners in Settings, verified email marker, success icons | New `success`, `success-surface`, `success-border` (contrast-tested in both themes) | Do not use bright `emerald-400` as text on light surfaces |
| Warning states | Pending email banner, notification permission warning | New `warning`, `warning-surface`, `warning-border` | `amber-300`/`amber-200` currently fail light contrast |
| Danger/destructive states | Delete/leave/remove confirmations, validation errors | Existing `danger` alias/`error` contract or a single danger role; keep one naming scheme | Raw `red-*` is mostly paired today; `Button` danger uses `bg-red-600 text-on-accent` |
| Presence | Online dots in room list, cards, profile, feed, header | New `presence-online` (and offline/away if needed) plus a shared size/border recipe | Presence is not the same signal as primary action or success message |
| Message states | Outgoing bubble, pending opacity, failed state, delivery/read | Existing `bubble-out-*`; add explicit failed/read roles only where they currently use raw red/green | `bubble-out` is already tokenized in `MessageBubble.tsx`; do not churn it unnecessarily |
| Identity / generated content | `Avatar.tsx` eight-color fallback palette, flag/illustration colors | A documented identity palette (`identity-1..8` or equivalent) with tested on-colors | Preserve variety; do not flatten avatars to primary green |
| Information / AI accent | AI sparkle/assistant accents | New `info` role only if a real information state exists; otherwise document as decorative illustration exception | Avoid inventing roles without consumers |
| Data visualization | No chart implementation found in scope | No new chart tokens in Phase 2 | Future initiative |

### 6.3 Verified light-theme contrast defects (P0)

The root cause is that raw palette utilities are being remapped in light mode, while some dark-theme-only shades are not remapped at all. Affected files and lines:

- **Settings save actions**: `client/src/components/Settings/PasswordForm.tsx:204` and `ProfileForm.tsx:195` use `bg-emerald-500 ... text-zinc-950 ... hover:bg-emerald-400`. In light mode `emerald-500` becomes `#10b981` and `zinc-950` becomes `#f8fafc`: **2.42:1** on 12 px semibold text. The `primaryPairs.test.ts` guard only matches `bg-emerald-600 ... text-white`, so this pair is not caught.
- **Settings success messages**: `PasswordForm.tsx:60-63`, `ProfileForm.tsx:90-93` use `text-emerald-400` with no light variant. Light `emerald-400` is `#34d399`: **1.84:1** on `#f8fafc`; `ProfileForm.tsx:142` uses the same for "verified" at 11 px.
- **Settings warning messages**: `ProfileForm.tsx:77-83`, `NotificationSettings.tsx:182-183` use `text-amber-300`/`text-amber-200`; these stay pale yellow in light mode: approx. **1.38:1** on light surfaces.
- **Settings active tab and breadcrumb**: `SettingsPage.tsx:144-151,227,267` use `text-emerald-400` for the active state with no light variant: **1.56:1** on the light active card.
- **Settings session/success accents**: `SessionManager.tsx:130,155,163` use `text-emerald-400` on light `noir-surface-alt`; same failure mode.
- **Chat header menu and suggestions**: `ChatHeaderActions.tsx:121,149,213-214,237,243,257,271,294` and `SuggestedUsers.tsx:69,89,224-232,250` use `text-emerald-300`/`text-emerald-400` and `hover:text-emerald-300` without light variants. On light surfaces these evaluate at roughly 1.2-1.8:1 on hover/active states. They are not primary actions, but they are interactive labels and therefore fail normal-text contrast.
- **Existing `error` role**: `index.css:80-83` declares `--color-error: #ffb4ab` but the light block never overrides it. `text-error` is used in `TermsPage.tsx:41`, `PreviewChat.tsx:245,329,374`, `HomePage.tsx:908`, `FeaturesPage.tsx:365`: **1.62:1** on light `#f8fafc`.

These are not aesthetic preferences. They break the "both themes are officially supported" requirement and the Phase 0 contract.

### 6.4 Missing semantic roles and token hygiene

- **Missing roles:** `TOKEN-CONTRACT.md:15-53` has no success, warning, information, presence, identity, selected-surface, or soft-primary roles. Components therefore overload `emerald`/`amber`/`red` for action, status, presence, identity, and decoration.
- **Unused dark tokens (19):** `surface-dim`, `surface-variant`, `primary-fixed-dim`, `on-primary-container`, `on-primary-fixed`, `on-primary-fixed-variant`, `inverse-primary`, `inverse-on-surface`, `inverse-surface`, `on-background`, `secondary`, `on-secondary`, `secondary-container`, `on-secondary-container`, `on-error`, `on-error-container`, `tertiary`, `on-tertiary`, `tertiary-container`, `on-tertiary-container`. Most are Material leftovers. Remove them unless Phase 2 finds a concrete consumer.
- **Dark-only tokens with consumers (6):** `primary-container`, `error`, `error-container`, `primary-fixed`, `secondary-container`, `on-accent`. Each needs an explicit light value or a documented dark/illustration-only exception.
- **Duplicate values:** dark has 9 duplicate value groups; light has 14. Some are intentional aliases (gradient stops, bubble roles), but others indicate accidental duplication (`background`/`surface`/`surface-dim`; `on-surface`/`on-background`/`inverse-surface`; `noir-base` with many light palette names). Consolidate while keeping role names meaningful.
- **Avatar identity:** `Avatar.tsx:1-18` uses eight raw hues with white `text-on-accent`. White contrast is below 4.5 for green (`3.30` dark / `3.77` light), orange (`3.56`), and teal (`3.74`), and only `green-600` is remapped in light. Preserve the identity palette, but define tested on-colors and token names.
- **CSS literals:** `index.css:284-308` (scrollbar colors), `446-460` (chat background pattern), `571-573` (glass hover border) bypass theming and duplicate color knowledge.

### 6.5 Enforcement gaps

- `hexColors.test.ts` scans only `src/components`, `src/features`, `src/pages`, `src/layouts` for hex; it does not catch `rgb()/rgba()/hsl()` or inline JS color objects, and it cannot see utility palette names.
- `primaryPairs.test.ts:18-28` retires only three patterns (`bg-emerald-600` + white, literal `#00a84b` + white, `bg-primary-container` + white). It misses `bg-emerald-500 ... text-zinc-950`, dark-only `text-emerald-300/400`, `amber-*` warnings, and raw palette pairs in non-button components.
- `theme-contrast.spec.ts` covers marketing CTAs, light legal headings, auth, and the Friends "Message" CTA (`:196-211`). It does not open Settings forms/success/warning states or Chat's header menu.
- Result: Phase 0 tests pass while visible light-theme failures remain. Phase 2 should prefer **behavioral contrast tests on representative states** plus a **classified, narrow static guard**, not a blanket ban with no exceptions.

### 6.6 Color migration strategy

1. Add the approved semantic roles and their light values first (Section 11, Phase 2.1).
2. Migrate **Settings/Chat critical states** immediately after role approval so the P0 defect does not wait for the full migration (Phase 2.2).
3. Pilot classification and replacement in Discover/Friends cards and actions (Phase 2.4), where primary, presence, identity, card, chip, and empty/error states all appear.
4. Migrate remaining areas in waves. For each class, record whether it meant primary, success, warning, danger, presence, identity, or decoration before replacing it.
5. Keep the `noir-*` and Tailwind palette remaps intact until the last consumer is migrated. Removing remaps early would silently break unmigrated screens; removing them is the final cleanup, not the first step.
6. Encode the outcome: no raw palette utility outside the token contract, no palette-name remaps in the light block, no color literals outside `@theme`/theme blocks, with an explicit allowlist for the documented identity/illustration exceptions.

---

## 7. Shared-Component Audit (2C)

### 7.1 Primitive-by-primitive assessment

| Primitive | Current state and evidence | Decision | Phase 2 action |
|---|---|---|---|
| **Button** | `Button.tsx` has 6 variants and 44 px min height, but only 7 uses in 3 files. `buttonStyles.ts` primary/focus recipes are imported by 47 files and used in 16 native-button blocks. `Button` has no size/loading/icon-only/full-width props; secondary/ghost/outline variants still rely on raw `zinc`/`slate`/`noir` (`Button.tsx:16-28`). | **Existing component needs new variants/sizes**; do not mass-replace native buttons with the current API. Keep truly custom icon/menu/press-and-hold controls local. | Harden `Button` with semantic variants and sizes after tokens; pilot standard form/action buttons in Settings/Auth and Discover/Friends. Keep `buttonStyles` recipes for custom native controls until they fit the component. |
| **Text field** | `TextField` is 4 auth files / 8 uses. It inherits auth-specific `authFieldClasses` and `authLabelClasses` (`TextField.tsx:2,44,59`), with `py-2.5` + `text-sm` producing a 42 px control. Native inputs: 39 in 26 files, textareas: 6; 43 occurrences of repeated `min-h-11 w-full` classes; 29 occurrences of near-identical input recipes. | **Existing component needs generalization + shared field recipes.** Do not force into search bars, message editor, comboboxes, or custom pickers that need bespoke structure. | Extract `fieldStyles`/recipe module (input, label, hint, error, disabled, focus, 44 px height) and have `TextField` consume it. Pilot Settings/Profile forms, then search/filter inputs. Keep `Select`, `CityCombobox`, `LanguageSelector`, emoji/slash inputs local. |
| **Card / surface** | 12 exact `rounded-2xl border border-slate-200 bg-white p-5 shadow-sm` shells; 47 white-card + `dark:bg-noir-surface` patterns. Used consistently by Discover/Friends/Groups/Feed/Profile, but padding, radius, hover elevation, and shadow vary (`p-4`/`p-5`/`p-6`, `shadow-sm`/`shadow-xl`). | **A shared recipe (and possibly a thin `Card` component) is justified** for repeated content cards; not for message bubbles, marketing mockups, or distinctive illustration cards. | Start with a `cardSurfaceClasses`/`Card` recipe with semantic tokens; pilot DiscoverUserCard, FriendCard, PublicGroupCard. Defer a component wrapper until at least two states/props are genuinely shared. |
| **Modal / Dialog** | Phase 1 is successful: `Modal` centralizes portal/backdrop/focus trap/inert/scroll lock; 10 `Modal`, 5 `Dialog`, 9 `ConfirmDialog` uses; only custom `role="dialog"` left is `ImageLightbox` (which already has focus trapping). | **Keep existing implementation; do not repeat Phase 1 work.** | Only verify new/migrated surfaces use `Modal`; no new overlay primitive. Do not rewrite ImageLightbox just for uniformity. |
| **Badge / chip / label** | 28 pill/chip-like rounded patterns in 23 files; 44 uppercase tracking labels in 22 files; colors and sizes vary (e.g. `text-[10px]` status badges, 12/13 px chips, online pills). No shared Badge/Chip component. | **Shared recipe/primitive likely justified, but define after token roles exist.** Badges mix state, identity, count, and filter-chip semantics. | Add a small `Badge`/chip recipe after semantic state/identity roles; pilot filter chips (Discover/Groups/Feed) and status badges. Do not unify count badges and large filter chips into one component if their behavior differs. |
| **Presence indicator** | At least four sizes: 8 px (`MessageList.tsx:316`), 10 px (`ProfileAboutCard.tsx:80`), 12 px (`FriendCard.tsx:64`, `DiscoverUserCard.tsx:64`, `RoomList.tsx:115`), 14 px (`FeedProfileCard.tsx:63`). Borders alternate `border-white`/`dark:border-noir-surface`; some use `bg-green-500` (`UserSearch.tsx:171`). | **New small primitive/recipe justified** because it repeats across areas and carries a semantic state. | Add `PresenceDot` or a single size/variant recipe (`presence-online/offline`, ring matches parent surface) and adopt in cards/room list/profile. |
| **Empty/error/loading states** | 110 loading, 35 empty, 30 retry markers. Discover/Groups use `rounded-2xl border-slate-200 bg-white p-8`, `h2` titles 14 px, emerald-tinted retry; Feed error uses same shell but a neutral `rounded-lg` retry and no `role="alert"`; Feed empty uses dashed border and `p-10` with `<p>` titles; Friends builds separate empty nodes. | **Shared lightweight state primitives/recipes justified** for layout and semantics; preserve custom copy/illustrations. | Add `EmptyState`/`ErrorState` (and optionally `LoadingState`) with title, description, optional icon/action, `role=status/alert`, consistent spacing; pilot Feed/Discover/Groups. Do not flatten product-specific helpful content. |
| **Icon** | 209 inline SVGs in 79 files vs 69 `Icon` uses in 13 files. Inline icons are mostly 24-viewBox stroke 1.5-2.5; `Icon` is Material-style 960-viewBox filled/outline (`Icon.tsx:20-30`). Some symbols are raw emoji (`✨`). | **Existing `Icon` set is not a drop-in visual replacement.** Do not bulk-convert; decide one functional icon language. | Keep brand/illustration SVGs local. For functional UI icons, choose either the existing `Icon` set or a stroke-based set and document stroke/size rules; migrate pilot navigation/settings/action buttons. Do not do both. |
| **Avatar** | Used broadly (41 uses/28 files) and works as a primitive, but its generated palette is raw hues and fails white-text contrast for 3/8 hues (`Avatar.tsx:1-18,54-58`). | **Existing component needs tokenized identity colors**, not replacement. | Add documented identity tokens with contrast-tested on-colors; keep deterministic name hash. |

### 7.2 Native elements that should remain local

Do not migrate solely to increase adoption metrics:

- Chat message actions, reaction pills, touch long-press menus, icon-only header controls, mention/slash autocomplete rows, and emoji picker items need custom positioning, keyboard semantics, or gesture behavior.
- Search/filter inputs with inline icons, clear buttons, debounce, or combobox behavior remain local unless `TextField` gains the exact required anatomy.
- `Select`, `CityCombobox`, and `LanguageSelector` are custom interactive primitives with their own keyboard/positioning behavior; keep them separate and only align their visual tokens.
- Marketing illustration/preview controls (pricing/demo mock controls, chat mock elements) can stay local or be non-interactive by design; do not force them into application `Button` if their visual role is illustrative.
- Message bubbles are not cards and should not adopt the content-card recipe.

### 7.3 Shared-component acceptance rule

A migration is justified when it reduces an observed inconsistency without reducing semantics, keyboard behavior, or layout flexibility. Every adopted primitive must preserve the native element or established accessible role, pass the 44 px/focus checks, and have a behavior test. If a local implementation does not create a solved duplicate, leave it local and record why.

---

## 8. Typography and Visual Hierarchy Audit (2D)

### 8.1 Font family wiring is broken (P1)

- `@font-face` declares Hanken Grotesk and Geist and both files are preloaded (`index.css:3-23`, `client/index.html`). `@theme` defines `--font-hanken` and `--font-geist` (`index.css:110-111`) and manual `.font-hanken`/`.font-geist` classes (`index.css:252-258`).
- `body` uses Hanken (`index.css:261-263`), but `font-sans` is never mapped to Hanken. Tailwind therefore emits its default system sans stack for `font-sans`.
- `font-sans` is applied at the root of Settings (`SettingsPage.tsx:177`), Home (`HomePage.tsx:99`), Features (`FeaturesPage.tsx:88`), Security (`SecurityPage.tsx:44`), Architecture (`ArchitecturePage.tsx:63`), How It Works (`HowItWorksPage.tsx:61`), and in Feed `PostCard.tsx:205-228` for metadata. Live computed H1s on public pages and Settings report `-apple-system`/system sans, not Hanken.
- `font-geist` is used **zero** times. Fifty-eight `font-mono` usages in 27 files resolve to Tailwind's default mono stack, not Geist. Examples: `AppFooter.tsx:30`, `SettingsPage.tsx:239`, `FeedProfileCard.tsx:86,114,122`, `ProfileSidebar.tsx:361`, `PostCard.tsx:202`, `ChatHeaderActions.tsx:257`.
- Result: the product's two-font identity is present in CSS assets and documentation but absent on the most brand-visible pages (marketing, Settings) and in utility metadata. This is both a visual identity defect and a documentation/implementation contradiction.

**Recommendation:** Map `font-sans` to Hanken Grotesk in `@theme`; define an explicit `font-geist` role for labels/metadata and migrate metadata where Geist is intended; keep `font-mono` only for genuinely monospaced data or retire it where Geist is the design choice. Remove root `font-sans` overrides once the alias is correct. Do not introduce a third family or a new font dependency.

### 8.2 Documented scale is not the implemented scale

`DESIGN.md` documents only 7 roles (headline-lg/md, body-lg/sm, label-md/sm, headline-lg-mobile) at 11-24 px. Actual headings:

| Area | H1 / page title in source | Computed / notes |
|---|---|---|
| Public marketing | `text-4xl sm:text-6xl` (`HomePage.tsx:131`, `FeaturesPage.tsx:112`, `HowItWorksPage.tsx:85`, etc.) | 36 px mobile / 60 px desktop, weight 800; not documented |
| Public legal | `text-2xl md:text-3xl` (`LegalLayout.tsx:199`) | 24/30 px; only legal uses `text-primary` |
| Auth login/forgot | `text-3xl ... sm:text-4xl lg:text-5xl` (`LoginPage.tsx:43`, `ForgotPasswordPage.tsx:109`) | 30/36/48 px |
| Auth reset | `text-2xl sm:text-3xl` (`ResetPasswordPage.tsx:110-112`) | 24/30 px |
| Auth verify/confirm | `text-lg` (`VerifyEmailPage.tsx:57,82,118`, `ConfirmEmailChangePage.tsx:51,76,111,145`) | 18 px; visibly a different hierarchy from login/reset |
| Settings | `text-xl sm:text-2xl` (`SettingsPage.tsx:316`) | 20 px mobile / 24 px desktop; also system sans |
| Discover / Feed / Friends | `text-2xl` (`DiscoverPage.tsx:79`, `FeedPage.tsx:135`, `FriendsPage.tsx:224`) | 24 px, weight 700 |
| NotFound / ErrorBoundary | 30 px / 20 px | Different treatment from app pages |

The problem is not that 60 px marketing headings or 18 px verification headings exist; it is that **no documented scale assigns them a role**. Section titles also vary (`text-sm`, `text-base`, `text-lg`), and metadata is mostly 10-12 px. Without roles, future changes drift further.

**Recommendation:** Document a compact role scale rather than per-page sizes: display/marketing, auth hero, app page title, section title, body, label, metadata/micro-label. Align app page titles to one size across Discover/Feed/Friends/Profile/Settings; allow auth verification states a smaller status title if their content hierarchy justifies it, but document the exception. Use `text-balance` for marketing/public display headings and preserve `min-w-0`/truncation rules.

### 8.3 Functional text floor and dense-interface legibility

- 218 occurrences of 9-11 px utilities remain: 77 `text-[10px]`, 139 `text-[11px]`, 2 `text-[9px]`; plus 390 `text-xs` (12 px).
- App shell labels are 10 px in both desktop rail and mobile bottom nav (`AppRail.tsx:56,119`, `AppBottomNav.tsx:56`), with six mobile destinations competing at 390 px. Settings category labels are 10 px uppercase (`SettingsPage.tsx:280,290,300`). Discover card metadata uses 11 px (`DiscoverUserCard.tsx:88,110,116,124`), and many dialogs/footers use 10-11 px.
- In dense areas, 11 px metadata with muted tokens can still pass contrast but is at the edge for older users and high-DPI phones. `TextField` hints/errors are 11 px (`TextField.tsx:66,74`). The historical audit's A11Y-09 remains unresolved; current counts are not materially improved.
- Good existing controls: 86 `truncate` uses, 81 `min-w-0` uses, 3 `line-clamp` uses, 4 `break-words`; these reduce overflow but do not replace a size floor.

**Recommendation:** Define a minimum: no functional text below 12 px; reserve 11 px/600 uppercase Geist `label-sm` for short non-essential section labels only if contrast-tested; remove 9-10 px entirely. Raise bottom-nav/rail labels to 11-12 px, Settings category labels to 11-12 px, hints/errors to at least 12 px. Do not globally upsize body text by novelty; target only sizes below the floor and verify wrapping in pt-BR/es/fr.

### 8.4 Other typography observations

- Weights are concentrated in 500/600/700 (198/180/139); display uses 800 (13). This is coherent enough; document rather than change.
- `tracking` appears 106 times across 48 files and `uppercase` 50 times across 25. Uppercase is heavily used for labels/eyebrows; limit to true labels and avoid uppercase body content.
- `tabular-nums` is used only twice despite numeric metadata/stats (`FeedProfileCard`, counters). Apply to stat rows/timestamps only where alignment matters; do not add globally.
- `font-sans` and `font-mono` overrides in `PostCard.tsx:202-228` are especially inconsistent: a metadata row declares `font-mono` and then forces most children back to `font-sans`, defeating both roles. Simplify to the chosen metadata family.
- `FeedProfileCard.tsx:69` renders the user name as an `h2` inside a left aside that precedes the page's `h1` in DOM order (`FeedPage.tsx:130-141`). Visually acceptable as a sidebar card title, but semantically odd; use a lower-level heading or non-heading label when touching Feed in Phase 2.5.

---

## 9. Feature-by-Feature Visual Findings (2E)

This section separates verified consistency/usability issues from subjective aesthetic notes. Prior audit product/UX items remain in Section 15 unless they directly create a visual-system inconsistency.

### 9.1 Chat and conversations

- **Verified defect - theme-dependent bubble shape:** outgoing and deleted bubbles use base `rounded-lg` (8 px) and then `dark:rounded-2xl dark:rounded-tr-sm` (`MessageBubble.tsx:306-309,382-386`). Light mode therefore has a different silhouette (and no small top-right corner) than dark mode. Incoming bubbles use `rounded-lg`/`rounded-bl-none` in both themes. Choose one shape across themes and document it.
- **Verified defect - light-mode menu interaction contrast:** `ChatHeaderActions.tsx:121,149,213-214,237,243,257,271,294` uses dark-only `emerald-300/400` hover/active colors; `SuggestedUsers.tsx:69,89,224-232,250` uses dark-only green shades. In light mode these hover/selected labels are pale on light surfaces (approx. 1.2-1.8:1). This is covered by DS-01 but should be fixed with Chat's tokens rather than a one-off.
- **Consistency - presence dots:** room list/header use 12 px (`RoomList.tsx:115`), header maybe 12 px (`ChatHeader.tsx:131`), message list uses 8 px (`MessageList.tsx:316-334`). Unify with `PresenceDot`.
- **Strengths to preserve:** composer/send button uses `primaryActionClasses` and 44 px; message bubbles already consume `bubble-out-*`; mobile composer collapses tools; active room row uses primary tint. Do not redesign these.
- **Deferred product items:** conversation row actions, search shortcut label (`⌘K` still hardcoded in `Sidebar.tsx:199`), empty-room copy, and notification/mention inbox are product/UX work, not Phase 2.

### 9.2 Feed

- **Strengths:** card grammar matches Discover/Friends; primary Publish uses the shared action recipe (`FeedComposer.tsx:471`); empty state copy is helpful; loading uses skeletons.
- **Verified inconsistencies:** error state uses a neutral, smaller retry with no `role="alert"` (`FeedList.tsx:107-122`); empty state uses `border-dashed p-10` and `<p>` title (`FeedList.tsx:139-148`), while Discover/Groups use `border-solid p-8` and `h2` (`DiscoverResults.tsx:183-207`, `PublicGroupResults.tsx:177-201`). These are visually and semantically different for the same "empty/error" concept.
- **Hierarchy:** `FeedProfileCard` H2 precedes the page H1 in DOM (Section 8.4); metadata row overrides font family twice (`PostCard.tsx:202-228`); many 10-11 px badges/labels remain.
- **Aesthetic note (not a defect):** hover translate on every card is repeated across Feed/Discover/Friends; keep unless motion audit shows performance issues. Do not add new decorative motion.

### 9.3 Discover and Discover Groups

- **Strengths:** consistent page header, filter card, result cards, tabs, and 44 px mobile targets (verified live); cards and actions use the primary recipe or clearly paired tint styles; empty/error states are coherent inside the area.
- **Verified inconsistencies:** compared with Feed, empty/error container markup differs (Section 9.2); presence indicator is 12 px here vs 10 px on Profile and 14 px on Feed profile card; chips use 11 px text (`DiscoverUserCard.tsx:110,116,124`) below the proposed floor.
- **Identity/token issue:** Discovery and Friendship actions are a mix of `emerald-700/50` light tints, dark emerald, and semantic primary. They are good candidates for the new `primary-soft`/`primary-border` roles and the pilot migration.
- **Historical product issue (deferred):** "Add friend" as dominant card action vs "Chat" (UX-08) is a hierarchy/product decision; do not change it as part of token cleanup.

### 9.4 Friends

- **Strengths:** FriendCard and DiscoverUserCard share essentially the same card shell and layout; touch targets are now 44 px; tabs and empty states are usable.
- **Verified inconsistencies:** same card shell duplication as Discover; same state-container divergence; presence size 12 px; empty tab nodes differ from Feed/Discover pattern. The area is the best partner for the Discover pilot because the card code is nearly identical.
- **Historical items (deferred):** "Find people" duplication and request lifecycle flows are product/IA decisions.

### 9.5 Profile

- **Strengths:** strong editorial identity; light theme pairs are thorough; inline edit controls now meet 44 px; language/proficiency and interests treatments are visually rich without generic card monotony.
- **Verified issues:** high density of 10-11 px labels/pills (`ProfileSidebar.tsx`, `ProfileInterestsCard.tsx:118`, `ProfileLanguagesCard.tsx:117`, etc.) makes the type-floor issue most visible here; presence markers are 10 px (`ProfileAboutCard.tsx:80`); repeated inline "Edit" affordances now have larger hit areas but still visually compete with section headings (historical UX-10, product/UX).
- **Aesthetic note:** profile is the most "designed" screen and should not be flattened into the generic card recipe. Apply only token/type/presence changes; keep its editorial structure.

### 9.6 Settings

- **Verified P0 defects:** the light-theme save/tab/success/warning contrast failures in Section 6.3; duplicate section headings/descriptions (page header at `SettingsPage.tsx:316-321` plus form cards at `ProfileForm.tsx:66-73`, `PasswordForm.tsx:50-57`); root uses `font-sans` so the whole page is system sans; cards use `shadow-xl` (`SettingsPage.tsx:328-370`) while the rest of the app uses `shadow-sm`; category labels are 10 px (`:280,290,300`).
- **Strengths:** responsive shell and tabs now meet 44 px; ThemeToggle has an accessible name; danger zone is clearly separated; forms have visible labels.
- **Visual decision needed:** Settings shows the app rail plus a second full-height subnav; decide whether that is the documented "settings shell" (acceptable) or should be visually quieted. Do not change IA/routing in Phase 2.
- **Historical UX-06/UX-11/etc.:** dedupe headings is a visual hierarchy fix and is in scope as a small polish item; Light/Dark/System selector is product scope and deferred.

### 9.7 Authentication

- **Strengths:** light theme now works; placeholders and primary submit contrast pass; auth layout and TextField are token-based; password visibility toggle is named; auth card is consistent across login/register/forgot/reset.
- **Verified defect:** mobile touch targets (Section 4.6): the segmented auth tabs (`AuthTabs.tsx:9-10`), 42 px inputs (`authStyles.ts:4-5`, `TextField.tsx:38-40`), 16 px inline links (forgot/sign up/privacy/terms/back), and the 36 px brand link are below 44 px. `touch-targets.spec.ts:81` excludes auth routes from its audit.
- **Hierarchy inconsistency:** auth H1s range from 18 px status titles to 48 px login/forgot headings (Section 8.2). Adopt documented auth roles, and keep the mobile split-hidden illustration region out of the accessibility tree if it remains decorative (currently it has a 1 px box on mobile).
- **No new auth redesign:** fix targets, type roles, and any remaining tokens only.

### 9.8 Public marketing and legal

- **Verified P1 defect:** root `font-sans` on all public pages makes H1/H2/H3 render in the system stack; live computed family is `-apple-system`, not Hanken (Section 8.1).
- **Verified token leaks:** 26 arbitrary `rgba()` utilities for glow shadows in Home/Features/Security/Architecture/SiteNavbar (plus 2 in orphan `Home/Navbar.tsx`), and 13 CSS literals (pattern/scrollbars/glass hover) bypass theme roles. `SiteNavbar`/`Home` CTA contrast itself is covered by tests and uses the shared recipe.
- **Typography density:** Home has 49 arbitrary px sizes and 39 tiny-text nodes at 1440, largely in the simulated preview; the preview is illustrative, but its 10 px mock labels still read as part of the page.
- **Dead code:** `client/src/components/Home/Navbar.tsx` is not imported by any page; only `Marketing/SiteNavbar.tsx` is active. Keeping both invites future drift and inflates color/typography counts.
- **Aesthetic note (not scheduled):** the hero eyebrow/centred headline pattern and macOS-style preview chrome are template-like per the historical audit. Changing them is a brand/creative initiative, not Phase 2 consolidation.

### 9.9 Application shell and cross-cutting

- Rail/bottom nav labels are 10 px (`AppRail.tsx:56,119`, `AppBottomNav.tsx:56`); six mobile destinations at 390 px leave little room, but reducing destinations is an IA decision (deferred). Raise label size and keep 44 px targets.
- Active navigation uses raw `emerald-600/10 text-emerald-700 dark:...` (`AppRail.tsx:23-32`, `AppBottomNav.tsx:23-33`) rather than semantic primary/selected roles; migrate with the pilot or shell wave.
- Skip link exists in the app shell only (`AppLayout.tsx:27-32`); public skip link is a separate accessibility initiative.
- Settings uses `theme-transition` globally during theme switches (`ThemeProvider.tsx:38-43`; CSS `index.css:398-408`), animating every descendant's background/color/border/fill/stroke for 300 ms. This is a motion/performance hygiene item (DS-15), not a redesign.

---

## 10. Prioritized Findings Register

Priorities use the Phase 2 brief: **P0** design-system correctness/broad usability; **P1** high-impact inconsistency across components/important areas; **P2** medium-impact visual or maintainability improvement; **P3** minor refinement. Complexity: **S** <=1 day, **M** 1-3 days, **L** 3-7 days, relative to this codebase. Findings are verified unless explicitly marked "code-derived."

### 10.1 P0

#### DS-01 - Light-theme contrast failures from raw palette utilities and incomplete remaps

- **Priority:** P0 | **Category:** Color / Theme correctness | **Complexity:** M
- **Description:** Raw `emerald`/`amber`/`zinc` utilities are remapped in light mode or left dark-theme-only, causing unreadable Settings actions/tabs/banners and Chat menu hover/selected states. The existing guards miss these pairs, so the failure is invisible to the test suite.
- **Affected files/components:** `Settings/PasswordForm.tsx:60-63,69,204`; `Settings/ProfileForm.tsx:77-83,90-93,142,149,195`; `Settings/NotificationSettings.tsx:182-183`; `Settings/SessionManager.tsx:130,155,163`; `pages/SettingsPage.tsx:144-151,227,267`; `Chat/ChatHeaderActions.tsx:121,149,213-214,237,243,257,271,294`; `Chat/SuggestedUsers.tsx:69,89,224-232,250`; `index.css:151-250`.
- **Evidence:** Live Settings light: save **2.42:1**, active tab **1.56:1**; success `emerald-400` **1.84:1**; warning `amber-300/200` approx. **1.38:1**; Chat `emerald-300` on light surfaces approx. **1.24-1.52:1**. `primaryPairs.test.ts:18-28` does not match `bg-emerald-500 ... text-zinc-950`; `theme-contrast.spec.ts:196-211` does not cover Settings states or Chat menu.
- **Impact:** Supported light-mode users cannot reliably read primary account actions, active navigation, success/error feedback, or chat menu states. It also means the Phase 0 contract is not actually enforced in high-traffic components.
- **Recommended solution:** Define/use semantic `primary` action recipe for Save buttons, new `success`/`warning`/`danger` text/surface/border roles for banners and statuses, and `primary-soft`/`primary-border` for selected/hover states; remove dark-only green/amber assumptions. Extend unit and browser contrast coverage (Section 13).
- **Dependencies/risks:** Depends on approved role names/values (DS-05 / Section 11.7). Low implementation risk; visual-change risk in Settings/Chat states. Do not fix by only darkening one shade; use semantic roles so tests generalize.

### 10.2 P1

#### DS-02 - Legacy/raw palette remains the dominant color system

- **Priority:** P1 | **Category:** Color architecture | **Complexity:** L
- **Description:** The repository still mixes semantic tokens, a second `noir-*` neutral ramp, raw Tailwind palettes, and literal CSS/rgba colors. Light mode relies on 38 palette-name remaps. Two dark neutral values coexist and color intent is often encoded by prefix/theme variants rather than role.
- **Affected files/components:** 78 `noir` files, 68 emerald/green files, 80 slate/zinc files; heaviest in `pages/FriendsPage.tsx` (48 noir), `pages/SettingsPage.tsx` (48), `ProfileSidebar.tsx` (35), `ChatHeaderActions.tsx` (26), `MessageInput.tsx` (26), `Sidebar.tsx` (24), `SessionManager.tsx` (21), `DiscoverResults.tsx` (21), `GroupPreviewDialog.tsx` (21). Also `index.css:90-105,190-249`.
- **Evidence:** 2,369 raw palette occurrences; Section 4.1-4.2; 38 light-only palette overrides; dark `noir-base #0b0f0d` vs semantic `background #0e150e`; 47 `bg-white dark:bg-noir-surface` cards etc.
- **Impact:** Every new component can reintroduce theme drift; light-mode bugs are an expected side effect; maintainers must know two neutral ramps and undocumented remaps; automated guards cannot distinguish valid semantic usage from accidental palette usage.
- **Recommended solution:** Follow the Section 6.6 strategy: approve roles, migrate in area waves using a classification table, keep remaps until zero consumers remain, then remove legacy tokens/remaps. Do not bulk-replace by regex.
- **Dependencies/risks:** Depends on DS-05 role definitions and DS-06/07 primitive recipes. High risk of subtle theme changes; use area-by-area commits and both-theme visual checks. Roll back per area if needed.

#### DS-05 - Missing semantic roles for state, presence, selection, and identity

- **Priority:** P1 | **Category:** Color semantics | **Complexity:** M
- **Description:** `TOKEN-CONTRACT.md` covers primary actions and bubbles but has no coherent roles for success, warning, info, presence, selected/soft primary surfaces, or generated identity colors. Components overload raw green/amber/red for multiple meanings.
- **Affected files/components:** `index.css:27-88,151-250`; `docs/TOKEN-CONTRACT.md:15-53`; Settings forms/banners; `Avatar.tsx:1-18`; presence dots across `RoomList`, `FriendCard`, `DiscoverUserCard`, `ProfileAboutCard`, `FeedProfileCard`, `MessageList`; active states in `AppRail`/`AppBottomNav`; `Dialog.tsx:32-42` tone icons.
- **Evidence:** `emerald-*` is used for primary actions, active nav, success banners, presence dots, verified markers, and avatar identity; warnings use raw `amber`; presence dots use `bg-emerald-500`/`bg-green-500`; `Avatar` white text fails for green (3.30/3.77), orange (3.56), teal (3.74). `TOKEN-CONTRACT.md` lists no success/warning/presence/identity roles.
- **Impact:** Migrating blindly would destroy meaningful distinctions, especially success vs action, presence vs success, and identity variety. Missing roles block DS-01/DS-02 fixes and keep raw palette usage necessary.
- **Recommended solution:** Add role names and contrast-tested values for `success`, `success-surface`, `success-border`, `warning`, `warning-surface`, `warning-border`, `danger` (or unify with `error`), `info` only if used, `presence-online`/`presence-offline`, `primary-soft`/`primary-border`, and a documented `identity-*` palette with on-colors. Map existing uses by intent (Section 6.2).
- **Dependencies/risks:** Values need contrast validation in both themes and against actual text sizes; avoid inventing unused roles. `learn-taste` principle: each role needs a consumer and a check; document only stable semantic intent.

#### DS-03 - Brand typography is not wired to `font-sans`; Geist is unused

- **Priority:** P1 | **Category:** Typography / Brand identity | **Complexity:** S-M
- **Description:** Settings and all public pages use `font-sans`, which resolves to the OS stack because `--font-sans` is not mapped to Hanken Grotesk. Geist is loaded/preloaded and `--font-geist` exists but is used zero times; metadata uses default `font-mono`.
- **Affected files/components:** `index.css:3-23,110-111,252-263`; `SettingsPage.tsx:177`; `HomePage.tsx:99`; `FeaturesPage.tsx:88`; `SecurityPage.tsx:44`; `ArchitecturePage.tsx:63`; `HowItWorksPage.tsx:61`; `PostCard.tsx:202-228`; 58 `font-mono` uses (e.g. `AppFooter.tsx:30`, `SettingsPage.tsx:239`, `FeedProfileCard.tsx:86,114,122`, `ProfileSidebar.tsx:361`).
- **Evidence:** Live computed H1 on `/`, `/features`, `/how-it-works`, and Settings H1 resolves to `-apple-system`/system sans; `font-geist` occurrence count = 0; `font-mono` uses default Tailwind mono stack. `font-hanken` is only used 6 times.
- **Impact:** The signature Hanken/Geist typography is missing on the most brand-visible pages and inconsistent between app/public/auth. Text metrics and hierarchy also shift unpredictably when utility names differ from intent.
- **Recommended solution:** Map `--font-sans` to Hanken in `@theme`; use `font-geist` for labels/metadata per the approved role; keep `font-mono` only for true monospaced data or remove those uses; remove page-level `font-sans` overrides once the alias is right.
- **Dependencies/risks:** Depends on typography decision (Hanken for control/body; Geist role). Changing families changes wrapping/height globally; verify public/Settings at 390/768/1024/1440 and all locales. Rollback is a one-token revert before component changes.

#### DS-04 - Auth mobile touch targets remain below 44 px and are outside the touch audit

- **Priority:** P1 | **Category:** Components / Touch targets / Auth | **Complexity:** S-M
- **Description:** Auth tabs, inputs, inline links, and the brand link are below 44 px at mobile widths. The existing Phase 1 E2E touch-target test only covers `/discover`, `/friends`, `/profile`, `/settings`, so auth regressions are not guarded.
- **Affected files/components:** `Auth/AuthTabs.tsx:9-10,30-36`; `Auth/authStyles.ts:4-5`; `ui/TextField.tsx:38-40,53-60`; `Auth/LoginForm.tsx:119`; inline `Privacy`/`Terms`/forgot/back links in auth pages; `client/e2e/specs/touch-targets.spec.ts:81`.
- **Evidence:** Live at 390: Login 10/12 below 44 px (tabs 36 px high, inputs 42 px, links 16 px), Register step 1 10/12, Forgot 5/7. `min-h-11` count in Auth components/pages is 0. Existing touch spec excludes auth routes.
- **Impact:** Login/register are high-intent mobile flows; 16-42 px targets cause missed taps and leave the main conversion path below the bar Phase 1 established for app pages.
- **Recommended solution:** Make TextField default 44 px minimum (or a size prop with `md=44`), raise auth tab hit areas to 44 px (visual height can stay compact via padding/pseudo-area), expand inline-link hit targets, and add `/login`, register, `/forgot-password`, reset/verify/confirm routes to the touch-target E2E audit.
- **Dependencies/risks:** Coordinate with DS-07 field recipe/TextField API and DS-08 typography (label/hint size). Check vertical rhythm and mobile first-fold height after enlarging; tests must use actual rendered boxes.

#### DS-06 - Shared Button exists but is bypassed and not ready for mass adoption

- **Priority:** P2 | **Category:** Shared components | **Complexity:** M
- **Description:** `Button` is used 7 times in 3 files while 267 native buttons remain. Its current variants use raw palette/legacy tokens and it lacks size/loading/icon-only/full-width APIs; primary recipe strings are imported directly by 47 files.
- **Affected files/components:** `ui/Button.tsx:16-28`; `ui/buttonStyles.ts:1-8`; `ConfirmDialog.tsx`, `ExportDialog.tsx`, `DeleteAccountModal.tsx`; native primary/secondary actions in Discover/Friends/Feed/Settings/Profile/Auth; `primaryPairs.test.ts`.
- **Evidence:** Section 4.3 counts; Button variant classes include `bg-zinc-800`, `bg-red-600`, `text-noir-*`; only 3 files use it; 16 native-button blocks use `primaryActionClasses` directly.
- **Impact:** Standard actions vary in height (36/40/42/44/48), radius, font size, loading feedback, and theme tokens. A shared component exists but cannot be safely adopted as-is.
- **Recommended solution:** After tokens, harden `Button` with semantic variants, sizes with 44 px minimum for touch, loading/disabled/icon-only support, and consistent focus. Pilot standard form/primary/secondary buttons in Settings/Auth and Discover/Friends. Leave custom chat/menu/gesture controls native until they truly fit.
- **Dependencies/risks:** Depends on DS-05 color roles and DS-08 type roles. Risk of over-abstracting one-off controls; keep `buttonStyles` recipes for custom elements. Roll back in area-sized commits.

### 10.3 P2

#### DS-07 - Form-field styling is duplicated; TextField is auth-specific

- **Priority:** P2 | **Category:** Shared components / Forms | **Complexity:** M
- **Description:** Inputs repeat long class recipes across Settings, Profile, Feed, Discover, Groups, and dialogs. `TextField` only serves auth, inherits auth-specific styles, and produces 42 px controls. Textareas and custom selects have separate recipes.
- **Affected files/components:** `ui/TextField.tsx:1-81`; `Auth/authStyles.ts:4-7`; `Settings/PasswordForm.tsx:95,136,177`; `Settings/ProfileForm.tsx:124,162,183`; `CreateGroupDialog.tsx:387,407,473,539`; `GroupSettings.tsx:428,448,502`; `FeedComposer.tsx:233-234,304`; `CityCombobox.tsx:17`; `DiscoverSearchBar.tsx:72`; `FeedSearchBar.tsx:66`; `GroupSearchBar.tsx:67`; `MessageSearch.tsx:137`; `MessageInput.tsx:971`; and other input helpers.
- **Evidence:** 39 native inputs + 6 textareas; 43 `min-h-11 w-full` patterns; 29 near-identical input recipes; 75 repeated focus-outline trios; TextField 8 uses in 4 auth files; auth inputs 42 px live.
- **Impact:** Every input change (focus, error, placeholder, height, radius) must be repeated across 20+ files and drifts; auth touch-target bug becomes harder to fix globally.
- **Recommended solution:** Extract semantic `fieldStyles`/recipe(s) for single-line input, label, hint, error, disabled and 44 px default; make TextField use it and expose size/optional hint/error. Pilot Settings/Profile forms and search bars. Keep custom comboboxes/editor local.
- **Dependencies/risks:** Depends on DS-03/DS-04/DS-05. Avoid forcing TextField onto compound inputs; changing input padding can affect dense profile/chat layouts. Roll back recipe adoption per area.

#### DS-08 - Type scale is undocumented and tiny-text floor remains unmet

- **Priority:** P2 | **Category:** Typography / Hierarchy | **Complexity:** M
- **Description:** Headings range from 18 to 60 px without role definitions; Settings mobile H1 is 20 px while peer pages are 24 px; 218 occurrences of 9-11 px text remain, including 10 px navigation labels and 11 px hints/metadata. Public and app families are inconsistent.
- **Affected files/components:** `DESIGN.md:51-88`; `SettingsPage.tsx:280,290,300,316`; `AppRail.tsx:56,119`; `AppBottomNav.tsx:56`; `TextField.tsx:66,74`; `DiscoverUserCard.tsx:88,110,116,124`; `FeedProfileCard.tsx:117,125`; `ProfileInterestsCard.tsx:118`; `ProfileLanguagesCard.tsx:117`; `LoginPage.tsx:43`; `VerifyEmailPage.tsx:57`; `HomePage.tsx:131`; `FeedProfileCard.tsx:69`.
- **Evidence:** Section 4.4 counts; live tiny-text counts 6-13 per app page, 39 on Home; H1 measurements in Section 8.2; 390/1440 live computed sizes.
- **Impact:** Dense interfaces become hard to scan for low-vision/older users; sibling pages feel inconsistent; future changes have no target scale.
- **Recommended solution:** Define role-based type scale and minimum sizes in `DESIGN.md`; remove 9/10 px functional text, raise bottom-nav/rail labels to 11-12 px, hints/errors to >=12 px; align in-app page titles; document justified auth status exceptions; add text-balance to display headings.
- **Dependencies/risks:** Depends on DS-03 font mapping. Text enlargement can wrap nav labels/locales and increase page height; check pt-BR/es/fr and 390 px widths.

#### DS-09 - Repeated card/surface shells and radius/elevation rules drift

- **Priority:** P2 | **Category:** Components / Shapes / Elevation | **Complexity:** M
- **Description:** The same card shell is copied verbatim 12 times and a white-card + dark-noir-surface pattern appears 47 times. Radius classes are used interchangeably (`rounded-lg` 214, `rounded-xl` 218, `rounded-2xl` 85), and elevation ranges from `shadow-sm` to `shadow-xl`/`shadow-2xl`/glows despite the "no shadows" doc.
- **Affected files/components:** `DiscoverUserCard.tsx:49`, `FriendCard.tsx:50`, `FriendRequestCard.tsx:41`, `PublicGroupCard.tsx:36`, `DiscoverFilters.tsx:76`, `GroupFilters.tsx:46`, `FeedProfileCard.tsx:45`, `PostCard.tsx:145`, `ProfileAboutCard.tsx:76`, `ProfileInterestsCard.tsx:188`, `SettingsPage.tsx:328-370`, `Dialog.tsx:68`, `ChatMockup.tsx:10`; `DESIGN.md:89-95,139-156`.
- **Evidence:** Section 4.3 counts; Settings `shadow-xl`; Dialog `shadow-2xl`; cards `shadow-sm`; hardcoded glow shadows (DS-15); radius prose vs Tailwind names mismatch.
- **Impact:** Cards that should feel like one family vary in corner shape, shadow, and density; documentation cannot guide new cards; light/dark elevation feels accidental.
- **Recommended solution:** Approve a small radius role set (control, card, dialog, bubble) and elevation policy (tonal+border for in-page; shadow for overlays/light exception). Add a shared `cardSurface` recipe/Card wrapper and apply to repeated content cards. Leave message bubbles/marketing illustration cards local.
- **Dependencies/risks:** Depends on shape/elevation decision and DS-05 tokens. Avoid flattening Profile/editorial cards or marketing mockups into the same recipe.

#### DS-10 - Empty, error, loading, and success states are implemented inconsistently

- **Priority:** P2 | **Category:** Components / Content states | **Complexity:** M
- **Description:** Similar states use different containers, padding, borders, heading levels, button recipes, and live-region semantics. Discover/Groups are aligned with each other but not Feed/Friends; loading uses skeletons, spinners, pulses, and custom blocks.
- **Affected files/components:** `DiscoverResults.tsx:153-207`; `PublicGroupResults.tsx:145-201`; `FeedList.tsx:97-148,170-173`; `FriendsPage.tsx:169-214,290-400`; `ProfileSidebar.tsx` empty nodes; `GroupPreviewDialog.tsx`; `FeedComposer` banners; `Skeletons/*`.
- **Evidence:** Feed error uses neutral `rounded-lg` retry/no `role=alert`; Discover/Groups use primary-tinted retry and `role=alert`; Feed empty uses dashed border/p-10/`<p>` title; Discover/Groups use solid border/p-8/`h2`; 110 loading, 35 empty, 30 error markers across the app.
- **Impact:** Users see inconsistent feedback and action placement for the same concepts; accessibility announcements vary; every new state adds another layout.
- **Recommended solution:** Build a lightweight `EmptyState`/`ErrorState` (and optionally `LoadingState`) primitive/recipe with title, description, optional icon, action, `role=status/alert`; pilot Feed/Discover/Groups and a Settings success banner. Preserve custom copy and do not remove helpful per-context actions.
- **Dependencies/risks:** Depends on DS-05 state colors and DS-08 type roles. Risk of over-homogenizing marketing/illustration; keep scope to application states.

#### DS-11 - Message bubble silhouette changes between dark and light themes

- **Priority:** P2 | **Category:** Visual consistency / Chat | **Complexity:** S
- **Description:** Outgoing and deleted bubbles are `rounded-lg` by default but `dark:rounded-2xl` in dark mode; the small top-right corner exists only in dark mode. Incoming bubbles use the same `rounded-lg`/`rounded-bl-none` in both themes.
- **Affected files/components:** `components/Chat/MessageBubble.tsx:306-309,382-386`.
- **Evidence:** Source classes above; historical chat screenshots visually confirm the more rounded dark bubble vs squared light bubble.
- **Impact:** Switching themes changes message geometry and the visual rhythm of the primary chat surface; the bubble token contract does not cover shape.
- **Recommended solution:** Choose one bubble shape (including grouped-corner behavior) for both themes, express it through shared classes/tokens, and document it. Do not redesign message grouping/spacing.
- **Dependencies/risks:** Low; visual regression risk in chat snapshots. Check pending/deleted/reply/attachment bubbles together.

#### DS-12 - Presence indicators vary in size, border, and color role

- **Priority:** P2 | **Category:** Visual consistency / Semantics | **Complexity:** S
- **Description:** Online/presence dots use at least four sizes (8, 10, 12, 14 px), different ring/border treatments, and raw `emerald-500`/`green-500` or dark variants.
- **Affected files/components:** `MessageList.tsx:316-334`; `ProfileAboutCard.tsx:80`; `FriendCard.tsx:64`; `DiscoverUserCard.tsx:64`; `RoomList.tsx:115`; `FeedProfileCard.tsx:63`; `UserSearch.tsx:171`; `ChatHeader.tsx:131`; `AppRail`/`AppBottomNav` badges (related).
- **Evidence:** Sizes listed; `ProfileAboutCard.tsx:80` uses `h-2.5 w-2.5`, `FriendCard`/`DiscoverUserCard` use `h-3 w-3`, `FeedProfileCard` uses `h-3.5 w-3.5`, `MessageList` uses `w-2 h-2`; colors alternate `bg-emerald-500`/`bg-green-500`.
- **Impact:** Presence is a core chat signal; inconsistent optical size and ring contrast makes avatars look uneven and complicates light/dark correctness.
- **Recommended solution:** Add a `PresenceDot`/shared recipe with documented sizes and `presence-online`/`presence-offline` tokens; ring matches parent surface; use one standard avatar-dot size per component context.
- **Dependencies/risks:** Depends on DS-05 presence token. Keep tiny message-list dots if they intentionally serve a different density; document exceptions.

#### DS-13 - Iconography is split between inline stroke SVGs and a Material-style Icon set

- **Priority:** P2 | **Category:** Iconography / Visual consistency | **Complexity:** M
- **Description:** Most functional application icons are inline SVGs with 24-viewBox stroke 1.5-2.5; `Icon` uses a 960-viewBox Material-style filled/outline set and is used mostly in marketing. Raw emoji also appear as UI symbols in a few places.
- **Affected files/components:** `ui/Icon.tsx:20-30`, `ui/iconPaths.ts`; 209 inline SVGs across 79 files, concentrated in `ProfileSidebar.tsx` (13), `ChatHeaderActions.tsx` (11), `MessageInput.tsx` (10), `CreateGroupDialog.tsx` (10), `PasswordForm.tsx` (8), `CallModal.tsx` (7); emoji in `HomePage`/AI icons.
- **Evidence:** Section 4.3 counts and source viewBox/stroke differences.
- **Impact:** Icons can look optically heavier/lighter and change construction between marketing and app; maintenance requires two path systems. Not every difference is broken, but there is no documented rule.
- **Recommended solution:** Decide on one functional icon language. Keep brand/illustration SVGs local; migrate functional UI icons through the chosen `Icon`/stroke wrapper with documented size/stroke rules. Start with nav + Settings/action buttons, not every illustration.
- **Dependencies/risks:** Medium; converting Material `<path>` to stroke set changes appearance. Avoid adding a new icon dependency in Phase 2 without a separate justification.

#### DS-14 - Token hygiene: unused tokens, dark-only tokens, duplicates, and the unthemed `error` role

- **Priority:** P2 | **Category:** Color tokens / Maintainability | **Complexity:** S-M
- **Description:** The token layer contains 19 unused dark tokens, 20 dark tokens without light overrides (six still used), duplicate value groups, and `error`/`error-container` that do not adapt to light mode. `TOKEN-CONTRACT.md` omits several of these.
- **Affected files/components:** `client/src/index.css:27-112,151-250`; `docs/TOKEN-CONTRACT.md:15-53`; `TermsPage.tsx:41`; `PreviewChat.tsx:245,329,374`; `HomePage.tsx:908`; `FeaturesPage.tsx:365`; `Dialog.tsx:32-42`.
- **Evidence:** Section 4.5; `text-error` on light `#f8fafc` = 1.62:1; `primary-container` 24 uses with no light value; 38 light-only palette overrides.
- **Impact:** Dead tokens imply a system that does not exist; missing light values create hidden defects; duplicates make token changes unpredictable.
- **Recommended solution:** After migration decisions, prune unused roles (keep only intentional aliases with a comment/test), add light values or explicit dark/illustration exceptions for used roles, resolve `error` vs `danger` naming, and make token declaration/coverage a test.
- **Dependencies/risks:** Depends on DS-05; removing a token used dynamically via string or external consumer is a risk. Search component/class usage and keep deprecation aliases for one phase if needed.

#### DS-15 - Literal color glows and CSS colors bypass the token guard

- **Priority:** P2 | **Category:** Color tokens / Guards | **Complexity:** S-M
- **Description:** 26 arbitrary `rgba()` glow utilities in 7 files and 13 CSS literal lines (scrollbars, chat pattern, glass hover border) bypass semantic tokens and the hex-only guard.
- **Affected files/components:** `HomePage.tsx:150,589,678,1385` (and others in file); `FeaturesPage.tsx:128,298,524,536`; `ArchitecturePage.tsx:197,208`; `HowItWorksPage.tsx:213`; `SecurityPage.tsx:138`; `SiteNavbar.tsx:94`; orphan `Home/Navbar.tsx:100`; `index.css:284-308,446-460,571-573`.
- **Evidence:** 26 arbitrary `rgba/hsl` utilities; CSS literal line list in Section 4.1; `hexColors.test.ts` regex checks only hex.
- **Impact:** Marketing glows and chat/scrollbar surfaces do not respond consistently to light/dark or token changes; the guard gives a false sense of "no hardcoded colors."
- **Recommended solution:** Define tokens for glow/effect/shadow/pattern/scrollbar roles or use `color-mix` against semantic tokens; tokenize CSS literals; migrate marketing glows during public wave. Extend guard after migration to flag color literals outside token declarations.
- **Dependencies/risks:** Depends on DS-05 effect tokens and DS-02 migration; extend guard only after existing files are migrated to avoid failing baseline. CSS custom properties in gradients must be supported; test computed colors.

#### DS-16 - Settings repeats section headings and mixes elevation/hierarchy signals

- **Priority:** P2 | **Category:** Visual hierarchy / Settings | **Complexity:** S
- **Description:** Each Settings view shows the page header title/description and then repeats a near-identical title/description inside the card. Settings cards use `shadow-xl` while app cards use `shadow-sm`, and the page root uses `font-sans` (covered by DS-03).
- **Affected files/components:** `pages/SettingsPage.tsx:316-321,328-370`; `Settings/ProfileForm.tsx:66-73`; `Settings/PasswordForm.tsx:50-57`; other settings cards following the pattern (`ThemeToggle.tsx:15-22`, etc.).
- **Evidence:** Source headings; historical audit UX-06; live Settings desktop screenshot/source shows duplicate Account/Appearance copy; `shadow-xl` vs `shadow-sm`.
- **Impact:** Redundant copy adds noise to every settings tab; inconsistent elevation weakens hierarchy and contradicts the tonal-layering direction.
- **Recommended solution:** Keep one page-level title/description and let cards carry fields (or only a concise card title when multiple cards exist). Align Settings card elevation with the approved elevation policy. Do not change Settings IA/routing in Phase 2.
- **Dependencies/risks:** Low; coordinate with DS-03 font and DS-01 light fixes on the same Settings files.

### 10.4 P3

#### DS-17 - Motion hygiene: blunt reduced-motion rule, global theme transition, `transition: all`

- **Priority:** P3 | **Category:** Motion / Performance | **Complexity:** S
- **Description:** `.theme-transition *` transitions background/color/border/fill/stroke for every descendant for 250-300 ms on theme switch. `prefers-reduced-motion` sets all animation/transition durations to 0.01 ms instead of providing reduced variants, while `html { scroll-behavior: smooth }` remains unaffected. `.glass-card-hover` uses `transition: all` and an unguarded hover transform.
- **Affected files/components:** `index.css:146-149,398-408,462-470,567-574`; `ThemeProvider.tsx:38-43`; `Home/FeatureCard.tsx:17` (and `site` navbars).
- **Evidence:** Source lines above; `transition-all` count 0 in TSX but CSS has `transition: all 0.2s`; smooth scroll not reset under reduced motion.
- **Impact:** Theme switching can cause broad repaint/jank on large chat DOMs; reduced-motion users still get smooth scroll; not a visual blocker for most users.
- **Recommended solution:** Replace global descendant transition with a scoped/root transition or a short color-scheme change; under reduced motion set `scroll-behavior: auto` and use opacity-only alternatives where needed; replace `transition: all` with named properties and gate hover transforms behind hover-capable pointer media. Keep changes narrow; no motion redesign.
- **Dependencies/risks:** Low; theme-switch feel should be checked manually in both themes. Defer broad animation-token architecture to a future initiative.

#### DS-18 - Orphaned duplicate marketing navbar

- **Priority:** P3 | **Category:** Dead code / Maintainability | **Complexity:** S
- **Description:** `client/src/components/Home/Navbar.tsx` duplicates the active `Marketing/SiteNavbar.tsx` but is not imported by any page. It still contains the same raw glow colors and primary recipe, inflating scans and inviting future edits to the wrong file.
- **Affected files/components:** `client/src/components/Home/Navbar.tsx`; active imports only reference `Marketing/SiteNavbar.tsx` in Home/Features/HowItWorks/Security/Architecture.
- **Evidence:** `rg "Home/Navbar"` returns only the file itself; active page imports use `SiteNavbar`.
- **Impact:** Developer confusion and false duplication; no direct user-facing impact.
- **Recommended solution:** Delete the orphan after confirming no external import, or redirect it to a re-export if compatibility is required (none found). Do not merge navbars as part of a color migration.
- **Dependencies/risks:** Low; confirm with a clean search and TypeScript build during implementation.

---

## 11. Proposed Implementation Phases and Dependencies

### 11.1 Sequence at a glance

| Phase | Objective | Depends on | Complexity |
|---|---|---|---|
| 2.0 | Contract decisions and `DESIGN.md`/`TOKEN-CONTRACT.md` reconciliation pass 1 | None | S |
| 2.1 | Token + font foundation in `index.css` and token tests | 2.0 | M |
| 2.2 | Critical light-theme remediation in Settings/Chat + guard expansion | 2.1 | M |
| 2.3 | Shared `Button`/field/card/state/presence recipes or primitives (no broad adoption) | 2.1 | M |
| 2.4 | Pilot migration: Discover + Friends | 2.1-2.3 | M |
| 2.5 | Area wave: Groups + Feed | 2.4 | M-L |
| 2.6 | Area wave: Profile | 2.4 | M |
| 2.7 | Area wave: Settings + Auth (touch targets, fields, remaining tokens) | 2.2-2.4 | M |
| 2.8 | Area wave: Chat (largest raw palette surface, bubble shape, presence) | 2.4, 2.3 | L |
| 2.9 | Public marketing + app shell + remove palette remaps/unused tokens + final docs | 2.5-2.8 | M-L |

After 2.4, area waves 2.5-2.8 can overlap only if each file has a single owner; otherwise run them sequentially. 2.9 must be last.

### 11.2 Phase 2.0 - Contract decisions and documentation reconciliation pass 1

- **Objective:** Remove ambiguity before code churn; make `DESIGN.md` and `TOKEN-CONTRACT.md` consistent with each other and with a small set of approved decisions.
- **Exact scope:** Resolve the decisions in Section 11.7. Rewrite the stale `DESIGN.md` sections (palette prose, primary button, outgoing bubble, light theme, typography roles, layout archetypes, radius/elevation, motion/accessibility/iconography headings). Extend `TOKEN-CONTRACT.md` with approved semantic state/presence/identity role names and contrast rules; no component code.
- **Likely files:** `DESIGN.md`, `docs/TOKEN-CONTRACT.md` (and a pointer sentence in `AGENTS.md` if approved; `AGENTS.md` already requires reading project docs, so a pointer is optional).
- **Dependencies:** None. This phase is documentation-only and can start immediately after plan approval.
- **Implementation strategy:** Use the authority model in Section 5.2. Keep `DESIGN.md` principle-based; move exact color values to `TOKEN-CONTRACT.md`/`index.css` references. Mark new roles as "to be implemented in 2.1" in the contract until values land. Do not document volatile widths/class strings or future product features.
- **Tests/validation:** Documentation review only. Cross-check every role named in docs against `index.css` or the approved 2.1 list; remove contradictory statements; confirm no unresolved "white on green" instruction remains.
- **Acceptance criteria:** Decisions in 11.7 are signed off; each topic has one authoritative document; stale/conflicting sections removed; no source/config/test files changed.
- **Complexity:** S.
- **Risks/rollback:** Decisions may stall; timebox and record open questions. Documentation-only changes are trivially reversible. Do not let docs describe unimplemented roles as already present.

### 11.3 Phase 2.1 - Token and font foundation

- **Objective:** Make the executable design layer complete enough for migration: semantic state/presence/selected/identity roles, light values, font aliases, and tokenized CSS literals. No broad component migration.
- **Exact scope:**
  - Add approved roles and tested dark/light values in `client/src/index.css` (`success*`, `warning*`, `danger*`/`error` decision, `info` only if used, `presence-*`, `primary-soft`/`primary-border`, `identity-*`, overlay/effect tokens where needed).
  - Give used dark-only roles light values or a documented dark/illustration exception; resolve `error`/`error-container` usage.
  - Add `--font-sans` mapped to Hanken; keep/define `--font-geist`; define role aliases only as approved; do not remove existing `.font-hanken` yet.
  - Tokenize the 13 CSS literals (scrollbars, chat pattern, glass hover) and provide tokens for marketing glow/shadow usage (component adoption follows in 2.9).
  - Extend `tokens.test.ts` to cover new roles and theme completeness; add a declaration/usage coverage test or report.
- **Likely files:** `client/src/index.css`; `client/src/__tests__/tokens.test.ts` (and a new token/guard helper if it keeps tests readable); `docs/TOKEN-CONTRACT.md` values update when approved. No component files in this phase except where a font utility alias change must be validated by tests (do not rewrite classes yet).
- **Dependencies:** 2.0 decisions.
- **Implementation strategy:** Add roles without deleting legacy tokens. Keep dark and light values in the same `@theme`/`html[data-theme="light"]` pattern; do not use `@theme inline` for theme-dependent roles. For `identity-*`, pick deterministic, contrast-tested combinations for both themes rather than remapping only one hue. Map `font-sans` only after checking local fallback strategy; do not hijack `font-mono` if true monospace data remains.
- **Tests/validation:** Existing/new token contrast tests in both themes; `hexColors` guard remains green; verify computed font families on public/Settings after the alias change; check key pages in both themes for unexpected color/contrast regressions.
- **Acceptance criteria:** Every approved role is declared with dark/light behavior or an explicit exception; all text/action/border pairs meet WCAG AA thresholds (text 4.5, large/large-text gradient 3, non-text 3); no new raw literals outside theme declaration blocks; token coverage/declaration reports have no unexplained gaps; font aliases compute Hanken where intended.
- **Complexity:** M.
- **Risks/rollback:** Font alias changes text metrics globally; color value changes can alter many screens at once. Keep token changes in separate commits by concern (colors vs fonts vs CSS literals) and revert per commit. Do not remove old tokens/remaps in this phase.

### 11.4 Phase 2.2 - Critical light-theme remediation and guard expansion

- **Objective:** Eliminate the P0 contrast defects immediately after roles exist, and make the defects unlikely to recur.
- **Exact scope:** Migrate Settings save buttons, success/error/warning banners, active tabs/breadcrumb, session status; migrate Chat header menu/active states and SuggestedUsers to semantic roles/recipes. Fix `text-error` case if not already covered by 2.1. Add guard patterns for the retired bad pairs and extend contrast coverage to these states. Do not perform the full area migration yet.
- **Likely files:** `client/src/components/Settings/PasswordForm.tsx`, `ProfileForm.tsx`, `NotificationSettings.tsx`, `SessionManager.tsx`; `client/src/pages/SettingsPage.tsx`; `client/src/components/Chat/ChatHeaderActions.tsx`, `SuggestedUsers.tsx`; `client/src/__tests__/primaryPairs.test.ts`; `client/e2e/specs/theme-contrast.spec.ts`; possibly `client/e2e/contrast.ts` if a helper is needed.
- **Dependencies:** 2.1 roles/fonts. (Font fixes from 2.1 already apply to Settings; do not change typography further here unless required for readability.)
- **Implementation strategy:** Replace raw classes only where they encode the verified states, using `primaryActionClasses`, semantic state tokens, and soft/selected roles. Prefer a small set of behavior tests that compute contrast on actual rendered elements in both themes instead of brittle class-name-only assertions. Add static retired-pair checks only for exact, known-dangerous combinations.
- **Tests/validation:** Unit token/primary-pair tests; Playwright contrast checks for Settings default active tab, save default/hover, success/warning banners (use component/fixture or route interception for success/warning if not reachable without mutation); Chat header menu open/selected/hover in light/dark; keyboard focus outline contrast. No production-account writes required.
- **Acceptance criteria:** All affected text/actions meet contrast thresholds in both themes; no `bg-emerald-500 ... text-zinc-950` or dark-only green/amber text remains in these components; guard/tests fail if the retired pairs return; no layout/behavior regression in Settings or Chat menu.
- **Complexity:** M.
- **Risks/rollback:** Visual change only in targeted states; tests may require test-only fixtures/mocks for success/warning. Roll back per file/commit. Do not remove palette remaps here.

### 11.5 Phase 2.3 - Shared primitives and recipes (build, do not mass-migrate)

- **Objective:** Provide small, tokenized building blocks so area waves do not repeatedly migrate the same patterns.
- **Exact scope:**
  - `Button`: add semantic variants, sizes (minimum 44 px for touch; compact variants only where pointer/touch rules allow), loading/disabled, icon-only/full-width support as justified; remove raw palette/legacy variants. Keep native `<button>` semantics.
  - `fieldStyles` + `TextField`: extract reusable input/label/hint/error/disabled/focus recipes with 44 px default; keep TextField optional hints/errors and make it usable outside auth. Do not force compound inputs.
  - Card recipe: implement shared card surface/interactive recipe (or thin `Card` wrapper only if it owns real behavior) with approved radius/elevation.
  - Presence recipe/`PresenceDot`: standard sizes, ring, and presence tokens.
  - State primitives: lightweight `EmptyState`/`ErrorState` (plus loading if justified) with accessible roles and optional actions; keep custom illustration/copy local.
  - Do not add a new icon library; decide the icon approach and prepare a small migration pattern if approved.
- **Likely files:** `client/src/components/ui/Button.tsx`, new `fieldStyles.ts`/`TextField.tsx`, new `Card.tsx` or `cardStyles.ts`, new `PresenceDot.tsx` or `presenceStyles.ts`, new `EmptyState.tsx`/`ErrorState.tsx` under `components/ui/`; `client/src/__tests__/*` for each new/upgraded primitive. Avoid touching feature areas except test fixtures.
- **Dependencies:** 2.0 decisions, 2.1 tokens/fonts. Can run alongside 2.2 if file ownership is disjoint; default sequence after 2.2 to keep tests focused.
- **Implementation strategy:** Minimal APIs; recipes first when no behavior is shared. Every primitive accepts `className`, preserves native/ARIA semantics, and has no page-specific copy. Reuse `buttonStyles`/`focusRingClasses` instead of adding a parallel recipe system. Unit-test rendered size, disabled/loading, focus class presence, role/label behavior.
- **Tests/validation:** Component tests for Button, TextField/field recipe, state primitives, PresenceDot; run existing Dialog/Modal/TouchTargets/Token tests to ensure no regressions; no broad visual adoption yet.
- **Acceptance criteria:** Primitives compile, type-check, meet 44 px/focus/contrast requirements, use only semantic tokens, and have tests; no existing feature is mass-rewritten; API review with a pilot consumer (Discover/Friends) shows no need for speculative props.
- **Complexity:** M.
- **Risks/rollback:** Over-engineering or premature API lock-in. Keep primitives unused until 2.4 validates them; changes before adoption are cheap. Roll back individual primitive commits without affecting app behavior.

### 11.6 Phase 2.4 - Pilot migration: Discover + Friends

- **Objective:** Validate the complete pattern (tokens, fonts, type floor, card, presence, chips, states, buttons) on two representative areas before rollout.
- **Exact scope:** Discover people/groups tabs, filters/search, active filters, user/group cards, result lists, empty/error/loading states, FriendshipAction, FriendCard/FriendRequestCard, FriendsPage tabs/empty states. Migrate raw palette classes to semantic roles; adopt approved primitives/recipes; apply type floor; unify state containers; keep product hierarchy unchanged.
- **Likely files:** `pages/DiscoverPage.tsx`, `DiscoverGroupsPage.tsx`, `pages/FriendsPage.tsx`; `features/discover/components/*`; `features/groups/components/PublicGroupCard.tsx`, `PublicGroupResults.tsx`, `GroupFilters*`, `GroupSearchBar.tsx`, `GroupActiveFilters.tsx`; `features/friends/components/*`; possibly `features/discover/utils.ts` focus constant.
- **Dependencies:** 2.1-2.3. Run only after primitives pass their tests.
- **Implementation strategy:** Migrate one component family at a time: card shell/presence/avatar -> actions/chips/filters -> states -> typography. Before/after inspect Discover and Friends in both themes at 1440 and 390 (and 768 for layout). Stop and revise a primitive if the pilot exposes missing behavior or awkward APIs before applying it elsewhere.
- **Tests/validation:** Existing component/E2E tests; extend touch-target spec remains green; add contrast coverage for card actions, active chips/tabs, empty/error retry, and presence in dark/light; check no raw palette classes remain in migrated files (or explicit allowlist for identity tokens).
- **Acceptance criteria:** Migrated files use semantic tokens/recipes only (excluding documented identity/illustration exceptions); both themes meet contrast and render body/H1 in Hanken; no functional text below 12 px (11 px only approved label role); 44 px targets preserved; card/state appearance consistent between Discover and Friends; product behavior/copy unchanged; no regressions in existing Discover/Friends tests.
- **Complexity:** M.
- **Risks/rollback:** Card density, chip wrapping, and hover translucency changes; light-mode tints may need tuning. Roll back per component/route; keep changes in Discover/Friends only until accepted.

### Phase 2.5 - Area wave: Groups + Feed

- **Objective:** Apply the pilot patterns to public groups and the community feed, including the remaining repeated content cards, filters, composers, and empty/error/loading states.
- **Exact scope:** Groups: public group cards/results, filters/active filters, filter sheets, group preview/create surfaces only where they use the migrated primitives (do not rewrite dialog logic). Feed: page shell, FeedComposer, filters, search bar, profile card, post card, comments, suggested members, trending topics, shared post dialog styling; migrate empty/error/loading states to the shared state primitives; type floor and presence adoption; keep product copy/interactions.
- **Likely files:** `pages/DiscoverGroupsPage.tsx`, `pages/FeedPage.tsx`; `features/groups/components/PublicGroupCard.tsx`, `PublicGroupResults.tsx`, `GroupFilters.tsx`, `GroupFiltersSheet.tsx`, `GroupActiveFilters.tsx`, `GroupSearchBar.tsx`, `GroupPreviewDialog.tsx`, `CreateGroupDialog.tsx` (style-only portions if in scope); `features/feed/components/*`; shared card/state/presence recipes.
- **Dependencies:** 2.4 pilot accepted. If 2.4 changes a primitive API, this phase waits for the revision.
- **Implementation strategy:** Reuse the card/state/presence recipes rather than forking; for dialogs only align classes/tokens while preserving existing focus/portal behavior. Split commits by area (Groups then Feed) so regressions are isolated. Check light/dark and 390/768/1440; Feed has a three-column desktop layout and mobile filter chips.
- **Tests/validation:** Existing tests; contrast coverage for Feed primary action/comments/filters and Groups retry/empty/join; touch targets remain 44 px; visual checks of Feed empty/error/loading via route/network mocks or component fixtures; no horizontal overflow at 390/768.
- **Acceptance criteria:** No raw palette classes in migrated files outside approved exceptions; new empty/error/loading markup shares the documented layout/roles; type floor/presence/card rules applied; both themes/selected widths visually verified; no product behavior or copy changes; Groups/Feed tests pass.
- **Complexity:** M-L (two areas; split into two sets of commits).
- **Risks/rollback:** Feed is dense and card-heavy; card radius/shadow changes can shift perceived density. Roll back Groups or Feed independently. Do not change Feed's global/community IA.

### Phase 2.6 - Area wave: Profile

- **Objective:** Consolidate the densest editorial screen without flattening its distinct identity, and remove the remaining raw palette/type/presence drift.
- **Exact scope:** Profile page, sidebar/cover/header, about/interests/languages/gallery cards, tabs, inline edit controls, profile popover styling, presence dots. Migrate semantic colors; replace only below-floor text; align radius/elevation with approved card roles while preserving Profile's editorial card composition; keep existing inline-edit interaction model.
- **Likely files:** `pages/ProfilePage.tsx`; `features/profile/components/ProfileSidebar.tsx`, `ProfileAboutTab.tsx`, `ProfileAboutCard.tsx`, `ProfileInterestsCard.tsx`, `ProfileLanguagesCard.tsx`, `ProfileGallery.tsx`, `ProfileTabs.tsx`, `ProfileDetailsEditor.tsx`, `ProfileStatusEditor.tsx`, `inline/*`; `components/ui/UserProfilePopover.tsx` where it uses legacy zinc/emerald states.
- **Dependencies:** 2.4 patterns; can follow 2.5 independently if file ownership is clear.
- **Implementation strategy:** Preserve Profile's artistic callouts and custom layout; only use card recipe where it does not erase distinction. Apply type floor to compressed labels and edit buttons carefully; verify inline edit rows do not overflow. Presence dots unify.
- **Tests/validation:** Existing Profile component tests; touch-target/contrast checks at 390/1440 both themes; visual check of edit states and empty profile; locale wrap checks.
- **Acceptance criteria:** Semantic tokens only (with documented identity exceptions); no functional text below 12 px; presence consistent; inline editors still meet 44 px and preserve save/cancel/error behavior; Profile retains its distinct visual hierarchy; no UX-10 edit-flow redesign.
- **Complexity:** M.
- **Risks/rollback:** Dense layout may overflow if text grows or radii change; keep type increases targeted and test long names/bios/languages. Roll back per component.

### Phase 2.7 - Area wave: Settings + Auth

- **Objective:** Finish the forms-heavy surfaces using the shared field/button primitives and close the auth touch-target gap; remove remaining Settings/Auth palette and typography drift.
- **Exact scope:** Settings pages/forms (Profile, Password, Theme, Language, Notifications, Blocked, Danger, SessionManager), Settings card hierarchy/shadow, Settings root font. Auth pages/components (AuthLayout, AuthTabs, AuthSubmitButton, Login/Register/Forgot/Reset/Verify/Confirm), TextField adoption, inline link hit areas, auth status heading roles. Do not change settings routing, theme selector semantics, registration step count, or auth product flow.
- **Likely files:** `pages/SettingsPage.tsx`, `components/Settings/*`; `components/Auth/*`, `pages/LoginPage.tsx`, `ForgotPasswordPage.tsx`, `ResetPasswordPage.tsx`, `VerifyEmailPage.tsx`, `ConfirmEmailChangePage.tsx`, `components/ui/TextField.tsx`, `authStyles.ts`; E2E specs for touch targets/contrast.
- **Dependencies:** 2.2 critical fixes, 2.3 primitives, 2.4 patterns. Must not run concurrently with 2.2 on the same Settings files if that work is still open.
- **Implementation strategy:** Migrate Settings forms to field recipes/Button first (visual parity check), then remaining Settings tabs/cards and heading dedupe. For auth, raise touch targets (tabs 44 px, input 44 px, link hit areas) and use the field/button primitives; keep auth visual density and split illustration behavior. Add auth routes to touch-target E2E. Update auth heading roles per 2.0 decisions.
- **Tests/validation:** Extend `touch-targets.spec.ts` to login/register/forgot/reset/verify/confirm at 390; extend `theme-contrast.spec.ts` for Settings and auth in both themes; run existing AuthTheme/TextField/Dialog tests; verify Settings mobile tabs, empty/warning/success states, focus order. Check 390/768/1024/1440.
- **Acceptance criteria:** Auth has zero targets below 44 px at 390; Settings/Auth use semantic tokens and approved recipes; all text/actions meet contrast in both themes; Settings has one title/description hierarchy and consistent elevation; no below-floor functional text; no change to auth flow, validation, or Settings IA.
- **Complexity:** M.
- **Risks/rollback:** Increasing auth control heights may push CTA below the fold on small phones; verify 390x844 and short-height screens. Touch expansion via padding/pseudo-elements where visual size should stay compact. Roll back auth and Settings separately.

### Phase 2.8 - Area wave: Chat

- **Objective:** Migrate the largest and most stateful raw-palette area last, after patterns have been proven, without changing real-time behavior or message semantics.
- **Exact scope:** Chat page/shell, Sidebar/RoomList, ChatHeader/HeaderActions, MessageList, MessageBubble styling, MessageInput/composer, MessageActions/TouchActions, MessageReadDetails, connection/verification banners, search/pinned/export dialogs where style-only, SuggestedUsers, CallModal styling where it uses legacy tokens (do not change call behavior). Fix bubble silhouette, presence, header/menu light states (already hotfixed in 2.2 if needed), remaining type floor and card/state recipes. Preserve composer height, virtualization, grouping, drag gestures, optimistic states.
- **Likely files:** `pages/ChatPage.tsx`; `components/Chat/*`; `components/Sidebar/*`; `components/ui/ChatMockup`/illustration only if touched by shared tokens (avoid redesign); `ChatHeaderActions.tsx`, `SuggestedUsers.tsx` already partially treated in 2.2.
- **Dependencies:** 2.4 pilot, 2.3 primitives, 2.2 light fixes. Highest-risk phase; schedule after lower-risk waves and do not mix with unrelated feature work.
- **Implementation strategy:** Work in small commits by surface: shell/nav -> sidebar/search -> header/menu -> message list/bubble -> composer/tools -> overlays/read details. Convert theme pairs (`text-slate-900 dark:text-noir-text-bright`) to semantic roles with before/after checks; unify presence/dots; make bubble shape one theme-independent rule. Do not touch Socket.IO payloads, message ordering, optimistic reconciliation, or WebRTC logic.
- **Tests/validation:** Existing Chat component tests plus Sidebar/MessageInput/MessageBubble coverage; E2E chat and chat-tablet specs; contrast checks for header menu/search/active room/outgoing/incoming bubbles in both themes; 390 chat composer and drawer touch targets; 768/1024 layout regression; 1440 visual check; keyboard focus smoke.
- **Acceptance criteria:** Migrated Chat files use semantic roles only (approved exceptions); bubble shape identical across themes; presence consistent; both themes pass contrast for actions/metadata/bubbles; 44 px targets remain; no behavior/real-time regression; no new heavy transitions; existing Chat/tablet E2E specs pass.
- **Complexity:** L.
- **Risks/rollback:** Highest chance of theme regressions, layout shift in composer, or test churn. Use feature-area commits and keep legacy remaps alive; revert any commit independently. If time is constrained, stop after all critical light defects and stabilize rather than forcing every token in Chat in one release.

### Phase 2.9 - Public marketing, application shell, final cleanup, and docs pass 2

- **Objective:** Finish remaining token/type cleanup outside authenticated content, remove compatibility layers only when safe, and make documentation match the final system.
- **Exact scope:** Public marketing/legal pages and `Marketing/SiteNavbar`/`SiteFooter`/`LegalLayout`: tokenize glow/rgba/CSS literals, remove root font overrides if any remain, standardize display/legal typography, 11-12 px micro-label policy; app shell nav active labels and 10 px labels; delete orphan `Home/Navbar.tsx`; after all areas are migrated, remove legacy `noir-*` tokens, palette-name light remaps, and unused semantic tokens; final `DESIGN.md`/`TOKEN-CONTRACT.md` sync. Do not redesign marketing IA or add product features.
- **Likely files:** `pages/HomePage.tsx`, `FeaturesPage.tsx`, `HowItWorksPage.tsx`, `SecurityPage.tsx`, `ArchitecturePage.tsx`, `TermsPage.tsx`, `PrivacyPage.tsx`, `NotFoundPage.tsx`; `components/Home/*` (active components only), `components/Marketing/*`, `components/LegalLayout.tsx`, `components/Navigation/*`, `layouts/AppLayout.tsx`; `index.css`; `DESIGN.md`; `docs/TOKEN-CONTRACT.md`; tests/guards.
- **Dependencies:** 2.5-2.8 complete. Do not remove legacy tokens/remaps until a scan shows zero unapproved raw palette consumers and full tests/visual checks pass.
- **Implementation strategy:** Migrate glows/shadows to effect tokens or `color-mix` against semantic tokens; replace CSS literals with variables; remove `font-sans` overrides after 2.1 alias is verified. Remove orphan navbar. Only then remove `noir-*` definitions and 38 palette remaps; update docs in the same PR as the removal. Extend static guards to forbid raw palette names/color literals outside token definitions (allowlist only documented exceptions). Keep guards scoped to class strings/token files to avoid false positives in prose/tests.
- **Tests/validation:** Full client lint/build/test, client E2E including contrast/touch/chat specs; full browser matrix at 1440/1024/768/390 both themes for public and app routes; count check raw palette = 0 (or only allowlisted identity tokens); verify no visual regressions in screenshots/spot checks; docs cross-check every role defined.
- **Acceptance criteria:** Global guards pass with documented exceptions only; no `noir-*`, raw palette utilities, or palette remaps remain outside identity token definitions/allowlist; all CSS colors live in theme/token declarations; typography floor/font aliases verified globally; public pages use Hanken and approved display roles; orphan code removed; `DESIGN.md` and `TOKEN-CONTRACT.md` agree with implementation; full validation suite passes.
- **Complexity:** M-L.
- **Risks/rollback:** Highest-blast-radius cleanup (removing remaps can unmask missed usages); do a scan + test first, remove in a dedicated commit, and keep a revert ready. Marketing visual changes should be reviewed separately from app shell cleanup.

### 11.7 Decisions requiring approval before implementation

1. **Semantic color role set and values.** Approve names (or alternatives) for `success`, `warning`, `danger`/`error`, optional `info`, `presence-online`/`offline`, `primary-soft`/`primary-border`, and `identity-*`, plus how they resolve in dark/light. Decide whether `error` is replaced by `danger` or retained as a compatibility alias. Owner: design + frontend.
2. **Typography mapping and scale.** Confirm `font-sans` = Hanken Grotesk; Geist = labels/metadata (replacing `font-mono` only where not truly monospaced); approve role names/sizes (display, auth hero, app page title, section title, body, label, metadata) and the 12 px functional floor/11 px uppercase label exception. Decide whether Settings/auth status headings follow the app page title role or documented exceptions.
3. **Shape and elevation.** Choose the canonical radius for controls, cards, dialogs/sheets, and message bubbles; decide whether in-page cards use tonal layering only or a subtle light-theme shadow, and whether overlays keep `shadow-2xl`. This resolves the dark/light bubble shape drift and Settings `shadow-xl`.
4. **Primitive adoption boundary.** Approve building a reusable `Button`, field recipe/`TextField`, card recipe (or Card), `PresenceDot`, and `EmptyState`/`ErrorState`, with the explicit rule that custom chat/menu/gesture controls stay local unless they fit. Confirm no new icon/UI dependency will be added.
5. **Scope of immediate light-theme hotfix.** Confirm 2.2 should add the new semantic roles and fix Settings/Chat states before the full area waves, rather than waiting for all migrations. (Recommended: yes.)
6. **Cleanup decisions.** Approve deleting the orphan `Home/Navbar.tsx` and pruning unused `secondary`/`tertiary`/`*-fixed`/`inverse-*` roles after checking consumers. Confirm whether public pages need a skip link in a separate accessibility initiative (not Phase 2).
7. **Validation environment.** Confirm the implementation phase should use the existing Playwright/E2E test stack and test-only fixtures/route mocks for success/warning/empty states rather than mutating the provided live account data.

---

## 12. Acceptance Criteria

### 12.1 Global Phase 2 acceptance criteria

Phase 2 is complete only when all of the following are true together:

- **Color contract:** Every application color is expressed through a documented semantic role or an explicitly approved identity/illustration exception. No raw Tailwind palette utility (`noir-*`, `emerald-*`, `green-*`, `slate-*`, `zinc-*`, `red-*`, `rose-*`, `amber-*`, `yellow-*`, `orange-*`, etc.) remains in application TSX outside the token contract/allowlist. No palette-name remaps remain in `html[data-theme="light"]`. Used tokens have light values or a documented exception.
- **Contrast:** Text and muted text meet >=4.5:1 on every semantic surface; solid/gradient actions meet >=4.5:1 at their default/hover/active stops; large heading gradients meet >=3:1; control outlines and focus rings meet >=3:1; outgoing bubble text meets >=4.5:1 in both themes. Verified on actual rendered states (including hover/selected/success/warning/error), not only token values.
- **Typography:** Public, Settings, auth, and authenticated app content render in Hanken Grotesk for content/headings; labels/metadata use Geist where specified; no page-level `font-sans` silently falls back to the OS stack. Functional text is >=12 px; 11 px is limited to the documented uppercase label role if retained; no 9/10 px functional text. App page titles follow one documented role; documented auth exceptions remain intentional.
- **Shared primitives:** Approved primitives/recipes are tokenized, meet 44 px/focus/contrast/disabled/loading behavior, preserve native or established accessible roles, and are adopted in the areas defined by the phases. No mass migration of custom controls for its own sake; every remaining local implementation is intentional.
- **Touch/focus/responsive:** 44 px minimum targets at 390 px for all audited auth and app routes (including login/register/forgot/reset/verify/confirm); global focus-visible indicator remains intact wherever `outline-none` is used; no horizontal overflow at 390/768/1024/1440; tablet single-pane chat and drawer behavior remain intact.
- **Visual consistency:** Outgoing/incoming bubble shapes are theme-independent; presence indicators use the shared sizes/roles; card/state surfaces follow approved recipes; empty/error/loading/success feedback is consistent and accessible; theme switching does not reveal light/dark-specific text or control failures.
- **Documentation:** `DESIGN.md` contains no contradiction with the contract or current implementation; `TOKEN-CONTRACT.md` is complete for used roles; `client/src/index.css` is the literal-value source; docs point to tests for enforceable rules. No volatile per-page pixel/class detail is documented.
- **Regression safety:** Existing tests pass (see Section 13.4); new guards/tests cover the failures found in this audit; no server/API/schema behavior changed; no new runtime dependency added.

### 12.2 Phase-specific gates

| Phase | Minimum gate before next phase |
|---|---|
| 2.0 | Approved decisions 11.7; docs reviewed; no code changes |
| 2.1 | Token contrast/coverage tests pass; fonts resolve as intended; no unexplained literal colors in theme blocks |
| 2.2 | Settings/Chat affected states measured >=4.5:1 (both themes); retired-pair guard/contrast specs in place |
| 2.3 | Primitive tests pass (44 px, focus, roles, loading/disabled); API reviewed against pilot needs |
| 2.4 | Discover + Friends migrated with zero unapproved raw palette classes; both themes/widths verified; pilot findings folded back into primitives |
| 2.5 | Groups + Feed migrated; state components consistent; tests/visual checks pass |
| 2.6 | Profile migrated; dense layout/wrap checks pass; inline-edit behavior unchanged |
| 2.7 | Auth has zero sub-44 targets; Settings/Auth contrast and field/button adoption pass; heading/elevation cleanup done |
| 2.8 | Chat migrated or all critical defects fixed + remaining exceptions documented; chat/tablet E2E pass; chat behavior unchanged |
| 2.9 | Raw palette count zero (or allowlist only); remaps/unused tokens removed; global guards pass; full suite + browser matrix pass; docs final |

### 12.3 Evidence package for each phase

Record in the implementation PR/commit notes:

- Before/after counts for the affected scan patterns (raw palette, sub-12 px text, native/shared component uses if applicable, literal colors).
- Contrast measurements for changed states in both themes (element, fg/bg, ratio).
- Computed font family/size checks for changed typography.
- Touch-target results at 390 and overflow checks at the requested widths.
- Screenshots or DOM measurements for the changed routes/states in dark and light.
- Commands actually run and their results. Do not mark a gate complete because a token or component exists; mark it complete only after the rendered behavior is verified.

---

## 13. Testing and Browser Validation Strategy

### 13.1 Static/unit tests

Existing files to extend (not replace):

- **`client/src/__tests__/tokens.test.ts`**: add every approved semantic role/pair, gradient samples if applicable, `error`/`danger` light behavior, presence/identity on-color contrast, and a completeness assertion that every declared color token has either light behavior or an explicit documented exception. Consider a usage/declaration test that fails on unused declared tokens unless listed in an allowed intentional-alias list.
- **`client/src/__tests__/primaryPairs.test.ts`**: retire only exact known-dangerous combinations, e.g. `bg-emerald-500 ... text-zinc-950`, `bg-emerald-* ... text-white/on-accent` where not using the primary recipe, `bg-primary-container ... text-white`, and raw role pairs after migration. Keep patterns line-based and allow explicit tokens. Do not write a regex that guesses contrast from arbitrary class combinations.
- **`client/src/__tests__/hexColors.test.ts`**: rename/expand to cover color literals consistently. During 2.1/2.9, add checks for `rgb()/rgba()/hsl()` in TSX and literal colors in `index.css` outside theme declarations; stage the extension after migration so the baseline is not left failing. Keep a narrow allowlist for documented identity/illustration data.
- **New/extended primitive tests:** `Button.test.tsx` (sizes/min height, loading/disabled, icon label), field/TextField tests (44 px default, hint/error describedby, disabled, label), `EmptyState`/`ErrorState`/`PresenceDot` behavior tests. Existing `Dialog`, `ConfirmDialog`, `Select`, `ThemeToggle`, `TextField`, `AuthTheme`, `CallModal` tests remain regression coverage.
- **New guard for font usage:** a test that asserts public/Settings roots do not contain `font-sans` overrides once the alias exists, or a rendered/component test checking computed class decisions; prefer a Playwright computed-style check over brittle source regex where feasible.
- **Keep existing focus/touch unit tests green.** `touchTargets.test.tsx` does not cover all rendered auth components; E2E is the authoritative viewport check.

### 13.2 Playwright/E2E tests

- **`client/e2e/specs/theme-contrast.spec.ts`** (both themes, 1440 initially and one mobile spot):
  - Expand auth coverage to register/forgot/reset/verify/confirm where test fixtures/URLs are reachable without sending email; use test-only route interception for success/error states where the real flow would mutate data.
  - Add Settings: default active tab, save button default/hover, success/error/warning banner states (route mocks or component fixture), mobile tabs at 390.
  - Add Chat: open header menu, selected/hover menu item, search/room state, outgoing/incoming bubble text, presence/suggestion actions.
  - Add Discover/Friends/Feed/Groups: active chips/tabs, primary/secondary action, empty/error retry, success banner.
  - Test focus outline contrast for representative controls in both themes.
- **`client/e2e/specs/touch-targets.spec.ts`**: keep existing app routes; add `/login`, `/login?mode=register`, `/forgot-password`, `/reset-password` (where reachable), `/verify-email`, `/confirm-email-change` at 390 with the same helper; add chat composer/header when a room is available. Exclude only intentional 1x1 skip links/sr-only elements.
- **Existing `chat-tablet.spec.ts`, `chat.spec.ts`, `friends.spec.ts`**: must remain green; extend tablet check to 1024 px boundary if it is not already covered elsewhere.
- **Potential new `design-consistency.spec.ts`**: check computed font families for `body`/main H1 on marketing, Settings, Discover/Feed, auth (Hanken); check both themes produce the same bubble border-radius/corner rule; check presence dot size/role in card contexts. Keep assertions behavior/computed-style based, not snapshot-the-whole-DOM.
- **Fixtures:** use the existing E2E server seeded account and route mocks for states that would otherwise require writes (success banners, empty/error lists, group creation). Do not mutate the provided production-like test account; do not add backend work for Phase 2.

### 13.3 Browser validation matrix

At minimum after each area wave and fully at 2.9:

| Axis | Values |
|---|---|
| Widths | 1440x900, 1024x768, 768x1024, 390x844 |
| Themes | dark (canonical), light |
| Public routes | `/`, `/features`, `/how-it-works`, `/security`, `/architecture`, `/terms`, `/privacy`, `/login`, `/login?mode=register`, `/forgot-password` |
| Authenticated routes | `/chat` (room selected + empty/list state), `/feed`, `/discover`, `/discover/groups`, `/friends`, `/profile`, `/settings` (Account, Security, Appearance, Notifications, Danger), representative dialogs/sheets |
| State variants | Empty, loading, error/retry, success, warning, selected/hover/focus, long localized content (pt-BR/es/fr), long user names/bios, mobile drawer open/closed |

Checks: no horizontal overflow; no clipped text/controls; 44 px targets; focus visible and not obscured; contrast thresholds; computed font family/size hierarchy; consistent bubble/card/presence geometry; theme correctness in both directions. Phase 1 already validated major responsive/accessibility behavior; do not redo that audit wholesale, only regression-check the surfaces touched.

### 13.4 Commands (for implementation, not run during planning)

Use the existing project scripts from the repository root/client:

- `npm --prefix client run lint`
- `npm --prefix client run build` (runs `tsc -b`, Vite build, and prerender; the closest existing typecheck command)
- `npm --prefix client test` (Vitest unit/component projects)
- `npm --prefix client run test:e2e` (Playwright config starts its own E2E server/client on ports configured in `playwright.config.ts`; do not point it at the production-like local services unless intentionally reusing)
- `npm run test:client` / `npm run test:server` from root if changed files overlap; server changes are out of scope.

No server test changes should be necessary. If an E2E fixture requires a server-side test-only change, treat it as a separate approval item because backend changes are out of scope.

### 13.5 Test data and limitations

- The live provided accounts are read-mostly; success/warning/error states that require mutation should be tested with component tests or Playwright route interception, not by writing to those accounts.
- The E2E seed (`alice@e2e.com` etc.) and existing helpers are the preferred authenticated fixture. Do not commit credentials or `.env` changes.
- Calls, email delivery, push notifications, and real-time multi-user events are not required to be re-tested for Phase 2 except regression smoke tests if touched. No new backend infrastructure is introduced.

---

## 14. Risks and Mitigation

| Risk | Likelihood / impact | Mitigation | Rollback |
|---|---|---|---|
| Color migration changes visual meaning (success vs primary vs presence flattened) | Medium / high | Classify by intent before replacement; preserve identity/state roles; pilot Discover/Friends | Area-sized commits; revert per area |
| Removing palette remaps breaks missed screens | Medium / high | Remove only after zero-consumer scan; keep remaps until 2.9; run full dark/light matrix | Revert the single remap-removal commit; restore old block temporarily |
| Font alias changes text metrics, causes wrapping/overflow | High / medium | Ship font alias in its own 2.1 commit; test 390/768/1024/1440 and pt-BR/es/fr; visual diff public/Settings | Revert alias commit; component changes independent |
| Shared primitive over-abstraction or API churn | Medium / medium | Build minimal recipes first; require 2.4 pilot before rollout; leave custom controls local | Revert primitive commit before adoption; adapt in pilot |
| Auth touch-target enlargement pushes CTA below fold/clips | Medium / medium | Prefer padding/pseudo hit areas where visual size stays compact; check 390x844 and short heights; preserve card spacing | Revert per auth component; keep tab/input min height fix only |
| Settings/Chat light fix introduces hover/focus contrast regressions | Low-medium / medium | Compute visual contrast on rendered default/hover/focus states; keep focused tests; verify in both themes | Revert component states; token values separately revertible |
| Static guards become brittle or block valid identity/decorative colors | Medium / medium | Scope patterns to class strings/tokens; allowlist documented identity/illustration exceptions; prefer behavior tests for contrast | Relax/remove over-broad rule; keep behavior tests |
| Test fixtures require production-account writes or backend changes | Medium / medium | Use component tests/route interception/E2E seed; no backend changes; escalate only if unavoidable | Keep state tests at component level |
| Scope creep into UX/product improvements | High / medium | Gate Phase 2 list against Section 15; document product items for later; reject unrelated IA/flow changes | Split into separate initiative |
| Time spent on 267 native buttons / 209 SVGs with low payoff | Medium / medium | Do not mass-migrate; target repeated primary/secondary form actions and functional icons only; leave custom chat/marketing controls | Defer remaining local implementations; document exceptions |

---

## 15. Explicitly Deferred Work

These items are outside Phase 2 unless a direct dependency is discovered and separately approved:

- **New product features:** Activity/notification inbox, Quick Switcher/command palette, new messaging/friendship functionality, call companion features, AI feature changes.
- **Information architecture/navigation:** reducing mobile nav below six items, moving Feed/Discover/Friends, Settings routing/deep links, settings tabs URL state, new settings sections.
- **Product UX flows from the historical audit:** one-step registration/deferred profile (UX-03), Discover Groups empty-state CTA, Discover action hierarchy, unified profile edit/completion, Light/Dark/System selector, register title/meta beyond typography role, 404 signed-in CTA, search shortcut platform label, conversation triage actions, notification inbox, public skip link (separate accessibility initiative unless approved). Settings routing/deep links and theme-selector semantics are deferred; Settings heading dedupe and elevation cleanup remain in scope as DS-16.
- **New visual direction:** complete redesign, new palette/font/identity, marketing hero re-conception, decorative motion overhauls, new icons library/dependency.
- **Backend/server changes:** new endpoints, data models, socket events, email/push changes, test-server behavioral changes beyond approved test-only fixtures.
- **Broad animation redesign:** animation-token architecture beyond the small DS-17 hygiene fixes; call visualizer redesign; choreography work.
- **Feature-level accessibility re-audit:** do not repeat Phase 1 modal/focus/touch work; new issues found during migration may be fixed only if caused by the touched surface, otherwise logged separately.
- **Data visualization tokens/charts:** no chart implementation was found in current scope; define later alongside a real chart feature.

---

*End of Phase 2 planning document. This document was created in Plan Mode; no application files were modified.*


