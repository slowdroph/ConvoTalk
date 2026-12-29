# ConvoTalk — UI/UX Product Audit

**Date:** 2026-12-27
**Auditor role:** Senior Product Designer / UX Researcher / Design Engineer
**Scope:** Public marketing site, authentication flows, and authenticated application (Chat, Feed, Discover, Discover Groups, Friends, Profile, Settings, calls via code review), in dark and light themes, at desktop (1440), tablet (768), and mobile (390).
**Status:** Audit only — no application code, design tokens, or `DESIGN.md` were modified.

---

## Method & Evidence

| Source | What was used |
|---|---|
| Live application | Existing local stack (`client` on `:5173`, server on `:3001` in `production` mode, MongoDB on `:27017`). No environment files or configs were changed. |
| Browser automation | Playwright MCP: navigation, screenshots, computed-style measurements, focus/Tab tests, viewport resizing, dark/light toggles. |
| Source inspection | `client/src/**`, `DESIGN.md`, `AGENTS.md`, `client/src/index.css`, `client/vite.config.ts`. |
| Design skills | `ui-ux-pro-max`, `emil-design-eng`, `frontend-design`, `web-design-guidelines`, `learn-taste` (read directly from `.agents/skills/`), plus principles from `improve-animations`. |
| Screenshots | Stored in [`docs/design/screenshots/`](./screenshots/). Referenced by file name throughout. |

### Test environment notes

- The local server was already running with `NODE_ENV=production` against a local MongoDB and reported `{"status":"ok","mongodb":"ok"}`. No dependency was started, installed, or reconfigured.
- The provided test account (`wibih79724@epaiy.com`) was used read-mostly. Only one write-like operation was attempted and it was not performed: no messages were sent, no friend requests were issued, no profile data was changed. A destructive confirmation dialog was opened on `/chat` only to inspect focus behaviour and dismissed without confirming.
- Locale: the browser resolved to `pt-BR` in subsequent visits and English in the first session. Both were observed; UI copy quoted in this report is the English locale unless noted.

### Limitations (explicitly not verified live)

1. **Audio/video calls** — require a second online account and camera/microphone permissions. Findings about `CallModal` are **code-derived**, not visually verified. No call was placed.
2. **Friend request lifecycle** (send/accept/reject), **real-time incoming messages/typing**, **push notifications**, and **email delivery** (verification, password reset, email change) were not exercised to avoid mutating account data or contacting third parties. UI for the resulting states (pending, accepted, offline banner, verified banner) is described from code only.
3. **Threads, pinned messages, message search results, export dialog, group info/settings dialogs** were inspected in source but not opened for every variant.
4. **Registration** was observed only at Step 1; Steps 2–4 were read from `RegisterForm.tsx`, not stepped through (would create an account or trigger validation on an existing email).
5. Contrast ratios were computed from rendered colors or token hex values using the WCAG 2.x relative-luminance formula. Where the live page used `oklch()` gradients, the nearest resolved token values were used and are noted as such.

### Classification key

Each finding is tagged with a **type** so that usability defects are not confused with taste:

- **UX** — actual usability / information-architecture / flow problem.
- **A11Y** — accessibility conformance or assistive-technology problem.
- **VIS** — visual consistency or design-system drift (implementation ≠ documented system).
- **RSP** — responsive behaviour problem.
- **AEST** — subjective aesthetic opportunity (not a defect unless stated).
- **OPP** — additive product opportunity (competitive / differentiation).

**Priority**

- **P0** — critical accessibility or usability issue affecting primary tasks in a supported theme.
- **P1** — high-impact improvement affecting a large share of users or a core flow.
- **P2** — important refinement with moderate reach.
- **P3** — polish / nice-to-have.

**Complexity:** **S** (≤1 day), **M** (1–3 days), **L** (3–7 days), **XL** (cross-cutting, needs design + code coordination).

---

## A. Executive Summary

### Overall assessment

ConvoTalk is a **visually coherent, genuinely functional product** with a stronger baseline than most pre-release chat applications. The "Vibrant Noir Chat" dark identity is applied consistently enough that the marketing site and the app feel like the same product; the green-tinted surface system is calm and legible; the three-pane chat layout is immediately understandable; and the dark theme works well at desktop and mobile sizes. Interactions already show care: `:active` scale on buttons (`Button.tsx`), a shared `Dialog` with Escape handling and focus restore, transitions that avoid `transition-all`, and a global reduced-motion rule. The product is close to feeling "finished" in the dark theme.

The problems that hold it back are **not primarily visual taste**. They are:

1. **Accessibility debt that is measurable and systematic.** Primary calls-to-action across Discover, Friends, Settings and authentication render white text on mid-green at **3.1–3.8 : 1**, below WCAG AA. In light mode, the brand primary `#59e07b` is used as *text* on a near-white page at **1.62 : 1**, including the hero heading. Design tokens that already fix this (`on-primary: #003915`, 7.75 : 1) exist in `DESIGN.md` and `index.css` but are not what components consume.
2. **Light mode is partially a different product.** The logged-in app adapts reasonably well, but the entire authentication surface ignores the theme (hard-coded `#131c13` backgrounds), and public marketing pages inherit a light-green-on-white primary that is barely visible. `DESIGN.md` never mentions light mode at all.
3. **A design system that is documented twice and implemented three times.** The YAML front-matter and the prose of `DESIGN.md` disagree on the palette and on primary buttons. The codebase then mixes semantic tokens (`surface-container-*`, `primary`), legacy `noir-*` tokens (1,217 usages), and raw Tailwind `emerald-*` / `green-*` / `zinc-*` utilities (878 `emerald-` usages), plus 62 hard-coded hex colours in TSX. Sharing a `Button` component is effectively abandoned: **7 uses across 3 files versus 268 raw `<button>` elements**.
4. **Several product-level UX gaps versus the category bar set by Discord, Slack and Telegram.** There is no in-app notification/mention inbox, no Ctrl/⌘+K command palette despite marketing promising one, no conversation context actions (pin, mute, archive, mark unread), and the onboarding promise "Get started in seconds" is contradicted by a four-step registration wizard.
5. **Specific responsive defects.** At 768–1023 px the chat view becomes a 50/50 split (conversation list 340–420 px next to a 384 px message pane) *and* shows the mobile bottom navigation. Touch targets on Profile, Settings, Discover and Friends are commonly 16–40 px tall instead of 44 px.

None of this requires a rewrite. The architecture is sound; the fixes are mostly token adoption, component consolidation and targeted flow changes.

### Quality snapshot

| Dimension | Dark (canonical) | Light | Notes |
|---|---|---|---|
| Visual identity & cohesion | **Good** | **Mixed** | Identity holds in the app; marketing leans on generic SaaS patterns (AEST-01/02). Auth ignores light mode; public light contrast is broken. |
| Typography & hierarchy | **Fair** | **Fair** | Strong display type on marketing; app drifts into 9–12 px text (216 uses of 9–11 px). Documented type scale is not the one implemented. |
| Colour & contrast | **Fair** | **Poor** | Primary CTA contrast fails AA; light primary text is 1.62 : 1 on white. Token-level fix already exists. |
| Navigation & IA | **Fair** | **Fair** | Clear rail + bottom nav; 6 mobile tabs; Feed / Friends / Discover / Profile-Wall overlap; Settings tabs not deep-linkable. |
| Messaging experience | **Good** | **Good** | Solid composer, grouping, dividers, optimistic states. Missing conversation management and a global quick switcher. |
| Responsive behaviour | **Fair** | **Fair** | Mobile chat is strong; tablet is the weak breakpoint; touch targets under-sized. |
| Accessibility | **Fair** | **Poor** | Good aria-label coverage (188), focus restore in `Dialog`/`ImageLightbox`; missing focus traps, unnamed switch, blank titles, small targets, tiny text. |
| Component architecture | **Fair** | — | Good primitives exist (`Dialog`, `DropdownMenu`, `Tooltip`, `Select`, `Button`) but adoption is inconsistent. |
| Motion & feedback | **Good** | **Good** | Sensible durations, active press scale, reduced-motion rule present. Blunt "0.01ms everything" approach and some decorative loops. |

### Top 10 issues to act on (in order)

| # | ID | Issue | Priority |
|---|---|---|---|
| 1 | A11Y-01 | White text on primary green fails WCAG AA on primary CTAs (3.13–3.77 : 1); the token meant to fix it is unused | **P0** |
| 2 | A11Y-02 | Light mode: `#59e07b` brand primary used as text on `#f8fafc` = **1.62 : 1** (public pages) | **P0** |
| 3 | A11Y-03 / VIS-04 | Auth pages ignore light theme and use hard-coded dark hex; placeholder contrast 2.87 : 1 | P1 |
| 4 | RSP-01 | 768–1023 px chat: 50/50 split leaves ~384 px for messages and shows bottom nav | P1 |
| 5 | A11Y-04 | No focus trap / background inert / scroll lock in `Dialog`; 8 bespoke modal implementations diverge | P1 |
| 6 | A11Y-05 | Touch targets as small as 16 px tall on mobile Profile, 30 px Settings tabs, 40 px Discover CTAs | P1 |
| 7 | VIS-02/03 | `DESIGN.md` prose ≠ YAML ≠ implementation; three token families + raw palette overrides | P1 |
| 8 | UX-01 / OPP-02 | No in-app notification/mention inbox; notifications only via push/badges | P1 |
| 9 | UX-03 / OPP-07 | 4-step registration contradicts "Get started in seconds" | P1 |
| 10 | UX-02 / OPP-01 | "Smart search ⌘K" is a message-only search that always shows ⌘K, even on Windows | P2 |

### What is already working well

- **Dark theme surfaces**: green-tinted tonal tiers (`#0e150e` → `#2f372f`) give depth without heavy shadows, and the dot-grid chat backdrop is subtle and distinctive in both themes.
- **Desktop chat information architecture**: 76 px rail → 340–420 px conversation list → fluid chat is legible at a glance. Grouped composer toolbar, day dividers, system events and read receipts are well handled.
- **Mobile chat**: single-pane conversation with a compact composer ("+" to reveal tools) and a 6-item bottom nav is usable and thumb-friendly; safe-area padding is respected.
- **Shared primitives that are genuinely decent**: `Dialog` (autofocus, Escape, focus restore, `aria-modal`, `aria-labelledby`), `ImageLightbox` (focus trap), `DropdownMenu` (viewport-aware positioning, Escape, outside click), `Tooltip` (touch-aware).
- **Motion discipline in the main app**: no `transition-all` (0 occurrences), `enabled:active:scale-[0.97]` on buttons, short 150–250 ms popovers, a global `prefers-reduced-motion` rule.
- **Empty states are generally written as invitations** ("Be the first to share something on the feed", "Choose up to 20 interests…"), not vague dead ends.
- **Confirmation dialogs exist** for destructive actions (`ConfirmDialog`), and Settings separates "Danger Zone" consistently in both themes.

---

## B. Page-by-Page Analysis

Screenshot naming: files live in `docs/design/screenshots/`. Desktop captures are 1440×900, tablet 768×1024, mobile 390×844.

### B.1 Public site

#### Home `/` — `HomePage.tsx` (1,450 lines)

| | |
|---|---|
| **Screens** | `home-dark-1440.png`, `home-light-1440.png`, `home-mobile-390.png` |
| **Strengths** | Strong headline typography and spacing; the live-looking chat preview grounds the product immediately; feature strip, feature grid, interactive preview, and second feature band form a clear narrative. Mobile collapses cleanly with no horizontal overflow (`scrollWidth 375 = clientWidth 375`). |
| **Weaknesses** | **A11Y-02**: in light mode the accent phrase of the H1 renders `#59e07b` on `#f8fafc` — 1.62 : 1; the hero's defining line is effectively invisible. **AEST-01/02**: centred two-line headline with a green final phrase, uppercase eyebrow chips ("WebRTC Calls & PWA Enabled"), and a macOS-style three-dot window mock are the most template-like parts of the product. **AEST-04**: the preview shows a stale filler message and macOS traffic-light chrome rather than a ConvoTalk-specific capability. |
| **Opportunities** | Make the preview the signature moment: real presence, latency ("12 ms"), typing indicator, reaction, and a call state — the things that differentiate ConvoTalk from "another chat app". Replace the developer badge with a user-benefit line. |

#### Features `/features` — `FeaturesPage.tsx` (532 lines)

| | |
|---|---|
| **Screens** | `features-dark-1440.png` |
| **Strengths** | Well-structured long-form page (5,481 px tall) with repeated CTA pairs; consistent with the home hero. |
| **Weaknesses** | Repeats the home hero pattern (eyebrow chip → green-accented H1 → CTA pair → cards), so the first ~700 px of the two pages are hard to distinguish. Feature claims mix user benefits with implementation terms ("WebSockets", "WebRTC", "δ"). In light mode inherits A11Y-02 (`text-primary` used 9×). |
| **Opportunities** | Open with a comparison or capability matrix (Chat / Groups / Calls / Files / Offline) rather than another centred hero; show real UI for calls, threads and file previews instead of icon cards. |

#### How it works `/how-it-works` — `HowItWorksPage.tsx` (221 lines)

| | |
|---|---|
| **Screens** | `how-it-works-dark-1440.png` |
| **Strengths** | Clear 5-step numbered journey ("Create your account → …"); numbered markers are legitimate here because the content is genuinely sequential. |
| **Weaknesses** | "Get started in seconds" conflicts with a 5-step story and a 4-step registration wizard (UX-03). Same template eyebrow/headline/cards rhythm. |
| **Opportunities** | Align the step count with the actual flow after onboarding is shortened. Use one continuous product screenshot per step instead of generic cards. |

#### Security `/security` and Architecture `/architecture`

| | |
|---|---|
| **Screens** | Not individually captured; DOM metrics recorded (`/security` 1,993 px tall, `/architecture` 2,704 px tall). |
| **Strengths** | Dedicated trust pages are rare for this product category and give ConvoTalk a credible commercial posture. Consistent dark layout, titles and metadata present. |
| **Weaknesses** | They are developer-facing pages inside a consumer-facing product; navigation labels "Security" and "Architecture" sit at the same level as "Features" and consume prime navbar space. Light mode inherits A11Y-02 (`text-primary` used 5× on Architecture). |
| **Opportunities** | Consider folding Architecture into Security or moving both under a "Trust" / "Engineering" menu item; add the security posture summary to the footer and auth screens instead of top-level marketing nav. |

#### Legal `/terms`, `/privacy`

| | |
|---|---|
| **Screens** | Not individually captured; long pages (4,644 px and 5,254 px) with shared `LegalLayout`. |
| **Strengths** | Last-updated is derived from git (`vite.config.ts` `legalLastUpdated`), which is a thoughtful detail. Shared layout keeps legal pages consistent with the brand. |
| **Weaknesses** | `LegalLayout.tsx` uses `text-primary` **15×** and `SiteFooter.tsx` **14×**, so light mode inherits A11Y-02 on links, headings and footer accents. Very long documents with no in-page table of contents or "back to top" affordance (not observed in layout code paths inspected). |
| **Opportunities** | Sticky section index on desktop, collapsible sections on mobile, and a plain-language summary box at the top. |

#### 404 `/nonexistent-page` — `NotFoundPage.tsx`

| | |
|---|---|
| **Screens** | `not-found-dark-1440.png` |
| **Strengths** | Clean, centred, adequate copy ("The link may be broken…"), two CTAs. |
| **Weaknesses** | Static "Sign in" CTA is shown regardless of auth state; bare background offers no way back to useful content beyond home. |
| **Opportunities** | For signed-in users, offer "Back to chat"; add the most recent conversation or a search box. |

### B.2 Authentication

#### Login `/login` — `LoginPage.tsx`, `LoginForm.tsx`

| | |
|---|---|
| **Screens** | `login-dark-1440.png`, `login-light-1440.png`, `login-mobile-390.png` |
| **Strengths** | Polished split layout: brand promise + live chat illustration on the left, focused card on the right. Segmented "Log in / Sign up" tabs; password visibility toggle; "Forgot your password?" placed next to the field it relates to. Mobile drops the marketing column and keeps the form above the fold. |
| **Weaknesses** | **VIS-04 / A11Y-03**: with `data-theme="light"`, the page remains fully dark (hard-coded `bg-[#131c13]/90`, `bg-[#00a84b]`, `text-white`, `placeholder-zinc-500` in `LoginForm.tsx:63,92`, `AuthSubmitButton.tsx:27`). Placeholder `zinc-500` on `#131c13` measures **2.87 : 1** (observed), below the 4.5 requirement and below `DESIGN.md`'s own placeholder spec (`#949BA4`). **A11Y-01**: the "Log in" button is white on `#00a84b` = **3.13 : 1**. The "Operational network connected" pill is internal-sounding jargon for a login screen (hidden on mobile, which is good). |
| **Opportunities** | Make the status pill meaningful ("Connected · 18 ms" is a brand opportunity, see OPP-04) or move it to the footer. Add "Continue with…" nothing new — the product has no SSO, so instead reduce friction by pre-filling state after a password reset. |

#### Sign up `/login?mode=register` — `RegisterForm.tsx` (751 lines)

| | |
|---|---|
| **Screens** | `register-dark-1440.png` (captured 400 ms after load, mid fade-in) |
| **Strengths** | Progress indicator ("Step 1 of 4"), split of account setup vs profile enrichment, clear field grouping. |
| **Weaknesses** | **UX-03**: four wizard steps (Account, About, Location, Languages — `STEPS` at `RegisterForm.tsx:48-65`) stand between a user and their first message while the product promises "Get started in seconds". On mobile a 4-step form inside one card means four sequential validation gates. The page `<title>` remains **"Log in | ConvoTalk"** in register mode (observed), and at 400 ms after `networkidle` the whole card is still near-invisible because of the entrance animation — a slow, low-contrast first paint that reads as "broken" on slow devices/connections. |
| **Opportunities** | Create the account in one step (name, email, password) and move About/Location/Languages into a skippable post-signup "Complete your profile" checklist. See OPP-07. |

#### Forgot password `/forgot-password`, Reset password, Verify email, Confirm email change

| | |
|---|---|
| **Evidence** | Shared auth primitives; `ResetPasswordPage.tsx:204,236` repeats the hard-coded `bg-[#131c13]/90 … placeholder-zinc-500 … focus:outline-none` input recipe. `/forgot-password` title is "Reset password | ConvoTalk" (observed). |
| **Strengths** | Focused single-purpose screens; consistent with login. |
| **Weaknesses** | Inherit A11Y-03 (theme-ignorant surfaces, low-contrast placeholder) and VIS-04. These screens were not visually inspected in both themes; the finding is code-derived and high-confidence. |
| **Opportunities** | One shared `AuthLayout` + `TextField` primitive with theme tokens; a "check your email" state with resend timer. |

### B.3 Authenticated application

Shared shell: `AppRail.tsx` (desktop-only `lg:flex`, 76 px, text labels at **10 px**), `AppBottomNav.tsx` (`lg:hidden`, fixed, 64 px + safe area, 6 items), `MobileHeader`, `AppFooter`. Navigation items: Chat, Feed, Discover, Friends, Profile, plus Settings in the rail/bottom nav (`navigation.ts`).

#### Chat `/chat`, `/chat/:roomId` — `ChatPage.tsx`, `Sidebar.tsx`, `ChatWindow.tsx`, `MessageInput.tsx`, `MessageBubble.tsx`

| | |
|---|---|
| **Screens** | `chat-dark-1440.png`, `chat-light-1440.png`, `chat-tablet-768.png`, `chat-mobile-390.png` |
| **Strengths** | The strongest screen in the product. Three-pane desktop layout is clear; conversation rows show avatar, presence dot, preview, time, unread count and mention styling; active row uses a green left bar and tinted surface. Day dividers, system-event pills, grouped bubbles, read receipts (`✓✓ Read`) and timestamps are well judged. The composer groups attach / emoji / AI tools in a tray, supports typing, and reveals tools behind a `+` on mobile, which keeps the mobile composer to one row. `Ctrl+1…9` room shortcuts exist (`ChatPage.tsx:201-209`). Ctrl/⌘+K focuses the message search (`Sidebar.tsx:54`). |
| **Weaknesses** | **UX-02**: the search field's keycap always renders `⌘K` (`Sidebar.tsx:178`) although Windows/Linux use Ctrl; the shortcut only focuses message search, and the marketing copy promises "Smart search ⌘K … messages, contacts and information … quick commands". **UX-05**: the conversation list exposes no per-row actions (pin, mute, archive, mark unread, leave); management is buried in the chat header. No right-click/long-press context menu. **RSP-01**: at 768–1023 px the list is a static 340–420 px column next to the chat while the bottom nav also appears. **VIS-04**: outgoing bubbles use `dark:from-emerald-950 … via-[#0a351a]` (`MessageBubble.tsx:308,384`) rather than a token. **A11Y-08**: the document title is empty or the generic "ConvoTalk" (no room name). **Visual**: on desktop the dot-grid chat background is pleasant but a single-message conversation leaves an enormous empty field; an empty-chat state is absent when a room has no messages beyond system events. |
| **Opportunities** | OPP-01 quick switcher; OPP-03 conversation triage; show room name in `document.title`; an "unread divider" and "jump to first unread". |

#### Feed `/feed` — `FeedPage.tsx`, `FeedComposer.tsx`, `PostCard.tsx`

| | |
|---|---|
| **Screens** | `feed-dark-1440.png` |
| **Strengths** | Clear three-column layout at desktop: profile summary + filter nav (All / Popular / Media / My Posts / Saved), composer + feed, suggested members + trending topics. "No posts yet / Be the first to share something" is a good empty state. |
| **Weaknesses** | **A11Y-08**: `document.title` is empty on `/feed` (observed). The page is not mentioned in the user-stated capability list, yet it occupies a top-level nav slot and shares social semantics with Profile's "Wall" — two posting surfaces with different models (global feed vs profile wall). In light mode the disabled-looking "Publish" button (`bg-emerald-100 … text-slate-900` / tinted green) loses contrast (observed in `profile-light-1440.png` for the same pattern). Right rail "Suggested Members" offers only an icon-only chat button (aria-label present, 40×40 target). |
| **Opportunities** | Decide the Feed's job: community discovery vs friends' updates; if kept, surface follow/interest targeting and surface feed activity in the notification inbox. |

#### Discover `/discover` — `DiscoverPage.tsx`, `features/discover/*`

| | |
|---|---|
| **Screens** | `discover-dark-1440.png`, `discover-mobile-390.png` |
| **Strengths** | Clear heading and purpose statement; People / Groups tabs; search by name or ID; filter panel on desktop, `Filters (n)` sheet on mobile; sort control; rich person cards (avatar, country flag, city, last seen, bio, interest tags, speech language); "Showing 3 people" count and end-of-list message. Mobile layout reflows well, filters collapse to a single button. |
| **Weaknesses** | **A11Y-01**: "Add friend" is `rgb(0,168,75)` with white 12 px text — **3.13 : 1** and a 40 px tall target. **UX-08**: every card's dominant action is "Add friend", while "Chat" (the lower-commitment action) is ghost-styled; no contextual state visible for existing friends. Copy "Last seen on 12/23/2026" is verbose and ambiguous (US format in an i18n app). "You have reached the end of the list" is clipped at the bottom edge and rendered in very low-emphasis text. **UX-09**: Discover contains both people and groups while Friends duplicates people discovery via its "Find people" button and growth banner. |
| **Opportunities** | OPP-06 contextual card actions, shared-interest chips, concise relative "Last seen". |

#### Discover Groups `/discover/groups`

| | |
|---|---|
| **Screens** | `discover-groups-dark-1440.png` |
| **Strengths** | Reuses the Discover shell and tab state; appropriate empty state title. |
| **Weaknesses** | **UX-07**: the empty state says "No public groups yet — Create a public group so others can find it." but offers **no button** to create one, and the group creation entry point lives only in the chat sidebar ("Create group"). Filters panel ("Interests", "Activity") stays fully rendered above the empty result, which adds noise. |
| **Opportunities** | Put a "Create a public group" CTA in the empty state; show a preview of what public groups look like. |

#### Friends `/friends` — `FriendsPage.tsx`

| | |
|---|---|
| **Screens** | `friends-dark-1440.png` |
| **Strengths** | Tabs with counts (Friends / Incoming / Outgoing), friend search, rich friend card, clear "Find people" CTA, growth banner linking to Discover. Confirm-on-remove uses `ConfirmDialog`. |
| **Weaknesses** | **A11Y-01 / A11Y-05**: "Message" is white-on-green 233×40 px; all tabs and CTAs are 40 px tall. Incoming/Outgoing tabs sit at 0 with no explanatory empty copy unless clicked (not verified). **UX-09**: "Find people" sends users to Discover while Discover's People tab already offers the same search — the separation between "manage relationships" and "find people" is blurred. |
| **Opportunities** | Add a compact "Requests" preview or inline empty hints in the tab labels; show mutual friends/context. |

#### Profile `/profile`, `/profile/:userId` — `ProfilePage.tsx`, `features/profile/*`

| | |
|---|---|
| **Screens** | `profile-dark-1440.png`, `profile-light-1440.png` |
| **Strengths** | Editorial left card (cover gradient, circular avatar, name, age chip, ID with copy, location, gender, language meters) is attractive and gives the product its most "designed" page. Right side uses tabs (About & Interests / Posts / Photo Gallery) with counts, empty-state invitations, language proficiency bars, "Member Since" and "Last Seen" stat tiles. Light theme adapts well here. |
| **Weaknesses** | **A11Y-05**: measured on 390 px: "Edit" links are **39×16 px** (status, details, languages, bio, interests, photo), "Copy ID" 90×23, "Select interests" 83×16, tabs 36 px tall — 17 of 33 interactive elements are under 44 px. **UX-11**: six separate inline "Edit" affordances fragment editing; users must discover which of the six controls edits what. **VIS**: "Share profile" is styled as a button with a dotted underline that appears disabled; "Edit" repeats in green at the far right of every section, competing with "Hobbies & Interests" and "About Me" headings. On an empty profile, the page is almost entirely invitations to edit, with no guidance on why completion matters (discoverability). |
| **Opportunities** | OPP-08 single "Edit profile" mode or a completion checklist ("Add a bio to help people find you — 2 min"). |

#### Settings `/settings` — `SettingsPage.tsx` + `components/Settings/*`

| | |
|---|---|
| **Screens** | `settings-dark-1440.png`, `settings-appearance-dark-1440.png`, `settings-light-1440.png`, `settings-tablet-768.png`, `settings-mobile-390.png` |
| **Strengths** | Persistent category subnav (Account & Profile / Preferences / Advanced), red Danger Zone clearly separated, header breadcrumb, profile identity visible. Content width is comfortable; forms use visible labels. |
| **Weaknesses** | **UX-04**: `activeTab` is component state (`SettingsPage.tsx:47`), not a route/query param — a reload or shared link always lands on "Account"; tabs cannot be deep-linked from notifications or help docs. **UX-06**: the page repeats the section title and description twice — page header "Account / Manage your name and sign-in email…" then the card "Account / Manage your name and sign-in email. Your photo, status, and other details are on your profile page." (observed both, nearly identical). **A11Y-05**: mobile tabs are 30 px tall and scroll horizontally with the next tab clipped mid-word ("Appe…"), no scroll fade or label categories. **A11Y-07**: the Appearance switch has `role="switch"`, `aria-checked`, but no accessible name (`ThemeToggle.tsx:33-34`). **UX-12**: Appearance offers only a "Dark mode" switch rather than Dark / Light / System, so the default for a new user is implicit and there is no system-follow option. **A11Y-03/VIS-04**: ThemeToggle and several settings components are styled only with `noir-*` (dark) tokens; they happen to be remapped in light mode via CSS overrides, but that mapping is undocumented. The card is only ~688 px wide at 1440, leaving a large empty right area. |
| **Opportunities** | Route-based settings (`/settings/appearance`), one title per section (header OR card), 3-way theme selector, "Sessions" summary visible from account. |

#### Audio & video calls — `CallModal.tsx` (code-derived; not live-tested)

| | |
|---|---|
| **Evidence** | `CallModal.tsx:140-260` (overlay, video stage, PIP self-view), `:50-71` (`ControlButton`), `:263-390` (controls). |
| **Strengths** | Full-screen `h-dvh` overlay with safe-area padding; 56 px circular controls with `aria-label`/`title`; remote video + mirrored local PIP; audio call shows animated equalizer bars; incoming call offers Accept/Reject with distinct danger styling; unmute/camera labels change with state. |
| **Weaknesses** | **A11Y-06**: the overlay is a plain `fixed` div — no `role="dialog"`, `aria-modal`, focus move/trap, or Escape handling, unlike every other modal in the app. **VIS-04/A11Y-03**: uses only `noir-*` and `bg-black` tokens, so it is permanently dark even in light mode (acceptable for video, less so for audio). **AEST/A11Y-11**: the "equalizer" is 18 `animate-pulse` bars with arbitrary inline heights — decorative motion with no semantic value, still animated under reduced-motion only because the global rule shortens it to 0.01 ms (so they freeze as random-height bars, fine). No in-call chat, device selection, or minimize-to-PIP; the screen has no state for "reconnecting" beyond text. |
| **Opportunities** | OPP-05: call dock/PiP, in-call message access, a real audio-level visualizer driven by `AnalyserNode`, ringtone/vibrate fallback. |

#### Notifications — no dedicated route or center

`navigation.ts` defines 5 app destinations + Settings; no notification bell, inbox or mention view exists in the navigation or header. Notifications are delivered through `useNotifications` (browser Notification API + push VAPID keys in server `.env`) and surfaced via unread badges (`AppRail.tsx`, `AppBottomNav.tsx`) and toasts. Notification *preferences* live in Settings → Notifications (`sound`, `browser`, `badge`). See UX-01 / OPP-02.

---

## C. Critical UX Problems

> Format: **Problem — Page/component — Evidence — Why it matters — Recommendation — Priority — Complexity.**

### UX-01 — No in-app notification or mention inbox
- **Problem:** Notifications exist only as push/browser notifications, sound, app badge and per-conversation unread counts. There is no persistent, reviewable list of mentions, friend requests, group invites, or missed activity.
- **Page/component:** `Navigation/navigation.ts`, `AppRail.tsx`, `AppBottomNav.tsx`, `hooks/useNotifications.ts`, `Settings/NotificationSettings.tsx`.
- **Evidence:** Navigation has 5 items + Settings; no bell icon/inbox component exists in `components/` or `features/` (grep for notification panels returned nothing). Notification settings expose only sound/browser/badge toggles.
- **Why it matters:** Users who dismiss a toast or are away from their device lose the thread of what happened. Every reference product (Slack "Activity", Discord "Inbox", Telegram "Archived/unread") offers a reviewable history. Mentions in group chats are otherwise easy to miss.
- **Recommendation:** Add an Activity/Inbox view reachable from the rail/bottom nav or header, backed by the existing notification data; include mentions, friend requests, group invites, and call misses, with filters.
- **Priority:** P1 · **Complexity:** L (server data model may need persistence history).

### UX-02 — "Smart search ⌘K" is a message-only search and always advertises ⌘K
- **Problem:** The keycap in the chat sidebar always shows `⌘K`; on Windows/Linux the listener requires `ctrlKey`. The shortcut only focuses the "Search messages…" input. Marketing says "Smart search ⌘K … find messages, contacts and information inside your conversations using quick commands".
- **Page/component:** `Sidebar/Sidebar.tsx:54,178`, `HomePage.tsx` feature list, `pages/FeaturesPage.tsx`.
- **Evidence:** Observed keycap on Windows Chrome: "⌘K"; marketing strip text "Smart search ⌘K"; listener `if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")`.
- **Why it matters:** Keyboard users on Windows are shown the wrong modifier; users expecting a quick switcher/command menu (as promised) get a message text filter scoped to the sidebar.
- **Recommendation:** Show the platform-appropriate modifier via `navigator.platform`/`userAgentData`; decide whether to build a real global command palette (OPP-01) or soften the marketing claim. If the palette is not built, rename the feature to "Search messages" consistently.
- **Priority:** P2 · **Complexity:** S (modifier) / L (palette).

### UX-03 — Registration is a 4-step wizard inside a login-style card
- **Problem:** Signing up requires Account → About → Location → Languages before reaching the app; the page promises "Get started in seconds" and "Get started for free in seconds".
- **Page/component:** `components/Auth/RegisterForm.tsx:48-65` (`STEPS`), `LoginPage.tsx`, `HowItWorksPage`, `HomePage`.
- **Evidence:** Observed "Account setup — Step 1 of 4" in `register-dark-1440.png`; `STEPS` titles from code: Account, About, Location, Languages. Register mode keeps `<title>Log in | ConvoTalk</title>`.
- **Why it matters:** Messaging products win on time-to-first-message; every additional gate increases drop-off, especially on mobile keyboards. The later steps collect data that only matters for Discover, not for chatting.
- **Recommendation:** Account creation in one step; profile enrichment becomes a skippable post-signup checklist surfaced on the empty Chat state and Profile. Fix the tab title in register mode.
- **Priority:** P1 · **Complexity:** M.

### UX-04 — Settings tabs cannot be linked, reloaded, or restored
- **Problem:** Active settings section lives in `useState<TabKey>` only.
- **Page/component:** `pages/SettingsPage.tsx:47`.
- **Evidence:** Refresh always returns to "Account"; "Back to chat" leaves the page; no query/hash change when switching tabs.
- **Why it matters:** Deep links from notifications ("manage notifications"), help articles, and browser back/forward do not work. On mobile the browser Back gesture exits settings entirely instead of returning to the previous tab.
- **Recommendation:** Move settings sections to nested routes (e.g. `/settings/appearance`) or `?tab=` with `replace`, and highlight the rail's Settings entry from any sub-route.
- **Priority:** P2 · **Complexity:** S–M.

### UX-05 — Conversation list has no management actions
- **Problem:** The list rows support only selection. Pin, mute, archive, mark-unread and leave/delete are absent or buried in the open-chat header.
- **Page/component:** `Sidebar/RoomList.tsx` (216 lines), `Router` `/chat/:roomId?`.
- **Evidence:** `auth-chat-1440.png` shows rows with no overflow affordance; the rail has no context menu; mobile `chat-mobile-390.png` shows the same list when the drawer opens.
- **Why it matters:** In any inbox with more than a handful of conversations, users need to triage: mute noisy groups, pin the important chat, mark something unread for later. Telegram (long-press / swipe), Discord (right-click → Pin/Mute/Mark as read), and Slack (⋯ menu on hover) set this expectation. Without it, ConvoTalk's list becomes unusable as history grows.
- **Recommendation:** Row overflow button on desktop hover/focus + swipe or long-press sheet on mobile; support at least Pin, Mute, Mark as unread, Archive/Leave. Keep destructive actions in `ConfirmDialog`.
- **Priority:** P1 · **Complexity:** M–L (depends on server support for pin/mute/archive).

### UX-06 — Settings duplicates every section heading and description
- **Problem:** Each screen shows a page header with title + description, then a card repeating the same title + description.
- **Page/component:** `pages/SettingsPage.tsx`, `components/Settings/ProfileForm.tsx`, `ThemeToggle.tsx`, `PasswordForm.tsx`, etc.
- **Evidence:** `settings-dark-1440.png`: "Account — Manage your name and sign-in email. Your photo, status, and profile details are on your profile page." followed inside the card by "Account — Manage your name and sign-in email. Your photo, status, and other details are on your profile page." Same pattern observed on Appearance (`settings-appearance-dark-1440.png`).
- **Why it matters:** Repetition adds cognitive load and makes the interface feel unedited; the two descriptions differ slightly, which reads as an error.
- **Recommendation:** Choose one location for title/description. Keep the page header; let cards carry only their fields (or a single card title if multiple cards exist per tab).
- **Priority:** P2 · **Complexity:** S.

### UX-07 — "Discover Groups" empty state tells users to create a group but gives no way to do it
- **Problem:** The only empty state reads "No public groups yet — Create a public group so others can find it." with no CTA. Creation lives only in the chat sidebar.
- **Page/component:** `pages/DiscoverGroupsPage.tsx` (or `features/groups`), `Sidebar/Sidebar.tsx` ("Create group").
- **Evidence:** `discover-groups-dark-1440.png`; DOM text from `/discover/groups` contains no button in the empty state.
- **Why it matters:** Empty states are the most important onboarding moment for a network feature. A dead-end instruction forces users to hunt for the action.
- **Recommendation:** Add a primary "Create a public group" button in the empty state opening the existing `CreateGroupDialog`; optionally collapse the filters panel when there are no results.
- **Priority:** P2 · **Complexity:** S.

### UX-08 — Discover card hierarchy prioritises "Add friend" over "Chat"
- **Problem:** Every person card renders "Add friend" as the dominant solid green button, "View profile" as outline, and "Chat" as the lowest-emphasis ghost action with an icon.
- **Page/component:** `features/discover/components/*` (person cards), `discover-dark-1440.png`.
- **Evidence:** Screenshot and measured CTA: 306×40 px, background `rgb(0,168,75)`, white 12 px text.
- **Why it matters:** For a communication product, the fastest path to value is a conversation, not an empty friend list (Telegram lets you message any username immediately; Discord lets you DM from a profile unless restricted). Making "Chat" visually third-choice adds friction to the core job. It also forces "Add friend" to carry the most prominent colour on the page on every card, flattening hierarchy.
- **Recommendation:** Make the primary action context-aware: "Message" primary for non-friends (with friend request offered in the profile/after), or at minimum give "Chat" equal emphasis. For already-friends, primary "Message" + secondary "View profile".
- **Priority:** P2 · **Complexity:** S–M.

### UX-09 — Top-level information architecture overlaps between Feed, Friends, Discover and Profile Wall
- **Problem:** Four destinations all answer "people and their content": Feed (global posts + suggested members), Friends (friend list + "Find people" → Discover), Discover (people + public groups), Profile (About / Posts / Photo Gallery + "Wall"). Mobile navigation has six equal tabs.
- **Page/component:** `Navigation/navigation.ts`, `pages/FeedPage.tsx`, `FriendsPage.tsx`, `DiscoverPage.tsx`, `ProfilePage.tsx`, `features/feed/*`, profile Wall components.
- **Evidence:** `navigation.ts` `NAV_ITEMS` + `MOBILE_NAV_ITEMS` (6 items); Friends page banner "Looking to grow your network? … Explore Discover"; Discover tabs People/Groups; Feed right rail "Suggested Members"; Profile "Wall".
- **Why it matters:** New users cannot predict where to go to "find people", "add a friend", "post something" or "see updates". Six bottom tabs at 390 px give each item ~65 px and 10 px labels. Established products keep a smaller top level (Telegram: Chats / Settings; Slack: Home, DMs, Activity, Files, plus workspaces; Discord: rail of servers + DMs, with a single global Inbox).
- **Recommendation:** Clarify the jobs: **Chat** (conversations), **Discover** (find people & groups), **Friends** (relationships/requests), **Feed** (community content) → consider moving Feed under Discover or into a secondary slot, removing "Find people" duplication, and adding a "More" sheet if a sixth item is needed on mobile. Do not remove functionality; re-home it.
- **Priority:** P1 · **Complexity:** L (IA decision + navigation change + redirects).

### UX-10 — Profile editing is fragmented across six micro-affordances
- **Problem:** Editing name/photo, status, profile details, languages, bio and interests are each separate "Edit" links scattered down the page.
- **Page/component:** `features/profile/components/*`, `ProfilePage.tsx`.
- **Evidence:** `profile-dark-1440.png`: "Edit" appears beside status, details, languages, bio, interests (and "Change photo" on the cover). Each is 39×16 px on mobile (measured).
- **Why it matters:** Users do not know which "Edit" changes what, and small target sizes make them hard to tap. An empty profile shows six invitations and no sense of order.
- **Recommendation:** One "Edit profile" entry point (inline or modal) that groups the fields; keep quick inline edit only for status. Pair with a profile-completeness prompt.
- **Priority:** P2 · **Complexity:** M.

### UX-11 — Settings has no "System" theme option and weak defaults
- **Problem:** Appearance exposes a single "Dark mode" switch. There is no explicit Light/Dark/System choice, and the default depends on whichever value `useTheme` falls back to.
- **Page/component:** `components/Settings/ThemeToggle.tsx`, `hooks/useTheme.ts`.
- **Evidence:** `settings-appearance-dark-1440.png`: only "Dark mode — Saves battery and reduces brightness." On mobile, the same single row.
- **Why it matters:** Users who expect the app to follow their OS cannot opt into that; the setting treats light mode as an afterthought. Given that light mode is officially supported, a three-way selector is the honest model.
- **Recommendation:** Replace the switch with a 3-option segmented control (Light / Dark / System) with a preview swatch; persist `system` as a distinct value.
- **Priority:** P2 · **Complexity:** S.

### UX-12 — Registration page title and metadata drift
- **Problem:** Opening `/login?mode=register` keeps `<title>Log in | ConvoTalk</title>` and the marketing panel headline ("Chat in real time, from anywhere."). The primary H1 of the sign-up experience is a brand slogan, not the task.
- **Page/component:** `pages/LoginPage.tsx` / `SEO` configuration.
- **Evidence:** Observed `<title>Log in | ConvoTalk</title>` with H1 "Chat in real time, from anywhere." and visible "Create your account" card.
- **Why it matters:** Browser tabs, history and screen-reader page announcements say "Log in" while the user is creating an account.
- **Recommendation:** Derive title and H1 emphasis from the active mode ("Create your account | ConvoTalk").
- **Priority:** P2 · **Complexity:** S.

---

## D. Visual Inconsistencies & Component Architecture

### D.1 `DESIGN.md` internal contradictions (before comparing to code)

| ID | Contradiction | Evidence |
|---|---|---|
| **VIS-01** | **Neutral obsidian prose vs green-tinted YAML.** Prose: background `#0F0F10`, surfaces `#1E1F22` / `#2B2D31`, borders `#383A40`, placeholder `#949BA4`. YAML: `#0e150e`, `#161d16`, `#252c24`, `#3d4a3d`. The implementation follows the YAML (verified in `index.css:27-113`). | `DESIGN.md:113-117,143-146,166-168` vs `DESIGN.md:4-50` |
| **VIS-01b** | **Primary button: "Solid green background with white bold text"** (prose) vs `primary: #59e07b`, `on-primary: #003915` (YAML, 7.75 : 1). The implementation copied the prose (white on green) and therefore fails AA. | `DESIGN.md:160-163` vs `DESIGN.md:19-20`; `Button.tsx:19`; `AuthSubmitButton.tsx:27` |
| **VIS-01c** | **Outgoing bubble: "Primary green (#00A84B) with white text"** (prose) vs implementation's dark-green gradient `dark:from-emerald-950 dark:via-[#0a351a]` and light `bg-emerald-100 text-slate-900`. Neither matches the documented value. | `DESIGN.md:170-172`; `MessageBubble.tsx:308,384`; `chat-dark-1440.png` |
| **VIS-01d** | **Layout widths**: tokens declare `sidebar-width: 260px` and prose says "fixed-width left sidebar" with a three-pane architecture; implementation uses a 76 px rail + 340–420 px conversation list (chat) or 272 px settings subnav. Marketing preview mock uses a different 176 px list. | `DESIGN.md:96-102,132-137`; `AppRail.tsx`; `Sidebar.tsx:112`; `auth-chat-1440.png` |
| **VIS-01e** | **Light mode is absent** from a document that defines a `primary-fixed`, `inverse-*`, etc. and an officially supported `html[data-theme="light"]` palette in `index.css:115-190`. | `DESIGN.md` (whole file) vs `index.css:115` |
| **VIS-01f** | **No motion, accessibility, iconography, states, or interaction spec** in `DESIGN.md`, despite a 20+ component app. | `DESIGN.md` (whole file) |

### D.2 Implementation ≠ Design System

| ID | Finding | Evidence |
|---|---|---|
| **VIS-02** | **Radii and elevation diverge.** Spec: buttons/inputs 8 px (`rounded-lg`), bubbles 12 px, avatars circular; no traditional shadows, only tonal layering + 1 px borders. Implementation: auth inputs/buttons `rounded-xl` (12 px), cards/dialogs/composer `rounded-2xl` (16 px), pills/segmented controls `rounded-full`; `Dialog` uses `shadow-2xl shadow-black/40`; light theme adds card shadows. | `DESIGN.md:89-95,139-156`; `LoginForm.tsx:63`; `Dialog.tsx:106`; `auth-settings-1440.png`; `light-discover-1440.png` |
| **VIS-03** | **Three/four token families coexist.** (1) Semantic Material-like tokens (`surface-container-*`, `primary`, `on-surface-variant`); (2) legacy `noir-*` tokens — **1,217 usages**; (3) raw Tailwind `emerald-*` (**878**), `green-*` (**22** `bg-green-*`), `zinc-*`, `slate-*`, and `red-*`; (4) hard-coded hex. Light theme remaps `--color-zinc-800` to `#ffffff`, `--color-green-600` to `#059669`, `--color-emerald-600` to `#059669`, `--color-emerald-950` to `#022c22` — so a class named `zinc-800` is white in light mode. Only `HomePage`/marketing use semantic `text-primary` (51 uses in `HomePage.tsx`, 15 in `LegalLayout.tsx`, 14 in `SiteFooter.tsx`). | `index.css:27-190`; counts from source scan; `light-home-1440.png` |
| **VIS-04** | **Hard-coded hex in 62 TSX locations / 52 `bg-[#...]` classes.** Concentrated in auth (`LoginForm`, `RegisterForm`, `AuthSubmitButton`, `ResetPasswordPage`), group dialogs (`GroupInfoModal`, `GroupSettings`, `CreateGroupDialog`), `UserSearchModal`, `MessageBubble`, `PreviewChat`. These bypass theme tokens and break light mode (auth fully dark; dialogs would stay dark if opened in light mode). | `LoginForm.tsx:63,92`; `RegisterForm.tsx:41,44,600,630,667,724`; `GroupInfoModal.tsx:83,182,193`; `GroupSettings.tsx:264,296,427,447,500,509,558`; `UserSearchModal.tsx:250`; `MessageBubble.tsx:308,384` |
| **VIS-05** | **The design-system components exist but are bypassed.** `Button.tsx` has 6 variants (`primary`, `danger`, `secondary`, `secondaryLight`, `ghost`, `outline`), 44 px min-height, press-scale and focus behaviour — yet is imported in only **3 files** (`ConfirmDialog`, `DeleteAccountModal`, `ExportDialog`) for **7 total uses**, versus **268 raw `<button>` elements** across 166 TSX files. Discover/Friends/auth each hand-roll their own primary buttons (different heights 36/40/44/48 px, radii, font sizes 12–14 px, and weight). | `Button.tsx:15-25`; imports in `ConfirmDialog.tsx:2`, `DeleteAccountModal.tsx:6`, `ExportDialog.tsx:4`; source scan |
| **VIS-06** | **Two marketing navbars and two app navs.** `components/Home/Navbar.tsx` and `components/Marketing/SiteNavbar.tsx` both exist; the app has a 76 px desktop rail, a 6-item mobile bottom nav, and for settings a third (272 px) subnav simultaneously with the rail. In Settings the rail stays highlighted while a second full sidebar appears — visually two sidebars compete (see `settings-dark-1440.png`). | File tree; `settings-dark-1440.png` |
| **VIS-07** | **Type hierarchy flattens.** `DESIGN.md` defines headline-lg 24 px / 32 px as the top style. The app uses a 48 px H1 on Discover (`discover-dark-1440.png`), ~28–30 px on Feed/Friends, 24 px on Settings/Profile; marketing uses ~72 px hero and section H2s around 48 px. In-app H1s (Discover, Friends, Feed) are larger than the documented `headline-lg`, and page titles of very different importance are rendered at the same size. Metadata is widely 10–12 px (`text-xs` **396** uses, `text-[10px]` **77**, `text-[11px]` **137**, `text-[9px]` **2**). | `DESIGN.md:51-88`; `discover-dark-1440.png`; `AppRail.tsx` label classes; source scan |
| **VIS-08** | **Icon stroke and construction vary.** Most icons are inline 24 px Feather-style paths with `strokeWidth={1.8}`–`2`; some use 2.2 or 1.5, some are filled glyphs (close ×, send arrow, status sparkle ✦ in chat), while Settings defines its own path set in `SettingsPage.tsx:64-120`. Not visually broken, but it prevents consistent optical weight across sizes. | `AppRail.tsx` svg paths; `SettingsPage.tsx:64-120`; `ChatHeaderActions`, `MessageInput.tsx` |
| **VIS-09** | **Theme transition applies to every descendant.** `.theme-transition *` transitions background, colour, border, fill and stroke for the entire subtree at 250 ms — on a large chat DOM this can cause a noticeable global repaint and long, mushy theme change. | `index.css:333-343` |
| **VIS-10** | **Asset inconsistency between flags/emoji.** Discover cards use crisp custom `CountryFlag` images; the language card uses "US"/"IT" text badges with small flag images; the Home preview uses raw emoji reactions and macOS traffic-light dots. Acceptable, but the "quality of icons and visual assets" is uneven between marketing illustrations and product iconography. | `discover-dark-1440.png`, `profile-dark-1440.png`, `home-dark-1440.png`, `PreviewChat.tsx:228-230` |

### D.3 Component architecture assessment

**What exists and is worth building on**

| Primitive | Lines | Verdict |
|---|---|---|
| `ui/Dialog.tsx` | 166 | Good API (title, description, tone, icon, maxWidth, footer); autofocus, Escape, focus restore, `aria-modal`. Missing focus trap/inert and scroll lock. |
| `ui/ConfirmDialog.tsx` | 86 | Composes `Dialog` + `Button`. Good pattern. |
| `ui/DropdownMenu.tsx` | 150 | Portal, viewport clamping, flip-above, outside-click, Escape. Keyboard: only Escape, no Arrow/Home/End or initial focus move to first item. |
| `ui/Tooltip.tsx` | 214 | Touch-aware, delay, position clamp. |
| `ui/Select.tsx` | 431 | Custom combobox; large but centralized. |
| `ui/ImageLightbox.tsx` | 113 | Correct focus trap + restore; a model for modal behaviour. |
| `ui/Avatar.tsx`, `ui/Icon.tsx`+`iconPaths.ts` | 55 / 30+240 | Central icon set exists, yet most components still inline their own `<svg>`. |
| `Sidebar/UserSearchModal.tsx` (586), `features/groups/CreateGroupDialog.tsx` (725), `Chat/GroupSettings.tsx` (695), `Chat/CallModal.tsx` (389) | — | Each re-implements overlay markup (`bg-[#111711]`, `border-emerald-500/25`, `rounded-2xl`), Escape handling, and focus behaviour — 8 separate `role="dialog"` implementations besides `Dialog.tsx`. |

**Problems**

1. **Duplicated modal shell** across 8 files (see above): visual drift (radii, borders, backgrounds) and inconsistent accessibility are inevitable outcomes.
2. **Oversized components with multiple responsibilities** make consistency changes expensive:
   - `pages/HomePage.tsx` — 1,450 lines (marketing hero, preview, feature grid, sections, footer-adjacent CTA logic in one file).
   - `components/Chat/MessageInput.tsx` — 1,003 lines (text, AI tools, emoji, attachments, voice recording, mentions, reply, editing, quota, drafts).
   - `components/Chat/ChatWindow.tsx` — 726 lines (header, messages, threads, calls, modals, pinned, export).
   - `features/groups/components/CreateGroupDialog.tsx` — 725 lines.
   - `components/Chat/MessageBubble.tsx` — 689 lines (content states, attachments, reactions, replies, read details, context menu, search highlight).
   - `components/Chat/GroupSettings.tsx` — 695 lines.
   - `Components/Auth/RegisterForm.tsx` — 751 lines (4 steps, validation, terms, avatar, languages, cities).
3. **No shared `Overlay/Sheet` primitive**, so mobile filter sheets (`DiscoverFiltersSheet`, `GroupFiltersSheet`) and desktop modals cannot share behaviour.
4. **Two copies of "button" recipes**: component `Button` (7 uses) vs dozens of hand-written `className` strings, some duplicated verbatim across pages (`bg-slate-100 hover:bg-slate-200 border border-slate-300 … dark:bg-noir-surface-alt` repeated in `ChatPage.tsx` three times).
5. **Feature folders are sensible** (`features/{ai,discover,feed,friends,groups,profile}` each with `components/hooks/services`) — this is a strength; the problem is that shared visual primitives live outside them and are not adopted.

**Recommendation stance:** Do **not** mass-refactor for its own sake. Consolidate only where drift already causes defects: a single overlay primitive (extend `Dialog` + add `Sheet`), a tokenised `Button` with the four sizes in use, and `TextField`. Move `HomePage` sections and `MessageInput` tool panels into files when touching them for other work.

---

## E. Responsive Issues

### RSP-01 — Tablet chat becomes a 50/50 split and shows mobile bottom nav
- **Problem:** Between 768 px and 1023 px the conversation sidebar becomes a static `md:` column (`md:min-w-[340px] md:max-w-[420px]`, `Sidebar.tsx:112`), the chat pane takes the remainder, and `AppBottomNav` is still visible (`lg:hidden`).
- **Evidence:** `chat-tablet-768.png`: list is 384 px wide (half the viewport), chat is 384 px wide, bottom nav occupies 56 px at the bottom of both columns. On a 768 px screen the message text column is ~300 px after bubbles/avatars, and the avatar + name + preview + time row is cramped.
- **Why it matters:** Tablets are a first-class device for messaging; at this breakpoint the main task (reading and writing messages) has the least space.
- **Recommendation:** Either treat `< lg` as the mobile single-pane drawer pattern (keep the bottom nav, hide the static sidebar), or keep the split only from `lg` (1024 px) and above. If the list must remain visible on tablets, narrow it to 280–300 px and increase the message column. Ensure only one navigation pattern is visible at a time.
- **Priority:** P1 · **Complexity:** M.

### RSP-02 — Mobile off-canvas conversation drawer stays focusable when closed
- **Problem:** On `/chat` at 390 px the `Sidebar` `<aside>` is always mounted and moved off-screen with `-translate-x-full` (`Sidebar.tsx:111-115`) without `inert`, `visibility: hidden`, or `aria-hidden`. Its inputs/links remain in the tab order and in the accessibility tree while invisible to sighted users.
- **Evidence:** `chat-mobile-390.png` shows the drawer closed; source reveals only transform + `z-50`; the mobile bottom nav uses `inert={hidden}` (`AppBottomNav.tsx:71`) — the correct pattern exists but was not applied to the drawer. No Escape handler exists in `Sidebar.tsx` to close the drawer.
- **Why it matters:** Keyboard and screen-reader users on mobile/tablet can tab into invisible controls; sighted keyboard users lose the focus indicator entirely.
- **Recommendation:** Apply `inert={!isOpen}` and `aria-hidden` (or `visibility`) at `< md` widths; close on Escape and restore focus to the hamburger button; treat the drawer as a modal on mobile (focus trap + backdrop).
- **Priority:** P1 · **Complexity:** S–M.

### RSP-03 — Touch targets are widely below 44 px on mobile
Measured at 390×844 by bounding box on live pages (visible interactive elements smaller than 44 px in either dimension):

| Page | Small / total | Examples (label, W×H px) |
|---|---|---|
| Discover | 11 / 36 | People tab 66×40, Groups tab 70×40, Sort 130×36, **Add friend 306×40**, Chat 149×40, Filters 75×40 |
| Profile | **17 / 33** | **"Edit" links 39×16** (status, details, languages, bio, interests), Copy ID 90×23, Select interests 83×16, tabs 185×36, Share profile 258×42, More 40×40 |
| Settings | 12 / 34 | tab buttons 71×30, 121×30, …; back arrow 36×28; Save changes 109×36 |
| Friends | 7 / 23 | Find people 121×40, tabs ~98×40, Remove 73×40, Message 233×40 |

- **Problem:** These controls are below the 44×44 recommended target (and some icon-only ones below WCAG 2.5.8's 24×24 minimum after spacing). The 16 px tall inline "Edit" links are the most severe.
- **Why it matters:** Mis-taps on phones are the most common complaint about chat apps; small targets next to each other (tabs, Edit links) are the worst offenders. Profile's 16 px targets are practically untappable without zoom.
- **Recommendation:** Enforce a minimum 44 px hit area for all interactive controls (padding or pseudo-element expansion for visually compact text links); raise primary card buttons to 44 px; make settings tabs 40–44 px high or convert them to a scrollable chip list with larger padding. Add a lint/review check for interactive elements under 44 px on mobile viewports.
- **Priority:** P1 · **Complexity:** M (systematic, but mostly class changes).

### RSP-04 — Settings mobile tab strip clips and hides context
- **Problem:** At 390 px the eight settings tabs render as a horizontal pill strip; the fourth tab ("Appe…") is cut mid-word at the right edge with no visual continuation cue; category headings ("Account & Profile", "Preferences", "Advanced") disappear.
- **Evidence:** `settings-mobile-390.png`.
- **Why it matters:** Users may not discover tabs to the right, and the loss of grouping makes eight flat destinations harder to parse. Active tab also starts scrolled to the left even when the active section is elsewhere (not verified after navigation, since tabs are not routable).
- **Recommendation:** Add a right-edge fade/chevron or snap indicator; increase tab height to 40–44 px; consider a select/dropdown or two-line wrapped group with category labels on mobile.
- **Priority:** P2 · **Complexity:** S.

### RSP-05 — Public marketing pages: mobile fine, but tablet and light-mode gaps
- **Strengths:** No horizontal overflow at 390 px on `/`, `/features`, `/login`, `/terms` (`scrollWidth == clientWidth`); mobile nav collapses to logo + "Create account" + hamburger; login stacks cleanly with the illustration column removed; the footer reflows.
- **Weaknesses:** On `/login` at 390 px, the top-right status pill is intentionally hidden (good), but the "Log in / Sign up" segmented control, fields and CTA are 42–48 px (acceptable). The hero preview window is `overflow-hidden` with large fixed padding on mobile: the welcome bubble is clipped at the fold in `home-mobile-390.png` — acceptable as a teaser, but consider reducing the preview height on small screens so the feature strip appears sooner.
- **Priority:** P3 · **Complexity:** S.

### RSP-06 — Bottom navigation with six equal items
- **Problem:** `MOBILE_NAV_ITEMS = [...NAV_ITEMS, SETTINGS_ITEM]` gives six items (Chat, Feed, Discover, Friends, Profile, Settings) with 10 px labels; at 390 px each item is ~65 px wide, at 320 px ~53 px.
- **Evidence:** `m-chat-*.png` series; labels "Discover"/"Settings" at 10 px nearly touch on 390; `AppBottomNav.tsx`.
- **Why it matters:** Six peer destinations dilute prioritisation and leave no room to grow (Calls, Activity). Established mobile chat apps keep 4–5 primary tabs (Telegram: Chats, Contacts, Settings, plus optional Calls; Discord: Servers, Messages, Notifications, You).
- **Recommendation:** Reduce to 5 or fewer primary tabs by resolving UX-09 (e.g. move Settings to a Profile/More area, or merge Feed). Raise labels to at least 11 px with contrast compliant tokens.
- **Priority:** P2 · **Complexity:** S–M (coupled with UX-09).

### RSP-07 — Chat composer and call overlay at small heights (code-derived)
- **Composer (observed):** at 390 px the toolbar collapses behind a 40 px "+" button, input and send/mic share one row — effective and compact. The `+` button itself is 40×40 and worth raising to 44 px.
- **Call overlay (code):** uses `h-dvh-fallback`, controls in a `flex` row with `gap-4 px-4 pt-6 pb-[max(2.5rem,env(safe-area-inset-bottom))]`; remote stage is `flex-1 min-h-0`; PIP self-view is 112×80 at mobile (`w-28 h-20`) and 128×96 at `sm`. On very short landscape screens the audio-call avatar/equalizer block (`gap-6`, `h-12` visualizer) plus controls may crowd; not verified live. No landscape-specific layout is present in the component.
- **Priority:** P3 · **Complexity:** S (verify on device first).

### RSP-08 — Desktop spaciousness
- At 1440 px the Settings content column is ~688 px inside a ~1,092 px area (`settings-dark-1440.png`), leaving a wide empty right half on every tab. Feed's main column ends casually bottom-left; Discover's cards grid leaves the third slot empty on a row. This is not a defect, but consistent max-widths and two-column settings layouts for wide forms (e.g. profile fields next to account security) would make desktop feel intentional rather than stretched.
- **Priority:** P3 · **Complexity:** S–M.

---

## F. Accessibility Findings

### A11Y-01 — Primary buttons: white text on mid-green fails WCAG AA (both themes)
- **Problem:** The product's primary buttons use white/near-white text on green `#00a84b` / `#16a34a` / `#059669`.
- **Page/component:** `components/ui/Button.tsx:19` (`bg-green-600 … text-on-accent`), `Auth/AuthSubmitButton.tsx:27` (`bg-[#00a84b] text-white`), Discover "Add friend" (measured `rgb(0,168,75)` + `rgb(255,255,255)`), Friends "Message", `HomePage`/marketing "Create account"/"Get started" (`bg-green-600` or gradient to lighter green), `FeedComposer` Publish.
- **Evidence (computed WCAG contrast):**

  | Pair | Ratio | Requirement |
  |---|---|---|
  | `#ffffff` on `#00a84b` (observed Discover CTA, auth submit) | **3.13 : 1** | 4.5 : 1 (12–14 px text) |
  | `#ffffff` on `#16a34a` (dark theme `green-600`) | **3.30 : 1** | 4.5 : 1 |
  | `#ffffff` on `#059669` (light theme `green-600`) | **3.77 : 1** | 4.5 : 1 |
  | `#003915` on `#59e07b` (documented `on-primary` on `primary`) | **7.75 : 1** | Passes |

- **Why it matters:** Primary CTAs are the most important text on every action page; the current pairing is illegible for users with low vision, colour-vision deficiency, or in bright sunlight, and it is measurable on the most-used buttons across the product. The design tokens already contain the compliant answer — the implementation chose the prose's "white bold text" instead of the YAML's `on-primary: #003915`.
- **Recommendation:** Adopt `primary`/`on-primary` as the canonical button pair (`#59e07b` background with `#003915` text in dark mode; a darker green such as `#047857`→`#065f2c` with white text in light mode, 5.24 : 1, or keep bright green + dark text consistently). Update `Button.tsx`, `AuthSubmitButton`, Discover/Friends/auth/marketing CTAs to a single primary recipe. Verify hover/active and disabled (disabled is exempt but keep readable). Do not rely on font-weight to qualify for large-text thresholds — these are 12–14 px.
- **Priority:** **P0** · **Complexity:** S–M (token decision plus replacing ~dozens of class strings; mechanical once the token variant is fixed).

### A11Y-02 — Light theme: brand primary used as text on light surfaces (1.62 : 1)
- **Problem:** `html[data-theme="light"]` overrides surfaces but does **not** override `--color-primary` (stays `#59e07b`). Public components use `text-primary` / `hover:text-primary` directly on light backgrounds.
- **Page/component:** `index.css:39,115-190`; `HomePage.tsx` (51 `text-primary` uses), `Marketing/SiteNavbar.tsx` (5), `Home/Navbar.tsx` (7), `FeaturesPage.tsx` (9), `ArchitecturePage.tsx` (5), `LegalLayout.tsx` (15), `SiteFooter.tsx` (14), `PreviewChat.tsx` (6), `HowItWorksPage.tsx` (3), `SecurityPage.tsx` (2), `PrivacyPage.tsx` (2), `TermsPage.tsx` (2), `FeatureCard.tsx`.
- **Evidence:** `home-light-1440.png` — the H1 phrase "Em tempo real." appears in pale green on near-white and is barely visible. Computed contrast `#59e07b` on `#f8fafc` = **1.62 : 1** (fails even the 3 : 1 large-text threshold); `#34d399` on `#f8fafc` = 1.84 : 1; `#16a34a` = 3.15 : 1 (still below 4.5 for normal text, passes large). Hover states (`hover:text-primary`) become invisible on light.
- **Why it matters:** This affects the hero, navigation links, active tabs, icon accents and footer links of every public page for light-mode users — an officially supported theme. The first line of marketing copy is unreadable.
- **Recommendation:** Add a light-theme `--color-primary` text-safe value (e.g. `#047857` → 5.24 : 1 on `#f8fafc`) or introduce a separate `primary-text` role; reserve the bright `#59e07b` for fills/dark surfaces. Audit every `text-primary` and `hover:text-primary` in marketing components. Validate gradients: if the H1 uses a gradient ending in light green, its light-mode gradient must start/end at ≥ 4.5 : 1 (or be treated as large text ≥ 3 : 1, but 1.62 fails that too).
- **Priority:** **P0** (for light mode) · **Complexity:** S–M (token + component audit).

### A11Y-03 — Auth surfaces ignore the theme and fail placeholder contrast
- **Problem:** All authentication components hard-code dark surfaces and light text, bypassing `data-theme`. Inputs use `placeholder-zinc-500` on dark green.
- **Page/component:** `components/Auth/LoginForm.tsx:63,92`, `RegisterForm.tsx:41,44,600,630,667,724`, `AuthSubmitButton.tsx:27`, `pages/LoginPage.tsx`, `ForgotPasswordPage.tsx`, `ResetPasswordPage.tsx:204,236`, shared auth layout.
- **Evidence:** `login-light-1440.png` with `data-theme="light"` still renders the dark green background, dark card and white text (the page never adapts). Measured placeholder `zinc-500` (`oklch(0.552 0.016 285.938)`) on the card input background = **2.87 : 1**; in light theme the same placeholder is `zinc-500` = 4.41 : 1 on the still-dark field. `DESIGN.md` itself specifies placeholder `#949BA4` on `#1E1F22` (≈ 5.8 : 1) — not used.
- **Why it matters:** Light-mode users switching from the (light) marketing site to Login/Sign-up experience a jarring, inconsistent dark page. The placeholder is the only hint for field purpose in the compact fields and fails contrast. Non-text contrast of input borders (white/10 on dark) is also marginal.
- **Recommendation:** Build one `AuthLayout` + themed `TextField` using semantic tokens; remove hard-coded hex from auth components; choose placeholder/helper colors meeting 4.5 : 1 in both themes; keep the illustration marketing panel adaptive.
- **Priority:** P1 · **Complexity:** M.

### A11Y-04 — Dialog focus management is incomplete and modal implementations are inconsistent
- **Problem:** `Dialog.tsx` moves focus into the panel, closes on Escape, restores focus, sets `role="dialog"`, `aria-modal`, `aria-labelledby`/`describedby` — but does **not** trap Tab inside the dialog, make the background inert, or lock body scroll. Seven other `role="dialog"` implementations (`CreateGroupDialog`, `GroupInfoModal`, `GroupSettings`, `UserSearchModal`, `DiscoverFiltersSheet`, `GroupFiltersSheet`, `SharedPostDialog`) re-implement portal/overlay/Escape individually and do not consistently autofocus, label, or restore focus. `ImageLightbox` is the only component with an explicit focus trap.
- **Page/component:** `components/ui/Dialog.tsx:65-115`; the seven files listed above; `ImageLightbox.tsx:36-60`.
- **Evidence:** Source review. Live test: opening Create group dialog put focus on the name input and Tab stayed inside for 25 presses (that dialog implements its own handling), but `Dialog.tsx` itself has no Tab loop; `document.body.style.overflow` was empty while the dialog was open (page behind can scroll).
- **Why it matters:** Keyboard and screen-reader users can navigate to controls obscured behind a modal or scroll the background; inconsistent handling means some dialogs are accessible and others are not. WCAG 2.4.3 focus order, 2.1.2 no keyboard trap (the inverse issue), and ARIA APG dialog pattern all expect a contained, labelled modal.
- **Recommendation:** Create a single `Overlay`/`Modal` primitive (or extend `Dialog`) that handles: portal, backdrop, `role="dialog"`, `aria-modal`, labelled title, initial focus, Tab/Shift+Tab cycling, Escape, focus restore, background `inert`/`aria-hidden`, body scroll lock, and reduced-motion-safe enter/exit. Migrate the seven ad-hoc implementations; add `aria-labelledby` where titles exist. For confirm dialogs, default focus to the least destructive action (verify current default — `Dialog` focuses first footer button, which in `ConfirmDialog` may be Cancel; confirm per dialog).
- **Priority:** P1 · **Complexity:** M.

### A11Y-05 — Touch targets below 44 px (see RSP-03 for measurements)
- **Problem:** Dozens of controls are 16–40 px tall/wide on mobile, notably Profile "Edit" text links at 39×16 px, Copy ID 90×23, settings tabs 30 px, and primary card buttons 40 px.
- **Evidence:** Table in RSP-03; screenshots `profile-dark-1440.png`/mobile equivalent, `settings-mobile-390.png`, `discover-mobile-390.png`.
- **Why it matters:** WCAG 2.5.8 requires 24×24 minimum (AA, 2.2) and platform guidelines recommend 44–48 px. The 16 px targets are below even the minimum once isolation/spacing is considered, and they sit adjacent to other links.
- **Recommendation:** Enforce 44 px minimum hit areas via padding/`min-h-11 min-w-11` or invisible expanded hit areas; keep visual size where desired. Prioritise Profile inline edits, Settings tabs, Sort/Filters, and primary card actions.
- **Priority:** P1 · **Complexity:** M.

### A11Y-06 — Call overlay is not exposed as a dialog (code-derived)
- **Problem:** `CallModal` renders a `fixed` full-screen `div` without `role="dialog"`, `aria-modal`, label, focus management, or Escape/end shortcut. Focus remains on the control that started the call; background chat remains reachable by keyboard/screen reader.
- **Evidence:** `Chat/CallModal.tsx:147-160` (root container), `ChatPage.tsx` renders it alongside content without portal/inert.
- **Why it matters:** A screen-reader user answering a call may not be told a call UI opened; keyboard users tab through the hidden chat underneath. Incoming calls are time-sensitive and should announce themselves.
- **Recommendation:** Wrap the call stage in the shared modal primitive with `aria-label` ("Call with {name} — incoming/connecting/active"), focus the Accept/End control, make background `inert`, support Escape = decline/end with confirmation for active calls, and add an `aria-live` status region for "Connecting…", "Reconnecting…".
- **Priority:** P1 · **Complexity:** S–M (verify live with two accounts).

### A11Y-07 — Theme switch has no accessible name
- **Problem:** `<button type="button" role="switch" aria-checked={isDark}>` contains only a decorative span; nothing labels it.
- **Page/component:** `components/Settings/ThemeToggle.tsx:33-40`.
- **Evidence:** Source; DOM accessible name resolution returns empty; the visible label "Dark mode" is a sibling `<h3>`, not associated by `aria-labelledby`/`htmlFor`.
- **Why it matters:** Screen-reader users hear "switch, on" without knowing what it controls.
- **Recommendation:** Add `aria-labelledby` pointing to the "Dark mode" heading (or `aria-label`), and associate the hint via `aria-describedby`.
- **Priority:** P2 · **Complexity:** S.

### A11Y-08 — Authenticated pages have empty document titles
- **Problem:** After client-side navigation, `/feed`, `/discover`, `/discover/groups`, `/friends`, `/profile`, `/settings` all report `document.title === ""`; `/chat` reports "ConvoTalk" (generic, no room name). The public pages use `SEO.tsx` correctly.
- **Page/component:** `pages/FeedPage.tsx`, `DiscoverPage.tsx`, `FriendsPage.tsx`, `ProfilePage.tsx`, `SettingsPage.tsx`, `ChatPage.tsx` — none render `<SEO>`/set a title; `client/index.html` has no title fallback in the SPA shell; `components/SEO.tsx` only renders title when mounted.
- **Evidence:** Playwright evaluation after `networkidle` returned `title: ""` for all five committed pages and `"ConvoTalk"` for `/chat`.
- **Why it matters:** Screen readers announce the page title on route change; browser tabs and history become indistinguishable; this is WCAG 2.4.2 (Page Titled).
- **Recommendation:** Add a lightweight `PageTitle` (or reuse `SEO` with `noindex`) to every authenticated route: "Chat · {room/group name}", "Feed · ConvoTalk", "Discover people · ConvoTalk", "Settings — Notifications · ConvoTalk", etc. Include unread count in the title if desired ("(3) Chat · ConvoTalk").
- **Priority:** P2 · **Complexity:** S.

### A11Y-09 — Pervasive tiny text
- **Problem:** 77 uses of `text-[10px]`, 137 of `text-[11px]`, 2 of `text-[9px]`, 396 of `text-xs` (12 px) across the app; nav labels and badges are 10 px; dialog descriptions, settings hints, timestamps, system events and end-of-list messages are 11–12 px in muted colors.
- **Page/component:** `AppRail.tsx`, `AppBottomNav.tsx` ("text-[10px] font-medium"), `Dialog.tsx` (description `text-xs`), Settings hints, `MessageBubble`/`MessageList` metadata.
- **Why it matters:** Small, low-contrast text is a compounded barrier. WCAG has no absolute minimum size, but 10 px labels fail comfortable legibility for older users and on high-DPI phones; Latin text under 12 px at normal weight is generally considered below the accessibility floor for body/label content. `DESIGN.md`'s smallest token is 11 px (`label-sm`, 600 weight, uppercase, 0.05em) — and the code introduces smaller sizes and uses 10 px for non-uppercase nav labels.
- **Recommendation:** Establish a floor: 12 px only for dense metadata, never 10 px; body/labels 13–14 px. Raise nav labels to 11–12 px and reduce letter-spacing; ensure muted text meets contrast. Fold this into the type-token cleanup (VIS-07).
- **Priority:** P2 · **Complexity:** M (many files, mostly class changes).

### A11Y-10 — Focus indicator coverage is inconsistent
- **Problem:** Only 19 occurrences of `focus-visible` across component files. `Button.tsx` defines no focus style (relies on the browser default outline, which is inconsistent across browsers and may be low visibility on green). Many inputs use `focus:outline-none` with a 1 px border color change and a very faint ring (`focus:ring-emerald-500/20` in auth inputs) or no replacement (`ThemeToggle` uses `focus:ring-emerald-500/40` with `focus:outline-none`). Raw buttons across features vary from explicit rings to `focus:outline-none` with no alternative.
- **Page/component:** `ui/Button.tsx`, `Auth/LoginForm.tsx`, `RegisterForm.tsx`, `Settings/ThemeToggle.tsx`, `Sidebar/Sidebar.tsx`, `HomePage.tsx:465`, many feature components.
- **Evidence:** Grep counts; source examples. Focus behaviour verified for Discover's "Add friend" (it does show a visible ring via `focus-visible:ring`), so this is inconsistency rather than universal absence.
- **Why it matters:** Keyboard users need a persistent, high-contrast focus indicator on every interactive element, especially on dark surfaces and on primary green buttons where 2 px rings blend in.
- **Recommendation:** Define `--focus-ring` tokens per theme and a single utility (e.g. `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`), add it to the base `Button`, shared input styles and interactive cards; remove `outline-none` only where a visible alternative is guaranteed; verify on dark and light.
- **Priority:** P2 · **Complexity:** M.

### A11Y-11 — Reduced-motion handling is blunt; some motion remains
- **Problem:** The global `@media (prefers-reduced-motion: reduce)` rule sets every animation and transition to 0.01 ms (`index.css:408-416`) rather than tailoring motion; the `html { scroll-behavior: smooth }` rule (`index.css:107`) is unaffected, so smooth scrolling still animates under reduced motion. `.theme-transition *` and decorative keyframes (`float`, `glowPulse`, `typingBounce`, `animate-pulse` equalizer) all get neutralised by the blunt rule, leaving frozen non-zero states. Hero/marketing entrance animations and the register-card fade-in rely on CSS animation delays.
- **Page/component:** `index.css:107,254-416`; `HomePage` hero animations; `Reveal.tsx`; `CallModal` equalizer.
- **Why it matters:** Users who request reduced motion still get smooth scroll; the global override is a workable baseline but should be replaced with purposeful alternatives (opacity-only fades, no transforms) so meaning is preserved, per the motion principles used for this audit.
- **Recommendation:** Keep the global safety net, add `scroll-behavior: auto` under reduced motion, replace entrance translate/scale with opacity-only variants under the query, and remove purely decorative infinite loops on functional screens (call equalizer should either reflect real audio levels or stop when reduced motion is set). Keep animations for keyboard-initiated actions instant.
- **Priority:** P3 · **Complexity:** S–M.

### A11Y-12 — No skip-to-content link
- **Problem:** No skip link exists. Every desktop page starts with a 76 px rail of 7 focusable items (plus conversation list controls on `/chat`); keyboard users must tab through them on each route change.
- **Page/component:** `layouts/*`, `AppRail.tsx`, `AppBottomNav.tsx`.
- **Evidence:** Source search for skip link/skip-to-content returned no matches.
- **Why it matters:** WCAG 2.4.1 Bypass Blocks. Especially painful in the chat shell where the rail plus sidebar create 15–30 tab stops before the message composer.
- **Recommendation:** Add a visually hidden-until-focused "Skip to messages" / "Skip to main content" link at the top of the authenticated layout and public pages; give `<main>` a stable id and `tabIndex={-1}`.
- **Priority:** P2 · **Complexity:** S.

### A11Y-13 — Accessible-name and semantics positives, with a few gaps
- **Working:** 188 `aria-label` occurrences; icon-only controls in the rail and bottom nav have labels/titles; `aria-current="page"` is set on active nav links; `role="switch"`/`aria-checked` on the theme switch; call controls have labels; modals set `aria-modal` (9 places); live toast region exists (`ToastContext` — screen reader politeness not verified), `ImageLightbox` button labels image alt text.
- **Gaps beyond items above:** `DropdownMenu` items use `role="menu"`/`menuitem` but keyboard interaction is Escape-only (no initial focus into the menu, no Arrow/Home/End keys, no focus return explicit — focus stays on trigger, which is acceptable, but ARIA menu pattern expects roving focus). `HomePage`'s fake preview chat is an editable-looking input inside a non-functional mock: if it is a real `<input>`/`<textarea>` without a working send, that is a confusing tab stop (needs verification; in DOM snapshot it is a `textbox` with prefilled text "Great! Shall we open the demo call?" and the marketing caption says "Send a message and watch communication happen in real time"). Ensure it either works or is `aria-hidden`/non-focusable.
- **Priority:** P2 · **Complexity:** S–M.

---

## G. Design System Assessment

### G.1 Verdict on "Vibrant Noir Chat"

**The direction is sound and should be kept.** A dark-first, green-tinted neutral system with a single saturated green accent, Hanken Grotesk for prose and Geist for utility text is appropriate for a real-time communication product: it reduces glare in long sessions, reads as calm/technical, and the implementation in the authenticated app is already coherent. The dot-grid chat backdrop is a pleasant, ownable detail. Replacing the identity would discard real work and is not recommended.

What undermines it is not the aesthetic direction but **documentation drift and token indiscipline**: the document describes a neutral Discord-like palette it no longer uses, contradicts its own tokens on the most important component (primary button), and omits half the system (light theme, motion, states, overlays, navigation).

### G.2 Structure issues in `DESIGN.md`

| Area | Current state | Gap / contradiction | Recommendation |
|---|---|---|---|
| Front-matter tokens | Material-like full palette (primary, secondary, tertiary, error, fixed, inverse, containers) | `secondary`, `tertiary`, `error`, `*-fixed`, `inverse-*` are hardly or never used in the app (primary green + raw `emerald`/`red` Tailwind do the work). Unused tokens imply a system that is not implemented. | Prune unused roles or explicitly map them to Tailwind utilities actually used; keep `primary`, `on-primary`, `surface-*`, `on-surface*`, `outline*`, `error*`. |
| Color prose | Neutral `#0F0F10`/`#1E1F22`/`#2B2D31`/`#383A40`/`#949BA4` | Contradicts YAML and implementation (green-tinted `#0e150e` family). Must be rewritten to match the real palette. | Rewrite "Colors" using the YAML values; state the palette is green-tinted, not neutral; explain why (brand, eye comfort). |
| Primary button | "Solid green with white bold text" | Contradicts `on-primary: #003915` and fails contrast; implementation followed the wrong sentence. | Specify: primary fill `primary` with text `on-primary` for dark, and Light-mode fill/text pair meeting ≥ 4.5 : 1. Ban white on green fills below a defined luminance. |
| Outgoing bubble | "Primary green with white text, or deep green if subdued" | Implementation uses a dark gradient and light-mode `emerald-100`; token missing. | Define `bubble-out` (fill, text, border, light + dark variants) and `bubble-in`; map to tokens used in `MessageBubble`. |
| Light theme | **Not mentioned** | An officially supported `html[data-theme="light"]` token set exists in CSS (`index.css:115-190`) with no documentation, no semantic remapping for `primary`, and ad-hoc remaps of Tailwind palette names. | Add a "Themes" section: canonical dark; documented light values for all semantic roles; rule that components may only use semantic tokens; a contrast table for core pairs in both themes. |
| Typography | 7 styles, Hanken Grotesk / Geist, 11–24 px | Does not cover display/hero sizes actually used (48–72 px marketing, 48 px app H1), defines only `headline-lg/md`, `body-lg/sm`, `label-md/sm`; code uses 10 px and 9 px; weights/letter-spacing drift. | Extend the scale: `display-lg` (marketing), `display-sm`, `headline-xl`, `title`, `body`, `caption`; specify minimum size (12 px) and when Geist is used; map to Tailwind utilities. |
| Layout & spacing | 4 px unit, sidebar 260 px, 16 px padding, three-pane | Sidebar value wrong; three-pane architecture only applies to `/chat`; Discover/Profile/Settings/Feed layouts are not described; breakpoints and tablet behaviour absent. | Document layout archetypes per route family (chat shell, content pages, settings, auth, marketing), named column widths, and responsive rules per breakpoint (mobile/tablet/desktop). |
| Elevation | "No shadows; tonal layering; 1 px borders" | `shadow-2xl` on Dialog, cards with shadows in light, glow shadows (`--shadow-glow-emerald`, `--shadow-bubble-sent`) in CSS already. | Decide the rule per theme (tonal + border in dark; subtle shadow allowed in light), define two elevation tokens, remove ad-hoc shadows. |
| Shapes | 8 px buttons/inputs, 12 px bubbles, round avatars, 10 px status dots | Implementation drifted to 12/16 px/pills. | Either enforce the documented values or update the doc to the actual recipe (e.g. controls 12 px, cards 16 px, dialogs 20 px) and list radius tokens per role. |
| Components | Buttons, inputs, bubbles, chips | Missing: navigation rail/bottom nav/tabs, dialog/sheet, dropdown, tooltip, toast, composer, message actions, cards, empty states, skeletons, avatars, flags, badges, focus states, disabled/loading states. Variants are described in prose only and the code contradicts them. | Add a component section per primitive: purpose, anatomy, sizes, states (default/hover/active/focus-visible/disabled/loading/error), do/don't, token mapping. Start with Button, Input, Dialog/Sheet, Nav items, Message bubble, Card. |
| Motion | Absent | No duration/easing/duration tokens despite an existing set of keyframes and transitions. | Add a short motion spec (see G.3). |
| Accessibility | Absent | No contrast rules, focus rules, target size, reduced motion, title/announcement rules. | Add an "Accessibility contract" section with the AA minimums and the measured traps to avoid (white on `primary`; `primary` as text on light). |
| Voice & copy | Partly implicit | Empty states are good; some jargon leaks ("Operational network connected", "WebRTC Calls & PWA Enabled"). | Add copy principles: user language over protocol names; one name per action; sentence case; numeric/date formatting per locale. |
| Governance | None | No statement that tokens are the only allowed source of color, no lint/check. | State "no raw hex or palette-named Tailwind color outside token definitions"; add the rule as a lint/test (see H). |

### G.3 Missing specifications that the implementation already needs

1. **Theme contract**: semantic roles (`background`, `surface`, `surface-raised`, `border`, `text`, `text-muted`, `primary`, `on-primary`, `primary-text`, `danger`, `focus-ring`, `overlay`) with dark and light values.
2. **Button matrix**: Primary / Secondary / Ghost / Outline / Danger × sizes (sm 36–40, md 44, lg 48) × icon-only. `Button.tsx` currently encodes a superset that no page adopts.
3. **Focus-ring spec** with `outline-offset` and contrast on every surface including primary buttons.
4. **Touch/input minimums**: 44 px hit area, 8 px spacing.
5. **Motion tokens**: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out`, `--ease-drawer`, durations (press 100–160 ms, popover 150–200 ms, dropdown 150–250 ms, modal/drawer 200–350 ms), reduced-motion policy (opacity-only), no animation for keyboard-initiated high-frequency actions.
6. **Overlay/sheet spec**: backdrop, radius, border, title/description placement, close affordance, focus trap, scroll lock, mobile bottom-sheet vs modal behaviour.
7. **Message spec**: bubble fill/text per theme, grouping gaps (documented 4 px same-sender / 16 px different-sender — verify implemented), max width, attachment states, pending/failed/read receipts.
8. **Data/date formatting** (the "Last seen on 12/23/2026" string is hard-coded US formatting in an English locale; i18n has pt-BR/es/fr — confirm `Intl.DateTimeFormat` usage everywhere).
9. **Empty/loading/error state catalogue** (which pages have them; skeleton vs spinner).
10. **Iconography**: use the existing `Icon`/`iconPaths` set, 1.75–2 px stroke, 20/24 px sizes; forbid one-off inline SVGs outside it.

### G.4 Component architecture guidance (no rewrite)

- Keep `features/*` structure.
- Introduce/standardise three primitives only where duplication demonstrably hurts: **`Overlay`/`Sheet`** (replaces 7 bespoke dialogs), **`Button`** adoption (fix tokens first, then replace raw primary buttons), **`TextField`** for auth/settings.
- Fold `Navbar.tsx` and `SiteNavbar.tsx` into one marketing header once one is confirmed obsolete.
- Do not create abstractions for one-off marketing sections.

---

## H. Recommended Improvements (consolidated register)

The tables below are the implementation backlog. Detailed descriptions, evidence and rationale live in sections C–G under each ID. Status column is for the team after triage.

### H.1 P0 — fix before further visual polish

| ID | Type | Problem | Why it matters | Proposed solution | Expected impact | Complexity | Where |
|---|---|---|---|---|---|---|---|
| A11Y-01 | A11Y | White text on primary green (3.13–3.77 : 1) across primary CTAs | Primary actions fail WCAG AA everywhere; token fix already exists | Adopt `primary`/`on-primary` pair; create one tokenised primary button; replace raw CTAs | AA-compliant primary actions in both themes; likely improves perceived button quality | S–M | `Button.tsx`, `AuthSubmitButton.tsx`, Discover/Friends/auth/marketing CTAs, `index.css` |
| A11Y-02 | A11Y | Light theme `text-primary` = 1.62 : 1 on public pages, including hero H1 | Entire light-mode marketing surface is unreadable at accent points | Add light-mode `primary-text` (e.g. `#047857`) and audit all `text-primary`/gradients | Light mode becomes genuinely usable; restores trust in "officially supported" theme | S–M | `index.css` light block; `HomePage`, `SiteNavbar`, `Navbar`, `FeaturesPage`, `ArchitecturePage`, `LegalLayout`, `SiteFooter`, `HowItWorksPage`, `SecurityPage`, `Terms/PrivacyPage`, `PreviewChat`, `FeatureCard` |

### H.2 P1 — high impact

| ID | Type | Problem | Why | Proposed solution | Impact | Complexity | Where |
|---|---|---|---|---|---|---|---|
| A11Y-03 | A11Y | Auth pages ignore light theme; placeholder 2.87 : 1; hard-coded hex | Jarring theme break at the highest-intent moment; hint text unreadable | Themed shared `AuthLayout` + `TextField`; tokens only; compliant placeholder | Consistent auth in both themes; accessibility | M | `components/Auth/*`, `LoginPage`, `ForgotPasswordPage`, `ResetPasswordPage`, `VerifyEmailPage`, `ConfirmEmailChangePage` |
| A11Y-04 | A11Y | No focus trap / scroll lock in `Dialog`; 7 custom modals diverge | Keyboard/AT users can reach obscured controls; inconsistent accessibility | One Overlay/Modal primitive with trap, inert, scroll lock, restore, Escape, labelled title; migrate modals | Predictable modal behaviour everywhere; less code | M | `ui/Dialog.tsx`, `CreateGroupDialog`, `GroupInfoModal`, `GroupSettings`, `UserSearchModal`, `DiscoverFiltersSheet`, `GroupFiltersSheet`, `SharedPostDialog` |
| A11Y-05 | A11Y / RSP | Touch targets 16–40 px on mobile | Mis-taps; Profile "Edit" at 39×16 essentially untappable | 44 px minimum hit areas; enlarge tabs/CTAs; audit with viewport script | Better mobile ergonomics | M | Profile inline edits, Settings tabs, Discover/Friends cards, `Button.tsx` size scale |
| A11Y-06 | A11Y | Call overlay not a dialog; no focus/label/Escape | Time-sensitive UI not announced; background reachable | Wrap in modal primitive; `aria-label`; live region; Escape handling; verify with 2 accounts | Accessible calling | S–M | `Chat/CallModal.tsx`, `ChatPage.tsx` |
| RSP-01 | RSP | Tablet 768–1023 px chat is 50/50 split + bottom nav | Primary task gets half the screen on tablets | Use single-pane drawer below `lg`, or narrow list and hide bottom nav in split mode | Usable tablet chat | M | `Sidebar.tsx:112`, `AppBottomNav.tsx`, `ChatPage.tsx` |
| RSP-02 | RSP / A11Y | Closed mobile conversation drawer remains focusable; no Escape | Invisible tab stops for keyboard/AT | `inert`/`aria-hidden` when closed; Escape closes; restore focus | Correct off-canvas behaviour | S–M | `Sidebar/Sidebar.tsx:111-115`, `ChatPage.tsx` |
| VIS-01 / 02 / 03 | VIS | `DESIGN.md` contradicts itself and the code; 4 token families; raw palette overrides | Every future UI change risks another drift; documentation cannot be trusted | Reconcile `DESIGN.md` (palette, button, bubble, light theme, layout, shapes); define semantic token contract for dark+light; deprecate `noir-*`/raw palette in favour of it over time | A single source of truth; cheaper future work | M–L (doc + staged token migration) | `DESIGN.md`, `index.css`, authenticated components |
| VIS-04 | VIS | 62 hard-coded hex / 52 `bg-[#]` break theming | Components silently ignore light mode | Replace with semantic tokens; add check forbidding raw hex in TSX | Theme completeness; maintainability | M | Auth, group dialogs, `UserSearchModal`, `MessageBubble`, `PreviewChat` |
| UX-01 / OPP-02 | UX/OPP | No notification/mention inbox | Users lose track of missed activity; below category baseline | Activity center (mentions, requests, invites, missed calls) with filters; reuse notification data | Retentive, trustworthy messaging | L | navigation + new feature + server persistence |
| UX-03 / OPP-07 | UX/OPP | 4-step signup contradicts "seconds" promise | Drop-off before first message | One-step account creation + skippable post-signup profile checklist; fix register title | Faster activation; better profile completion later | M | `RegisterForm.tsx`, `LoginPage.tsx`, Post-signup prompt |
| UX-05 / OPP-03 | UX/OPP | No conversation management actions | List collapses with volume; users can't triage | Row menu (desktop hover/focus, mobile long-press/swipe): Pin, Mute, Mark unread, Archive/Leave | List stays usable at scale | M–L | `RoomList.tsx`, server support |
| UX-09 | UX | Overlap Feed / Friends / Discover / Profile Wall; 6 mobile tabs | Users can't predict where things live; diluted nav | Define jobs per destination; re-home Feed/Find people; ≤5 mobile tabs | Clearer navigation and discovery | L | `navigation.ts`, `AppBottomNav.tsx`, pages, redirects |

### H.3 P2 — important refinements

| ID | Type | Problem | Proposed solution | Impact | Complexity |
|---|---|---|---|---|---|
| UX-02 / OPP-01 | UX/OPP | Search shows ⌘K everywhere and only filters messages | Platform-correct modifier; build global quick switcher (conversations, people, groups, commands) or align copy | Power-user speed; honest marketing | S → L |
| UX-04 | UX | Settings tabs not routable | Nested routes or `?tab=`; back-button returns to previous tab | Shareable/deep-linkable settings; predictable Back | S–M |
| UX-06 | UX | Duplicate title + description in settings | One header per section; cards carry fields only | Cleaner, more credible settings | S |
| UX-07 | UX | Discover Groups empty state has no CTA | "Create a public group" button opening existing dialog; collapse empty filters | Turns dead end into activation | S |
| UX-08 / OPP-06 | UX/OPP | "Add friend" dominant over "Chat" on Discover | Context-aware primary action; shared-interest signal; relative "last seen" | Faster path to conversation | S–M |
| UX-10 / OPP-08 | UX/OPP | Six separate "Edit" links on Profile; empty profile unbounded | Single edit mode + completion checklist | Less friction, more complete profiles | M |
| UX-11 | UX | Theme is only a "Dark mode" switch | Light / Dark / System segmented control | Honest theme support | S |
| UX-12 | UX | Register keeps "Log in" title/H1 | Mode-aware `<title>` and H1 emphasis | Correct announcements; less confusion | S |
| RSP-03 / A11Y-05 (follow-up checks) | RSP | Header/small elements after fixes | Add viewport audit script for <44 targets | Prevents regressions | S |
| RSP-04 | RSP | Mobile settings tabs clip and lose categories | Scroll fade/chevron, 40–44 px tabs, grouped selector | Discoverable settings on phones | S |
| RSP-06 | RSP | Six 10 px bottom-nav items | ≤5 tabs; 11–12 px labels with contrast | Better prioritisation and legibility | S–M |
| A11Y-07 | A11Y | Theme switch unnamed | `aria-labelledby` + `aria-describedby` | Screen-reader clarity | S |
| A11Y-08 | A11Y | Blank document titles on 5 authenticated routes | Per-route titles incl. room/group names | WCAG 2.4.2; usable history/tabs | S |
| A11Y-09 | A11Y | 216 occurrences of 9–11 px text | Floor of 12 px; body 13–14 px; new type tokens | Readability for all users | M |
| A11Y-10 | A11Y | Inconsistent focus indicators | `--focus-ring` token + shared utility on Button/inputs/cards | Reliable keyboard navigation | M |
| A11Y-12 | A11Y | No skip link | Skip-to-content link + `<main id>` | Bypass blocks | S |
| A11Y-13 | A11Y | Dropdown menu keyboard model; marketing mock input may be a dead tab stop | Full menu keyboard pattern; make mock non-focusable or functional | Fewer keyboard traps | S–M |
| VIS-05 | VIS | `Button` component used 7× vs 268 raw buttons; inconsistent sizes/radii | Adopt tokenised `Button` in a fixed size set where it replaces hand-rolled primaries | Uniform actions; fewer one-off classes | M |
| VIS-06 | VIS | Two marketing navbars; settings shows rail + second sidebar | Consolidate marketing nav; visual separation for settings subnav | Less duplicate code and visual competition | S–M |
| VIS-07 | VIS | Documented type scale unused; H1 sizes inconsistent | Adopt documented scale + display sizes; standardise page title sizes | Predictable hierarchy | M |
| VIS-08 | VIS | Inline SVG stroke drift | Route icons through `Icon`/`iconPaths`; one stroke scale | Optical consistency | M |
| VIS-09 | VIS | `.theme-transition *` global transition | Scope transition to color-bearing container or use View Transitions only where needed | Snappier theme switch | S |
| VIS-10 | VIS | Flag/emoji/asset mix | Standardise flags and brand illustration assets | Higher polish | S |

### H.4 P3 — polish & nice-to-have

| ID | Type | Item | Complexity |
|---|---|---|---|
| A11Y-11 | A11Y | Purposeful reduced-motion (opacity-only variants; `scroll-behavior: auto`; stop decorative loops) | S–M |
| RSP-05 | RSP | Reduce mobile hero preview height so features appear sooner | S |
| RSP-07 | RSP | Verify call overlay in short landscape; raise "+" button to 44 px | S |
| RSP-08 | RSP | Widen/reshape desktop Settings & Feed empty columns | S–M |
| VIS-01e/f | VIS | Full documentation sweep: motion, accessibility contract, states, component catalogue | M |
| UX-13 | UX | 404 for signed-in users offers "Back to chat" | S |
| UX-14 | UX | Add system-theme default + quick theme toggle in profile/rail menu | S |
| OPP-04 | OPP | Live latency/presence "signal" strip in chat header and auth status pill | M |
| OPP-05 | OPP | In-call chat, device selection, minimize-to-PIP call dock, real audio visualizer | L |

### H.5 Product opportunities (beyond fixes)

| ID | Opportunity | Why it differentiates ConvoTalk | Reference pattern (without copying) | Priority | Complexity |
|---|---|---|---|---|---|
| OPP-01 | **Command palette / quick switcher** (`Ctrl/⌘ K`): jump to conversation/person/group, start chat/group, open settings, run commands like "mark all read" | Delivers the already-promised "smart search" and rewards keyboard-first users; Slack's quick switcher is a beloved habit; Telegram has a search-first chat list | Slack ⌘K; Discord Quick Switcher (Ctrl K); Telegram search tabs | P2 | L |
| OPP-02 | **Activity inbox** for mentions, requests, group invites, missed calls, with filters and mark-all-read | Turns real-time events into a reliable history; complements presence rather than competing with it | Slack Activity; Discord Inbox; Telegram unread/mentions | P1 | L |
| OPP-03 | **Inbox triage**: pin/mute/mark unread/archive via context menu, long-press sheet, swipe actions | Necessary at scale and feels native on mobile; currently invisible | Telegram swipe/long-press; Discord right-click; Slack row menu | P1 | M–L |
| OPP-04 | **"Signal" identity layer**: show connection quality/latency/presence as a calm, branded telemetry strip (Geist microtype, dot-grid pulse) on the chat header, connection banner and auth pill | Turns an existing strength (real-time infrastructure) into something users can see and trust; differentiates from apps that hide connectivity | Discord voice latency indicator (different context); Status-style "online/typing" granularity | P3 | M |
| OPP-05 | **Calls as first-class companion**: in-call chat sheet, minimize-to-dock PiP while navigating the app, audio device picker, ringtone/vibration fallback, reconnect states | Calls currently end the chat context; keeping both alive is a concrete advantage in an all-in-one communication platform | Telegram in-call mini-player + chat; Discord call dock; WhatsApp minimized call pill | P3 | L |
| OPP-06 | **Discover context**: contextual primary action, shared-interest highlight, compact relative "last seen", group suggestions tied to interests | Faster path from discovery to conversation; makes the recommendation engine feel purposeful | Telegram "People nearby"/common groups (concept only); Discord mutual servers/friends | P2 | M |
| OPP-07 | **Deferred onboarding**: account in one step, skippable profile checklist on Chat empty state / Profile | Increases signup completion and makes "Get started in seconds" true | Telegram instant signup; Discord skippable onboarding | P1 | M |
| OPP-08 | **Profile completeness loop**: single edit mode + completeness hint shown on empty Profile and Discover cards | Better profiles make Discover and Friends more useful; also fixes fragmented editing | LinkedIn profile strength (concept); Discord "About me" editing | P2 | M |
| OPP-09 | **Group discovery seeding**: public-group empty state with create CTA + templates ("Study group", "Local community", "Project team") | Solves cold-start for the Groups half of Discover | Discord server templates; Slack channel templates (concept) | P2 | S–M |

### H.6 Competitive pattern assessment (Discord / Slack / Telegram)

| Area | Established pattern | ConvoTalk today | Verdict / where to differentiate |
|---|---|---|---|
| **Top-level navigation** | Discord: server rail + DM home, single inbox; Slack: workspace sidebar with Home/DMs/Activity/Files + ⌘K; Telegram: Chats-first list with tabs/folders, Settings behind hamburger | 5 app destinations + Settings; settings has its own subnav; marketing has separate header | Keep the rail (it is clean and scalable) but reduce the number of peer destinations and give Activity a home. ConvoTalk's **ownable difference** can be the "signal" presence/telemetry layer rather than more destinations. |
| **Messaging** | Slack/Discord: row context menus, unread dividers, mark unread, threads as first-class; Telegram: swipe actions, pinned chats, folders | Threads exist in code (`ThreadPanel`), pinned messages exist (`PinnedMessagesDialog`), reactions/replies/edits exist; triage actions do not | Strong parity in message rendering; missing the management layer around it. Adding context actions + unread divider closes the functional gap. |
| **Friends & discovery** | Discord: mutual friends/servers; Telegram: contacts import, "Who can message me"; Slack: invite-based, no discovery | Discover with filters, friend requests, People/Groups tabs, friend management | ConvoTalk's interest/language/location discovery is already more elaborate than Slack/Discord; the weak point is action hierarchy (Add friend over Chat) and empty-state activation. |
| **Notifications & feedback** | Discord Inbox, Slack Activity, Telegram unread counters + mute/archive; all have reviewable history | Push/badges/toasts only; no inbox | Real gap (UX-01). |
| **Onboarding** | Telegram: phone → code → name; Discord: invite → account → optional setup; Slack: workspace invite flow | 4-step wizard before any chat | Shorten to account step + deferred profile (UX-03). |
| **Mobile interaction** | Bottom tabs 4–5; channel list ↔ conversation single pane; swipe back; long-press menus; bottom sheets for filters | Single-pane chat + bottom nav (6) + filter sheets exist; back from chat goes to browser history rather than list (room change uses `navigate(..., {replace:true})`, so the browser Back leaves `/chat` entirely rather than returning to the list) | Already close; fix tablet breakpoint, touch targets and drawer accessibility. The `replace: true` navigation means Android-style back from a conversation exits chat rather than showing the list — consider a history entry per selected room on mobile. |
| **Visual/identity** | Dark + neon accent is the category default (Discord blurple, Telegram blue, Slack aubergine) | Green-tinted "Vibrant Noir" + dot grid + Hanken/Geist | The palette alone is not a differentiator; the **dot-grid "signal field", latency/presence telemetry, and Geist microtype** can be if made intentional (AEST-01, OPP-04). |

---

## I. Prioritisation

### P0 — critical (accessibility of primary tasks)
1. **A11Y-01** Primary CTA contrast (white on green; 3.13–3.77 : 1) — use `primary`/`on-primary` token pair.
2. **A11Y-02** Light theme primary text contrast on public pages (1.62 : 1 on hero/H links).

### P1 — high-impact
3. **A11Y-03 / VIS-04 (auth portion)** Themed auth surfaces; fix placeholder contrast (2.87 : 1).
4. **A11Y-04** Modal focus trap / inert / scroll lock; unify 8 modal implementations.
5. **A11Y-05 / RSP-03** 44 px touch targets (Profile 39×16 "Edit", Settings tabs 30 px, Discover/Friends 40 px).
6. **A11Y-06** Call overlay semantics and focus containment.
7. **RSP-01** Tablet chat breakpoint (768–1023 px).
8. **RSP-02** Off-canvas drawer focusability + Escape.
9. **VIS-01/02/03** Reconcile `DESIGN.md` + semantic token contract (dark + light); stop palette-name remapping.
10. **VIS-04 (rest)** Replace hard-coded hex in group dialogs, `UserSearchModal`, `MessageBubble`.
11. **UX-01 / OPP-02** Activity / notification inbox.
12. **UX-03 / OPP-07** Shorten signup; defer profile steps.
13. **UX-05 / OPP-03** Conversation triage actions.
14. **UX-09** Resolve Feed / Friends / Discover / Wall IA overlap; cap mobile nav.

### P2 — important refinement
15. UX-02 / OPP-01 Quick switcher + platform-correct shortcut + honest copy.
16. UX-04 Routable settings tabs.
17. UX-06 Remove duplicated settings headings/descriptions.
18. UX-07 / OPP-09 Discover Groups empty-state CTA + templates.
19. UX-08 / OPP-06 Discover action hierarchy + shared-interest signals.
20. UX-10 / OPP-08 Unified profile edit + completeness.
21. UX-11 Light/Dark/System theme selector.
22. UX-12 Mode-aware register title/H1.
23. RSP-04 Mobile settings tab affordance.
24. RSP-06 ≤5 bottom-nav items, larger labels.
25. A11Y-07 Switch accessible name.
26. A11Y-08 Route titles.
27. A11Y-09 Type floor (no 9–11 px).
28. A11Y-10 Focus-visible system.
29. A11Y-12 Skip link.
30. A11Y-13 Dropdown keyboard pattern; marketing mock tab stop.
31. VIS-05 `Button` adoption; VIS-06 navbar/settings sidebar cleanup; VIS-07 type scale; VIS-08 icon consolidation; VIS-09 scoped theme transition; VIS-10 asset cleanup.

### P3 — polish
32. A11Y-11 Purposeful reduced motion; RSP-05, RSP-07, RSP-08; UX-13 404; UX-14 quick theme; OPP-04 signal strip; OPP-05 call companion; documentation sweep (motion, a11y contract, component catalogue, states).

---

## J. Proposed Implementation Roadmap

Phases are ordered by dependency, not only priority. Each phase is independently shippable.

### Phase 0 — Baseline & guards (1–2 days, design + small code)
- Decide the token contract: canonical dark values (YAML) and light overrides for **every** semantic role, including `primary-text`, `on-primary`, `bubble-out`, `focus-ring`. Document decision in a short ADR or issue (do not edit `DESIGN.md` until the decision is accepted).
- Fix **A11Y-01 / A11Y-02** through tokens + `Button.tsx` + the highest-traffic CTAs (Discover "Add friend", Friends "Message", auth submit, marketing primary). This is the smallest change with the largest accessibility payoff.
- Add guard checks: (a) no raw hex in `client/src/**/*.tsx`; (b) contrast test for token pairs (`primary/on-primary`, `primary-text/background` in both themes); (c) lint for interactive elements smaller than 44 px on mobile is hard — instead add a Playwright audit script to the visual checks.
- **Regressions to watch:** hover/active green shades (currently `hover:bg-green-700`), gradient buttons on marketing (start/end colours), focus ring visibility on the new primary colour, light-mode logo/accents.
- **Dependencies:** none. **Unblocks:** Phase 1 token cleanup.

### Phase 1 — Theme completeness & accessibility foundations (4–6 days)
- **A11Y-03 / VIS-04 auth**: shared themed `AuthLayout`/`TextField`; remove hard-coded hex from `LoginForm`, `RegisterForm`, `AuthSubmitButton`, `ResetPasswordPage`, `LoginPage` illustration panel.
- **A11Y-04**: extend `Dialog` into the modal primitive (focus trap, background `inert`, scroll lock, reduced-motion-safe animation). Migrate `DiscoverFiltersSheet`, `GroupFiltersSheet`, `UserSearchModal`, `CreateGroupDialog`, `GroupInfoModal`, `GroupSettings`, `SharedPostDialog`. Convert sheets to a mobile bottom-sheet variant.
- **A11Y-06**: put `CallModal` on the same primitive (verify with two accounts on staging; test keyboard + screen reader).
- **A11Y-07, A11Y-08, A11Y-12, A11Y-10**: switch labels, route titles, skip link, focus tokens/utility — these are small and can ship in parallel.
- Replace remaining `bg-[#...]` in `MessageBubble`, `GroupSettings`, `UserSearchModal`, `PreviewChat` with tokens.
- **Regressions to watch:** every migrated dialog's focus order, autofocus targets (name input vs. least-destructive action in confirm dialogs), mobile sheet height/scroll inside chat, call controls reachable by keyboard, theme switch state in light mode, emoji picker inside composer.
- **Dependencies:** Phase 0 tokens.

### Phase 2 — Responsive & touch quality (3–4 days)
- **RSP-01** tablet breakpoint decision (recommended: single-pane + drawer below `lg`); update `Sidebar.tsx` widths and `AppBottomNav` visibility together.
- **RSP-02** drawer `inert`/Escape/focus restore.
- **A11Y-05 / RSP-03** 44 px hit areas: Profile inline edits → buttons or larger hit padding; Settings tabs; Discover/Friends primary buttons; composer `+`; touch target audit at 390/768/1024.
- **RSP-04 / RSP-06** settings mobile tabs + bottom-nav item count (the latter depends on the IA decision; can ship after Phase 3 if preferred).
- **A11Y-09** raise the type floor and nav label sizes alongside touch changes (same components, fewer passes).
- **Regressions to watch:** bottom-nav safe-area spacing, mobile chat composer height after raising `+`, sidebar width at exactly 1024 px (`lg`), long translated labels (pt-BR/es/fr) wrapping in 5 tabs, Profile card height on 390 px.
- **Dependencies:** Phase 1's drawer-as-modal work for RSP-02.

### Phase 3 — Information architecture & core flows (1–2 weeks)
- **UX-03 / OPP-07**: account creation in one step; post-signup checklist component reused on Chat empty state and Profile; fix register title (UX-12).
- **UX-09**: IA decision workshop (product + design): define one job per destination; move Feed / "Find people" / Wall entry points; reduce mobile nav to ≤5; add redirects and update `navigation.ts` + settings entry.
- **UX-04**: routable settings tabs (can ship before IA changes).
- **UX-06, UX-07, UX-08, UX-10, UX-11, UX-13, UX-14**: section dedupe, group empty-state CTA, Discover primary action, unified profile edit, theme selector, 404 state, quick theme toggle.
- **OPP-09** group templates if time.
- **Regressions to watch:** existing links/notifications pointing to `/discover/groups`, `/feed`, `/profile`; mobile back-stack behaviour after nav changes; onboarding analytics/activation funnel; `AuthProvider` redirects after registration; i18n keys for moved copy; e2e tests referencing routes (`client/e2e` if present).
- **Dependencies:** Phase 1 for the dialog used by "Create public group"; Phase 2 for tab/touch behaviour of any nav changes.

### Phase 4 — Conversation & notification capabilities (2–3 weeks, includes server work)
- **UX-05 / OPP-03**: row actions (hover/focus menu, long-press sheet, swipe) + server support for pin/mute/archive/mark-unread/leave; unread divider and "mark read/unread" feedback via existing toasts.
- **UX-01 / OPP-02**: Activity inbox (data model, persistence, endpoints, socket updates), entry point in nav/header, notification settings link.
- **UX-02 / OPP-01**: global quick switcher (`Ctrl/⌘ K`) built on existing search endpoints + recent items; platform-correct keycap; then update marketing copy to match reality.
- **OPP-04** signal/latency strip, **OPP-05** call dock/in-call chat if still on strategy.
- **Regressions to watch:** unread badge counts (`useRooms`, `totalUnread`), socket reconnect and idempotency, notification permission states, performance of large conversation lists, search debounce/rate limits, server rate limiting on new endpoints, e2e/E2E coverage for chat selection and notification flows.
- **Dependencies:** Phase 3 IA for nav placement; token/modal work from Phases 0–1 for new surfaces.

### Phase 5 — Documentation & polish (3–5 days, can overlap with Phase 2–4)
- Rewrite `DESIGN.md` sections that conflict with the accepted tokens: Colors, Colors prose, Buttons, Message bubbles, Layout, Shapes, Elevation; add **Themes**, **Motion**, **Accessibility contract**, **Component catalogue**, **Copy**, **Governance** (see G.2–G.3). This is documentation only and should start once Phase 0 decisions are final.
- **VIS-05/06/07/08/09/10**: adopt `Button` where primary buttons remain bespoke, merge navbars, type scale, icon consolidation, scoped theme transition, asset cleanup.
- **A11Y-11, A11Y-13**: purposeful reduced motion; dropdown keyboard pattern; make the marketing preview non-focusable or functional.
- **RSP-05/07/08**, **OPP-06**, visual polish from AEST items.
- **Regressions to watch:** documentation and code drifting again — tie the doc update to the same PR as the token changes, and add the contrast/hex checks so the rules are enforced by tools rather than memory.

### Aesthetic direction note (not scheduled as "fixes")

The "Vibrant Noir Chat" identity is worth keeping. To make it feel *owned* rather than category-default (dark + neon green is a common AI/market pattern, and the marketing page currently uses several template signifiers: centred gradient headline, uppercase eyebrow chips, numbered steps, macOS window chrome), commit to one signature element and let the rest stay quiet. The most credible candidate already exists in the product: the **dot-grid "signal field"** plus **Geist microtype telemetry** (latency, presence, delivery states). Applying that motif to the connection banner, call stage and marketing preview would make ConvoTalk recognisable from a screenshot without changing palette or adding decoration.

---

## Appendix A — Evidence index

### Screenshots (`docs/design/screenshots/`)

| File | What it shows |
|---|---|
| `home-dark-1440.png` / `home-light-1440.png` / `home-mobile-390.png` | Marketing home in both themes and mobile; light hero contrast failure |
| `features-dark-1440.png`, `how-it-works-dark-1440.png` | Marketing subpages; repeated hero pattern |
| `not-found-dark-1440.png` | 404 |
| `login-dark-1440.png`, `login-light-1440.png`, `login-mobile-390.png` | Login; light-mode theme break, mobile layout |
| `register-dark-1440.png` | Step 1 of 4 sign-up, captured mid entrance animation |
| `chat-dark-1440.png`, `chat-light-1440.png`, `chat-tablet-768.png`, `chat-mobile-390.png` | Chat shell across themes/viewports; tablet split; bottom nav |
| `feed-dark-1440.png` | Feed page (empty state) |
| `discover-dark-1440.png`, `discover-mobile-390.png`, `discover-groups-dark-1440.png` | Discover people/groups, mobile filter sheet trigger, empty groups |
| `friends-dark-1440.png` | Friends tabs and card |
| `profile-dark-1440.png`, `profile-light-1440.png` | Profile layout, inline edits, light theme |
| `settings-dark-1440.png`, `settings-appearance-dark-1440.png`, `settings-light-1440.png`, `settings-tablet-768.png`, `settings-mobile-390.png` | Settings shell, duplicated headings, appearance switch, mobile tabs |
| `home-mobile-390.png` | Mobile marketing |

### Measurements recorded during the audit

- **Contrast (computed):** `#fff` on `#00a84b` 3.13; `#fff` on `#16a34a` 3.30; `#fff` on `#059669` 3.77; `#003915` on `#59e07b` 7.75; `#59e07b` on `#f8fafc` 1.62; `#34d399` on `#f8fafc` 1.84; `#16a34a` on `#f8fafc` 3.15; `#047857` on `#f8fafc` 5.24; placeholder `zinc-500` on auth input 2.87 (rendered) / 4.41 (light); `#64748b` on `#f8fafc` 4.55; `#7c8e83` on `#111714` 5.23.
- **Touch targets at 390×844:** see RSP-03 table (Discover 11/36 small, Profile 17/33, Settings 12/34, Friends 7/23).
- **Titles observed:** `/` "Chat in real time | ConvoTalk"; `/login` "Log in | ConvoTalk"; `/login?mode=register` "Log in | ConvoTalk"; `/forgot-password` "Reset password | ConvoTalk"; `/feed`, `/discover`, `/discover/groups`, `/friends`, `/profile`, `/settings` → `""`; `/chat` → "ConvoTalk".
- **Overflow:** no horizontal overflow at 390 px or 768 px on any inspected route (`scrollWidth == clientWidth`).
- **Source counters (client/src, excluding tests):** 166 TSX files; `<button>` 268 vs `<Button>` 7 (3 importing files); `noir-*` 1,217; `emerald-*` 878; `text-xs` 396; `text-[10px]` 77; `text-[11px]` 137; `text-[9px]` 2; `focus-visible` 19; `prefers-reduced-motion` 1 (global CSS); `transition-all` 0; `aria-label` 188; `role="dialog"` 9 (only `Dialog.tsx` is shared); hex colours in TSX 62; `bg-[#…]` 52; arbitrary `[#/rgb/px]` utilities 340.

### Appendix B — Reproduction snippets

- Tablet chat: open `/chat` at 768×1024 with a room selected → sidebar 384 px static + chat 384 px + bottom nav visible.
- Light auth break: set `localStorage['convo-talk-theme']='light'` in an unauthenticated context and open `/login` → page remains dark green.
- Light marketing contrast: open `/` in light theme → headline accent "In real time." / "Em tempo real." is pale green on near-white.
- Blank titles: after login navigate to `/feed` and read `document.title` → `""`.
- Dialog scroll lock: open "Create group" and read `document.body.style.overflow` → `""` while the overlay is fixed.

---

*End of report. No application code, `DESIGN.md`, or dependencies were changed; the only files created are this report and the screenshots under `docs/design/screenshots/`.*
