# Phase 3 - Information Architecture & Core Flows

**Status:** Final implementation-ready plan (not implemented)
**Date:** 2026-12-28
**Scope:** ConvoTalk authenticated and public IA, navigation, registration/onboarding guidance, Settings, Discover/Groups/Friends, profile editing, theme preference, 404 and document titles.
**Constraints:** Preserve existing functionality and shared links. Respect `AGENTS.md`, `DESIGN.md`, `docs/TOKEN-CONTRACT.md`, WCAG 2.2 AA, 44 px targets, light/dark resolved themes, `en`/`es`/`pt-BR`/`fr`, and 1440/768/390 viewports. No backend schema or endpoint change, no broad design-system migration, and no unrelated refactor.

---

## 1. Executive Summary

ConvoTalk currently has six mobile primary destinations while desktop has five plus utility actions. Settings sections are local tab state, registration lives at `/login?mode=register`, profile editing is inline on the profile view, the theme is a two-value local preference, and 404 copy is English-only. Storage, routing and hosting details have gaps that would make a surface-only IA change unreliable.

Phase 3 adopts the approved **Option A** model: five primary destinations - **Chat, Feed, Discover, Friends, Profile** - with **Settings as a utility** reached from the desktop rail and from the canonical self Profile page on mobile/tablet. Discover owns People and public Groups. Friends remains separate. Public-profile editing moves to one verified-only `/profile/edit` page, while name and sign-in email remain in Settings > Account. Settings gets a `/settings` overview and eight routable section URLs. Registration gets a localized `/register` route and a non-blocking, data-derived Getting started panel on the empty Chat screen. Theme becomes System / Light / Dark. 404 pages and all touched-page titles become localized and route-owned.

The final review resolves four ambiguities:

- **Getting started is an action panel, not a profile-completion score.** It has two universal conversation actions and one optional status action only when the user is verified and status is empty. It never computes completeness from optional profile fields, never uses a stored dismissal, and disappears for the whole screen once any room exists.
- **Mobile navigation is specified as a five-column grid with visible single-line labels**, 64 px content row plus safe-area padding, 20 px icons, 12 px labels, full-cell 44 px+ targets, no horizontal scroll, and localized short labels where required (French Feed uses "Fil").
- **A lightweight status shortcut is approved.** On the canonical self Profile view, a secondary verified-only "Add a status"/"Edit status" link opens `/profile/edit#status`; it never edits inline and never appears on public profiles. The editor page remains the only full editor.
- **Theme is initialized before React renders without changing CSP.** A synchronous module helper runs in `main.tsx` before `createRoot`, reads storage once, resolves System via `matchMedia`, and applies only `light`/`dark` to `data-theme` and `color-scheme`. No inline script is added, because the server CSP is `script-src 'self'`.

No backend endpoint or schema change is required. All work reuses existing APIs, authorization and user/room data.

---

## 2. Verified Current State (2026-12-28)

| Area | Evidence in current code | Planning implication |
|---|---|---|
| Mobile navigation | `client/src/components/Navigation/navigation.ts` defines `NAV_ITEMS` (5) and `MOBILE_NAV_ITEMS = [...NAV_ITEMS, SETTINGS_ITEM]`. `AppBottomNav.tsx` renders six `flex-1` links in a 64 px + safe-area bar; it is hidden only at `lg` (1024 px). `AppRail.tsx` renders five primary links plus Settings and Logout. | Remove Settings from the bottom bar; make the remaining five usable at 390 and 768; keep the rail's utility actions. |
| Mobile labels and targets | Labels use `text-xs leading-none`; only Settings has a `shortLabelKey`. French Feed is "Fil d'actualité". Icons are 20 px; the unread badge is an absolutely positioned visual count inside the Chat link. | Add localized short-label keys; specify distribution, wrapping, badge accessibility and exact target behavior. |
| Settings | `client/src/pages/SettingsPage.tsx` stores `activeTab` locally; eight sections are buttons in a tab-like UI; header back calls `navigate("/chat")`; title is only "Settings". | Convert to routed overview/sections with real links, localized section titles, deterministic up-navigation and direct-load behavior. |
| Login/Register | `/login?mode=register` toggles `LoginPage` local state. `AuthTabs` buttons switch without URL changes. `RegisterForm` is a four-step local-state wizard: account, about, location, languages. `/register` is absent from routes and `PUBLIC_PATHS`. Internal marketing CTAs currently link to `/login?mode=register`. | Add canonical localized `/register`, migrate internal CTAs, preserve old links with replace redirects, and keep registration state non-persistent. |
| Registration fields and result | The server/model require name, email, password and registration collects gender, birthdate, country, city and at least one language. Status, avatar, bio and interests are optional profile data. `register` can return a token or a verification message. | Do not treat optional profile fields as required completion. Handle token and no-token outcomes explicitly. Never persist a registration draft containing a password. |
| Chat empty state and rooms | `ChatPage.tsx` shows the empty state only after loading/error branches, with no matching active room and `rooms.length === 0`. It renders heading/description, `SuggestedUsers` (independent `/users/suggestions` request) and a mobile "Open conversations" button. `RoomsProvider` accepts cached rooms; `roomsLoading` starts false with a cache; refresh failures do not set `roomsError` when cached data loaded. | Derive checklist visibility from the visible empty state and the canonical `/chat` route, not from a new fetch. Do not duplicate suggestion/profile-completion logic. |
| Discover / Groups | `DiscoverPage.tsx` and `DiscoverGroupsPage.tsx` already use routable tabs and URL filters; both use a shared title. `CreateGroupDialog` is mounted in `Sidebar`; the Groups empty state offers only Clear filters when filters exist. Joining awaits `loadRooms()` then pushes `/chat/:roomId`. | Reuse the dialog from Groups, define filtered vs unfiltered empty actions, await room refresh, and make page titles distinct. |
| Friends | `/friends` is top-level; active tab is local state (`friends`/`incoming`/`outgoing`); one header "Find people" link exists; empty states are copy-only. Tabs are ARIA tabs backed by buttons. | Make tabs URL-query state with real links, keep the single header CTA and preserve existing data/action behavior. |
| Profile | Self `/profile` supports inline editing through `useProfileSectionEditor` (bio, interests, status, details, languages) and inline avatar controls. Editing is gated by `user.verified`. `isSelf` is ID-based, not route-based. Name/email use `ProfileForm` in Settings. | Move all public-profile editing to `/profile/edit`, make `/profile` read-only, add a targeted status shortcut, and keep edit affordances off `/profile/:userId`, including when `:userId` is the current user. |
| Theme | `Theme` is only `"dark" | "light"`. `ThemeProvider` reads `convo-talk-theme`, defaults dark, writes storage and sets `data-theme`/`color-scheme` in an effect. `ThemeToggle` is a test-coupled `role="switch"`. No pre-React initialization exists. | Introduce `system | light | dark` preference separate from resolved `light | dark`, CSP-safe boot initialization, live OS listener/cleanup and storage-failure handling. |
| CSP / HTML | `client/index.html` has no inline theme script. Server Helmet uses `scriptSrc: ["'self'"]`; style inline is already allowed. `main.tsx` mounts `ThemeProvider` inside `StrictMode`. | Initialize synchronously in the application module before `createRoot`; do not add an inline script or weaken CSP. |
| 404 / titles | `NotFoundPage.tsx` has hard-coded English copy, English `SEO` title and fixed links. Public/auth pages use Helmet `SEO`; app pages use `usePageTitle`, which adds `| ConvoTalk` and the unread prefix. Settings banner does not use shared in-app 404 content. | Create one auth-aware localized 404 content component, separate title ownership by page class, and add an in-app invalid-section path. |
| Hosting fallback | `client/netlify.toml` has explicit app-shell rewrites but no `/friends`, `/discover/*`, or `/settings/*` rule. `client/nginx.conf` routes `discover|profile|settings` but omits `friends` from both the SPA location regex and the `X-Robots-Tag` map. Existing `/profile/*` covers `/profile/edit`. | Add targeted fallback rules; do not introduce a broad catch-all that turns unknown URLs into soft 404s. Verify hosted direct loads, not only Vite dev fallback. |
| Test coupling | `ThemeToggle.test.tsx`, `theme-contrast.spec.ts`, `touch-targets.spec.ts`, settings/navigation tests, `RegisterForm.test.tsx`, `routing.test.ts` and locale parity tests assume current selectors/routes. | Update tests in the same workstream as behavior; preserve or increase coverage, never drop cases to accommodate selectors. |

Historical `UI-UX-AUDIT.md` findings are evidence only. Current code and the approved Phase 1/2 work supersede stale claims; existing broad title, touch-target and theme coverage must be retained.

---

## 3. Goals and Non-Goals

### Goals

1. Reduce primary mobile navigation to five destinations and make it usable with visible labels at 390 and 768 in all four locales.
2. Make Settings sections deep-linkable with deterministic back/forward and direct-load behavior.
3. Give registration a canonical localized URL, predictable wizard history/guards, and non-blocking first-conversation guidance with no persistence.
4. Make Discover, Groups and Friends action hierarchy and empty states unambiguous without merging product areas.
5. Consolidate public-profile editing in `/profile/edit`; keep identity/email security in Settings Account; provide only a safe status shortcut.
6. Make theme preference explicit (System/Light/Dark), accessible, live-reactive, safe under storage/media failures, and flash-free before React.
7. Make 404 handling, titles, active states and hosting fallbacks consistent across routes and locales.
8. Preserve all shared links, APIs, permissions and data.

### Non-Goals / Scope Exclusions

No backend schema or endpoint change; no onboarding persistence or new fields; no mandatory onboarding gate; no analytics/telemetry provider or third-party tag; no notification infrastructure or new notification types; no Activity Inbox, command palette, pin/mute/archive/mark-unread, call dock or new chat features; no Feed/Chat visual redesign; no broad design-system, token or Phase 2 visual migration; no merging Friends into Discover; no unrelated refactor; no registration draft persistence; no server-synced theme preference; no new marketing/legal copy beyond localized route/link integration. Conflicts discovered during implementation are reported rather than resolved by expanding scope.

---

## 4. IA Recommendation (Approved Option A)

### Option A - Five primary destinations, Settings as utility (selected)

- Primary: **Chat, Feed, Discover, Friends, Profile**.
- Discover contains routable **People** and **Groups** tabs.
- Settings is an unlisted utility: rail action on desktop (`>= 1024 px`) and a Settings row on the canonical self Profile view below `lg` (mobile/tablet).
- Settings is a routed overview plus eight section routes.

Why selected: it matches the existing desktop primary set, removes the sixth competing mobile item with minimal migration, keeps discovery distinct from relationship management, and preserves `/friends`, `/discover/groups`, `/profile/:userId` and `/settings`.

### Option B - Four destinations with Friends folded into Discover (not selected)

Would require a `/friends` redirect, nested Discover/Friends tabs and larger state migration. Deferred; it is not an implementation alternative in Phase 3.

### Option C - Six primary destinations (rejected)

Leaves Settings competing with core areas and fails the five-destination rule.

| Criterion | A (selected) | B | C |
|---|---|---|---|
| Mobile primary count <= 5 | Yes (5) | Yes (4) | No (6) |
| Aligns with desktop rail | Yes | Requires rail change | No |
| Preserves `/friends` directly | Yes | No | Yes |
| Social clarity | Discovery vs relationships | Mixed hub | Friends appears both primary and nested |
| Migration size | Low-medium | Medium-high | N/A |

### Destination Model

| Destination | Route(s) | Purpose / actions | Notes |
|---|---|---|---|
| Chat | `/chat`, `/chat/:roomId` | Open conversations; start direct/group chat; empty-state guidance | Sidebar retains room list and create-group dialog; mobile room drawer behavior unchanged |
| Feed | `/feed` | Social posts | Existing `?post=` and `?q=` behavior preserved |
| Discover | `/discover`, `/discover/groups` | Find people; message/profile/friend; join/preview/create public groups | Filters stay in query params; tabs remain real URLs |
| Friends | `/friends` | Accepted friends and incoming/outgoing requests; message friend; accept/reject/cancel/remove | Canonical `?tab=incoming` or `?tab=outgoing`; no tab param is accepted friends |
| Profile | `/profile`, `/profile/edit`, `/profile/:userId` | Own/public profile; single public-profile editor; share/message | Settings shortcut on canonical own view; public profiles and own-ID public URL are read-only |
| Settings (utility) | `/settings`, `/settings/:section` | Overview and eight sections | Not primary; no bottom-nav item |

---

## 5. Navigation Specification

### 5.1 Primary Navigation and Settings Entry

Order: Chat -> `/chat`; Feed -> `/feed`; Discover -> `/discover`; Friends -> `/friends`; Profile -> `/profile`.

- **Desktop (`>= 1024 px`)**: the left rail shows those five primary links. Settings gear and Logout stay utility actions below the primary group. Settings is active on `/settings` and `/settings/*`; primary links are inactive there.
- **Mobile and tablet (`< 1024 px`)**: the bottom bar shows exactly those five links. `SETTINGS_ITEM` is not rendered there. The bottom bar remains the navigation at 768; the rail does not appear until `lg`.
- **Settings entry on Profile**: only on `/profile` (not `/profile/:userId`), only when the profile is the authenticated user's own, render a Settings link/row below `lg` (`lg:hidden`). It has a gear icon, visible localized label, at least 44 x 44 px target, and appears for verified and unverified users. It is hidden at `lg+`, where the rail gear is the Settings entry. No Settings utility is placed in the bottom bar.
- **Active matching**: exact path or boundary-safe child path (`/chat/...`, `/profile/...`, `/discover/groups`). `/settings` and `/settings/*` never mark a primary destination. `/profile/edit` and `/profile/:userId` mark Profile on mobile/tablet and Profile in the rail. Queries/hashes do not affect primary active matching.
- Chat room switching inside Chat keeps `replace: true`; the shell behavior is unchanged.
- The Chat page keeps its existing mobile room drawer; no global header is added.

### 5.2 Mobile Bottom Bar - Exact Usability Contract

The bar is a single navigation landmark with five equal cells.

| Property | Required behavior |
|---|---|
| Structure | `<nav>` containing five `<Link>` cells in a CSS grid: 5 equal `minmax(0, 1fr)` columns, full available width, no horizontal scroll. Do not use a horizontally scrolling strip. |
| Height and safe area | Content row is 4rem (64 px). Bar total height is `calc(4rem + env(safe-area-inset-bottom, 0px))`; bottom padding equals the safe-area inset. Keep `--app-bottom-nav-h` and the existing hidden/`inert`/translated behavior used by Chat. |
| Cell target | Entire cell is the link. Width = viewport / 5 (78 px at 390, 153.6 px at 768); height = 64 px. Minimum target is therefore at least 44 x 44 px at both widths; do not shrink, overlap or add gaps between hit areas. |
| Distribution | Full-width equal columns at both 390 and 768; no max-width grouping, no side margins. Content is centered in each cell; 768 keeps the same spacing model and does not scale icons/type up. Bare rail starts only at 1024. |
| Internal layout | Flex column, centered, 4 px gap, icon 20 x 20 px (`viewBox 0 0 24 24`, stroke 1.8), label 12 px, font-weight 500, line-height 16 px, single line. Do not use labels below 12 px. Content block is vertically centered in the 64 px row. |
| Wrapping / truncation | `white-space: nowrap`; no ellipsis, no `truncate`, no clipping/`overflow-hidden` on the label, no font scaling to fit, no two-line labels. If a translation does not fit, add a localized short-label key instead of shrinking. Do not rely on `overflow-hidden` to hide overflow; tests must prove labels fit inside their cell. |
| Active state | Active link has `aria-current="page"`, primary-colored icon and label, and a visible 32 x 2 px primary indicator at the top of its cell. Inactive links use `text-on-surface-variant` and no indicator. Icon/label weight and size do not change between states. The indicator is a non-color cue; focus ring remains visible and is not clipped. |
| Unread badge | Chat only. Visible only when `totalUnread > 0`; displays count 1-99, `99+` above 99. Badge is positioned at the icon's top-right, does not overlap the label or another cell, and does not change column width. Visual count is `aria-hidden`; the link includes a visually hidden localized count/plural suffix so AT announces e.g. "Chat, 3 unread conversations". No badge or suffix at zero. Use existing `useRooms().totalUnread` semantics; no live region. |
| Other states | 44 px+ focus-visible styling from the shared focus recipe; keyboard order follows the five links; decorative icons are `aria-hidden`; the bar does not cover content because `--app-bottom-nav-h` reserves its height. Existing skip link and main-content behavior remain. |

**Visible and accessible mobile/rail labels (short-label keys are real translations):**

| Locale | Chat | Feed | Discover | Friends | Profile |
|---|---|---|---|---|---|
| `en` | Chat | Feed | Discover | Friends | Profile |
| `es` | Chat | Feed | Descubrir | Amigos | Perfil |
| `pt-BR` | Chat | Feed | Descobrir | Amigos | Perfil |
| `fr` | Chat | Fil | Decouvrir (with accent in catalog) | Amis | Profil |

French Feed is shortened from "Fil d'actualite" to "Fil" and uses the short key in both bottom bar and rail so the rail does not overflow either. All other visible labels equal their existing full labels. Keep full-label keys as the source for accessible descriptions/titles where the UI already uses `title`; do not announce truncated/generated text. Any future change that does not fit at 390 must add a translation key, not CSS ellipsis. English, Spanish, Portuguese and French are each verified at 390 and 768 for this table.

### 5.3 Settings Internal Navigation

- `/settings` is the **Settings overview**, grouped as Account (Account, Security & Access, Active Sessions), Preferences (Appearance, Language, Notifications, Blocked Users) and Advanced (Danger Zone).
- **Below 768 px (390 mobile)**: overview is a vertical list of section links grouped by category, each at least 44 px high. A section shows a header "Back to settings" link to `/settings`; switching sections is a two-tap flow (overview then choose). No eight-item tab strip and no horizontal scrolling.
- **At 768 px and above**: a persistent grouped section sidebar replaces the list-only navigation; section links are direct. The main pane uses one column and must not overflow at 768 alongside the bottom bar. The overview still exists and shows the same grouped links in the main pane.
- Section links are real `<Link>` anchors with `aria-current="page"` when active. Do not use `role="tab"` for page-level URLs.
- Headings: overview has one visible `h1` "Settings"; a section has one `h1` equal to its section name. Remove duplicate tab/heading hierarchies. Sidebar group labels are not headings that compete with the page `h1`.
- Parent/up navigation uses deterministic links (see 7.3): section header "Back to settings" -> `/settings`; overview header "Back to profile" -> `/profile`. These parent links replace the current history entry rather than calling `navigate(-1)`.

### 5.4 Profile Status Shortcut (Approved Lightweight Exception)

- On the canonical own `/profile` only, the Status display may include one secondary text link:
  - Visible labeled "Add a status" when `status.trim()` is empty;
  - "Edit status" when present.
- It is shown only when the profile belongs to the signed-in user, the route has no `:userId`, and `user.verified` is true. It uses a 44 px minimum hit area and focus ring.
- It navigates to `/profile/edit#status` (push). It does not open an inline field, save, or duplicate the editor.
- For unverified users, other users, and `/profile/:userId` (even if the ID equals the signed-in user), no shortcut appears. The read-only status remains.
- The shortcut is optional; the primary "Edit profile" action remains the complete entry point.

---

## 6. Route Map, Migration and Navigation Semantics

### 6.1 Routes

| Type | Path | Notes |
|---|---|---|
| Public localized | `/`, `/login`, `/register` (new), `/terms`, `/privacy`, `/forgot-password`, `/features`, `/how-it-works`, `/architecture`, `/security` | Non-default locales use `/es`, `/pt-br`, `/fr`; `/en` still redirects to unprefixed. `/register` is added to `PUBLIC_PATHS`, both router trees, prerender list, SEO verification and generated sitemap. |
| Account (non-localized) | `/verify-email`, `/confirm-email-change`, `/reset-password` | Unchanged; never locale-prefixed. |
| Authenticated app | `/chat`, `/chat/:roomId`, `/feed`, `/discover`, `/discover/groups`, `/friends`, `/profile`, `/profile/edit` (new), `/profile/:userId`, `/settings`, `/settings/:section` | All behind `PrivateRoute` inside `AppLayout`. Existing env-based routing applies. |
| Settings sections | `/settings/account`, `/settings/security`, `/settings/sessions`, `/settings/appearance`, `/settings/language`, `/settings/notifications`, `/settings/blocked`, `/settings/danger` | Only the fixed eight slugs are valid. Invalid single slug renders localized in-app not-found content in the shell. Deeper unknown paths fall through to the localized top-level 404. |
| Register wizard states | `/register`, `/register?step=about`, `/register?step=location`, `/register?step=languages` | Account step has no `step` param. `?step=account` is normalized to `/register` with replace. Unknown values or missing earlier data redirect with replace to the earliest incomplete step. |
| Friends states | `/friends`, `/friends?tab=incoming`, `/friends?tab=outgoing` | Missing tab or `?tab=friends` means accepted friends; explicit `tab=friends` and invalid values are normalized to `/friends` with replace. |
| Catch-all | `*` | Localized, auth-aware top-level 404. |

**Route precedence and matching:** declare `/profile/edit` explicitly before `/profile/:userId` (React Router ranking also prefers static segments; tests must prove both direct URLs). Declare `/discover/groups` as today. Use a nested Settings layout with an index route for `/settings` and one validated `:section` route. `/register` is a distinct PublicRoute and never relies on `/login` state. Static routes must still work on direct load and reload; route order in source is documented and covered by tests, not assumed.

### 6.2 Redirects, Canonicalization and Compatibility

| Old / non-canonical URL | Required behavior |
|---|---|
| `/login?mode=register` and localized `/es/login?mode=register` etc. | Client-side `<Navigate replace>` to the same locale's `/register`. Authenticated users still go to `/chat` through PublicRoute first. Other `/login` query values are not auth modes and are ignored/dropped by login page behavior. |
| `/login` | Still login. Auth tabs are links to `/login` and localized `/register`; no register mode inside LoginPage. |
| `/settings` | Settings overview hub. All existing links still resolve. |
| `/settings/<valid>` | Canonical deep link; reload/direct load renders that section. |
| `/profile/edit` | Static editor route; wins over `:userId`. Hosting `/profile/*` fallback must serve the app. |
| `/profile/:userId` | Public read-only profile. If `:userId` equals the signed-in user, still read-only with no edit/settings shortcuts. |
| `/friends?tab=...` | Valid tabs are shareable; invalid explicit tab canonicalizes to `/friends` with replace without creating a Back loop. |
| `/login?mode=register#...` / other queries | Preserve locale only; drop mode after building canonical `/register`. Hash is not used by auth. No analytics query migration is added. |
| `/chat/:unknownRoom` | Existing recovery/fallback stays replace based; never creates a history loop. |
| `/en/...` | Existing redirect to the unprefixed path stays. |

### 6.3 History and Back/Forward Rules

No generic "has in-app history" helper is introduced. Use three explicit classes of navigation:

1. **Peer navigation pushes**: primary nav, Discover/Friends tab links, Settings sidebar section links, overview -> section links, Profile -> Edit profile, status shortcut, opening a room/group from outside Chat, auth-register wizard Next (per completed step). Browser Back/Forward moves through them.
2. **Parent/up links replace**: section header "Back to settings" -> `/settings`; overview header "Back to profile" -> `/profile`; editor header/back "Back to profile" -> `/profile`; editor "View profile" uses the same behavior. These are `<Link replace>` destinations, not `navigate(-1)`, so they never bounce to a child and do not depend on history depth. Browser Back remains the real history control.
3. **Programmatic canonicalization/recovery replaces**: auth guard redirects, `/login?mode=register` -> `/register`, invalid step/guard redirects, auth-tab switches, normalized Friends tab, invalid chat recovery, registration success (token -> `/chat`; no-token success canonicalizes `/register` and locks the success state), and profile status hash focus must not add history.

Specific consequences:

- Chat room switching keeps replace; opening a room/group from Discover, Friends or Profile pushes so Back returns to the source. Sidebar-created direct/group conversations stay replace-navigated inside Chat.
- Auth tabs switch between `/login` and `/register` with `<Link replace>` so Back leaves the auth flow instead of toggling tabs. Auth guard redirects (`PrivateRoute` -> login, `PublicRoute` -> app) use replace. Successful login/register transitions replace the auth entry.
- Register Next validates the current step and pushes the next canonical step URL. The wizard Back button calls `navigate(-1)` only for steps after Account; direct/reloaded later-step URLs are guard-redirected to the earliest incomplete step with replace, so step > Account reached during normal use always has its prior wizard step in history. Browser Back/Forward updates the visible step from the URL while component state remains mounted. If earlier data was invalidated, a guarded redirect replaces the entry; it must not push a loop.
- After account creation the draft is terminal. With a token: replace to `/chat`. Without a token: replace the wizard URL to `/register`, show a success/verification panel with Login link, and ignore/canonicalize old wizard step URLs without reopening an editable form or resubmitting. No registration draft (including password) is written to local/session storage.
- Back from Settings/editor without using the parent link follows normal history; parent replace links are deterministic on direct entry. Invalid Settings slug stays on its URL and shows not-found content (no redirect), so Back is not polluted.
- No unsaved-change prompt is added for registration/profile editing; each editor section explicitly cancels/resets its own draft. Tests document this behavior.

### 6.4 Hosting Fallback Contract

- The app must be served for direct requests to `/friends`, `/discover/groups`, `/profile/edit`, `/settings/<valid-or-invalid-slug>`, existing chat/account-app routes, and the existing listed routes. `/register` and other prerendered public pages are served as static prerendered files, not rewritten to the app shell.
- Do not add a broad `/*` rewrite: unknown non-app URLs must still return the real 404 page while recognized app-shell URLs return the SPA. Netlify and nginx need explicit targeted rules; details are owned by WS7. This is a release gate and must be tested on a preview/production-like host, not only Vite dev.

---
## 7. Core Journeys (A-F)

### A. Register, verify and start using the app

1. A visitor reaches localized `/register` from a marketing CTA, `/login` tab, or old `/login?mode=register` redirect. The auth card tabs are real replace-links between localized `/login` and `/register`.
2. The four-step wizard uses existing validation in this order: Account (name/email/password), About you (gender/birthdate), Location (country/city), Languages (at least one language and accepted terms on submit). Step URLs and guards follow Sections 6.1-6.3.
3. Submit uses the existing registration API. If a token is returned, auth state is applied and the browser replaces to `/chat`. If no token is returned, the user remains unauthenticated and sees a localized confirmation panel with the server message/info and a Login link; the wizard cannot be re-entered from history.
4. Verification remains the existing banner/resend/check flow. Verified-only profile APIs stay authorized by the server and UI-gated.
5. On `/chat` with no rooms and no blocking load error, the non-blocking Getting started panel is shown with the exact contract below. No separate onboarding route, modal, mandatory step or persistence is introduced.
6. Browser Back/Forward and wizard Back follow Step 6.3. Reloading a later-step URL or direct-linking it without earlier valid in-memory state replaces to the earliest incomplete step (normally `/register`). State is intentionally not persisted because it contains a password.

#### Getting Started Contract (exact)

| Rule | Requirement |
|---|---|
| Mount point | New small component rendered inside the Chat empty-state branch in `ChatPage`, above `SuggestedUsers`; existing heading/description, suggested cards and mobile "Open conversations" action remain. It makes no API calls and does not block or replace any normal action. |
| Route condition | Render only on `/chat` with no `roomId` param. Never render on `/chat/:roomId`, including a missing/deleted room during recovery. |
| Room condition | Render only when the Chat empty state is actually visible: `!roomsLoading`, `!roomsError`, `rooms.length === 0`, and no matching `activeRoomData`. If loading with no cache: hidden. If initial load errors with no cache: hidden (existing error/Retry branch is the only state). If a room exists or becomes active: hidden. Cached empty rooms are already a loaded state; the panel may show while a silent background refresh is pending and unmounts if that refresh returns rooms. If that silent refresh fails, no new error state is invented; it stays aligned with the existing cached empty screen. |
| Completion / disappearance | "Complete" means at least one room exists in provider state. There are no individual checkmarks or progress count. The entire panel disappears as soon as a room is created/joined or the room list reloads non-empty; it returns only if the canonical empty state is later reached again with zero rooms. There is no dismissal state and no storage write. |
| Universal actions | (1) Discover people -> `/discover`; (2) Explore groups -> `/discover/groups`. Both are real links, visible for verified and unverified users. They never depend on `SuggestedUsers` succeeding. |
| Optional profile action | Show a third, visibly optional "Add a status" action -> `/profile/edit#status` only when the authenticated user is verified (`user.verified === true`) and `user.status` is absent/blank after trim. Hide it when status is non-empty. If the auth user is unavailable, omit this optional item; never crash or guess. |
| Unverified users | Show the two universal actions only. Do not show a disabled profile shortcut, a disabled editor link, a profile-completeness percentage, or a duplicate "verify email" action; the existing `VerificationBanner` provides verification controls. |
| Fields deliberately not scored | Avatar, bio, interests, city/country, gender, birthdate and languages are not used to decide completeness or to pressure editing. Registration already collects required fields and the others are optional. There is no "profile complete" calculation or server field. |
| Progress / counts | The panel is guidance, not a metrics checklist: no "1 of 3" count, no checkmark implying required completion, and no re-showing after dismissal. The optional action is labelled optional in localized copy. |
| Visual and accessibility | Compact section with one labelled heading and a short description ("Start with a person or a group. This disappears once you have a conversation."), then link rows with 44 px minimum targets. Use a landmark section labelled by its heading; keep heading level below the existing empty-state heading. Links use focus-visible styling; no icon/color-only meaning. |

### B. Discover a person and start a conversation

1. Primary nav Discover -> `/discover` (People). Filters/search update URL query with replace (existing behavior), so Back does not step through keystrokes.
2. The Groups tab links to `/discover/groups`; tabs are real links. Each page has a distinct heading and title (People vs Groups), not the shared generic title.
3. People cards keep the whole-card profile link but make **Message** the single dominant action (existing primary recipe). Friendship state/action is secondary/outline. Remove the non-interactive faux "View profile" span from the footer; the card link already gives keyboard/touch access to the profile, with an accessible name that identifies the person and "View profile".
4. Message creates/reuses the direct room and pushes `/chat/:roomId`; Back returns to Discover with filters/search intact. Errors keep the existing inline/retry behavior (no new endpoint).
5. Empty states: with filters -> single Clear filters action. Zero results without filters -> one secondary path to Explore groups (not Clear filters). Error/load-more error state keeps Retry as its primary recovery action.

### C. Find, join or create a group

1. Discover > Groups -> `/discover/groups`, filters in URL, distinct "Discover groups" heading/title.
2. Existing preview/join flows remain. Joining awaits `loadRooms()` and pushes `/chat/:roomId`, as today.
3. Empty results with filters: Clear filters only.
4. Empty results without filters: primary **Create group** opens the existing `CreateGroupDialog`; secondary link goes to Discover people. Clear filters is not shown when no filters exist.
5. In `DiscoverGroupsPage`, hold dialog open state and a trigger ref. Cancel/close returns to the trigger (or the dialog's existing focus restoration if it already does this; do not double-focus). On success, the dialog's `onCreated(roomId)` handler awaits `loadRooms()` and then pushes `/chat/roomId` so Back returns to Discover > Groups. If room refresh fails after creation, still navigate to `/chat/roomId`; Chat's existing room-recovery logic remains the recovery path, and no false "created" rollback is attempted. Keep Sidebar/Chat's existing replace-navigation callback behavior unchanged.
6. Do not add group management features or a persistent create button outside the existing Sidebar dialog and this empty-state CTA. No new endpoints.

### D. Manage friends and requests

1. Friends primary nav -> `/friends` (accepted friends default). Tabs are real links: Friends -> `/friends`, Incoming -> `/friends?tab=incoming`, Outgoing -> `/friends?tab=outgoing`. The active tab uses `aria-current="page"` and visible primary state; counts are supplementary visible text, not the label alone.
2. Query parsing validates only those tabs; missing or `tab=friends` renders accepted friends, with explicit `tab=friends` and invalid values canonicalized to `/friends` via replace. Browser Back/Forward moves through tab history. Tab switches use the same mounted Friends page and must not reset/fetch data unnecessarily; existing `useFriends`/request hooks and version refresh behavior stay.
3. Single **Find people** link remains in the header -> `/discover`. Empty states (no friends, no incoming, no outgoing) contain explanatory copy and the existing retry/error controls, but no second Find people CTA. Error with empty data keeps Retry.
4. Accept/reject/cancel/remove and Message keep existing behavior/permissions. Message pushes `/chat/:roomId`, so Back returns to the Friends tab URL. Do not auto-switch tabs when a request is accepted/removed, even if the current list becomes empty. Search state remains local to the mounted page and is not added to the URL in this phase.

### E. Edit own profile and share it

1. Canonical self `/profile` becomes read-only for all viewers. Its only primary action is **Edit profile** -> `/profile/edit` (push), shown only on that canonical self route for the signed-in user. `/profile/:userId` is always read-only, including when `:userId` is the signed-in user. Existing Share/Copy ID/Message/more/gallery/publications actions remain.
2. Remove inline edit buttons/file upload from the view (avatar, status, bio, interests, details, languages). The verified-only secondary status shortcut in Section 5.4 is the only exception and navigates to `/profile/edit#status`.
3. `/profile/edit` is the single full public-profile editor. It groups existing edit functionality into Photo, Status (`id="profile-edit-status"`), About (bio), Interests, Details (gender, birthdate, country, city) and Languages. It reuses existing section editors and `useProfileSectionEditor`; it does not add a unified multi-endpoint save. Sections display current values and open one editor at a time (existing interaction pattern) to avoid unsaved-draft loss and partial multi-section saves. Photo has existing upload/remove controls. Opening Edit on another section is blocked while a section/photo request is pending; Cancel closes/resets that section. Save stays on `/profile/edit`, updates the profile data used by the next section, gives localized success feedback and returns focus to that section's Edit control; failure preserves the draft and announces inline.
4. If `user.verified` is false, all editing controls (including file input/remove and Edit triggers) are disabled or absent with a localized explanation and the existing verification path (banner). The edit page remains accessible and explains the gate; no verified-only API is called. Direct `/profile/edit#status` scrolls to the status section/notice and does not focus a disabled field. The same applies to avatar upload as today.
5. Name and sign-in email are not edited here. Show a link to `/settings/account` and keep current-password confirmation, pending-email verification and unverified-name lock unchanged. Account includes a reciprocal link to `/profile/edit` (link only) that leads unverified users to the editor's gated explanation.
6. A verified direct `/profile/edit#status` (or click from the status shortcut) activates the Status editor, scrolls it into view and moves focus to its status field once after loading. After saving, the editor closes to the updated section and does not refocus repeatedly. Section switching itself does not add hash/history entries. Use `scrollIntoView`/focus with reduced-motion-safe behavior; existing `ScrollToTop` skips hash scroll, so this explicit handling is required.
7. Header/up link "Back to profile" replaces with `/profile`; browser Back still returns to the true source (e.g. Chat after a checklist shortcut). Save does not navigate. Unauthenticated direct access goes through `PrivateRoute` to localized login with replace. Account identity edit remains in Settings Account.

### F. Settings, theme and missing pages

1. Settings entry (rail gear or self Profile Settings link below `lg`) -> `/settings` overview. Choosing a section pushes `/settings/<section>`; reload/direct load renders that section. Section sidebar links push; section header back replaces to `/settings`; overview header back replaces to `/profile`. Invalid `/settings/<bad>` stays on the URL and renders localized in-app not-found content with Chat/Discover actions and the not-found title; it is not blank and does not highlight a section.
2. Appearance offers native radio options **System, Light, Dark** (single fieldset/legend, vertical stack), with checked state reflecting preference and visible textual effective-theme description. Selection applies immediately and persists `"system"|"light"|"dark"` to `convo-talk-theme`; `data-theme`/`color-scheme` always receive only resolved `"light"` or `"dark"`. Missing/invalid/blocked storage reads resolve to System (dark fallback if OS preference is unavailable). Explicit legacy Light/Dark values remain explicit choices.
3. With System selected, OS `prefers-color-scheme` changes update the resolved theme live without reload and without changing stored `"system"`. The media listener is attached only for System and is removed on preference change/unmount. Missing or throwing `matchMedia` resolves System to dark and still allows explicit Light/Dark. Storage write failure keeps the selected preference active for the session, shows a localized non-blocking persistence warning in Appearance, and does not crash; a later successful write clears it.
4. Theme initialization runs synchronously in the module entry before `createRoot`, reading storage once and applying attributes before React render; it never writes storage or animates. Initialization removes the previous mount-time storage write so System is not frozen into a resolved value. No inline script/CSP change is introduced.
5. All pages, including auth, public and 404, use semantic tokens and remain readable in both resolved themes. Theme choice adds no history entry.
6. Unknown path -> localized top-level 404 using SEO title, `noindex`, no canonical/hreflang: logged out -> localized Home + Sign in; logged in -> Chat + Discover. Unknown `/settings/<bad>` -> localized in-app 404 inside AppLayout using `usePageTitle` only, same actions/title. All title authorities follow WS7; titles are correct on direct load, navigation and locale change.

---

## 8. Workstreams, Ownership and Execution

**Complexity scale:** S = small, M = medium, L = large. **Owner/default** means the workstream listed is the only one editing that file in its turn; shared-file rules are in Section 9.

**Sequential/parallel plan:**

1. **WS1** Navigation shell (starts; no dependency).
2. **WS2** Settings routing (after WS1; first `App.tsx` route edit).
3. **WS6** Theme preference and initialization (after WS2; owns theme files and shared theme selectors).
4. **WS5** Profile consolidation (after WS6; second large `App.tsx` edit and Profile/Settings account edits).
5. **WS3** Registration and Getting started (after WS5 so `/profile/edit#status` exists; third `App.tsx` edit; starts in parallel with WS4).
6. **WS4** Discover/Groups/Friends (can run in parallel with WS5 and WS3 after WS2 is merged; does not edit `App.tsx`, Settings, profile or theme files). To keep shared test/spec files conflict-free, WS4 starts after WS1/WS2 selector updates and before WS7.
7. **WS7** 404/title/i18n/hosting/final accessibility pass (after all above).

WS3 and WS4 may run in parallel; WS4 may also overlap WS5 if it avoids Shared E2E files changed by WS5 (new spec files are fine). No two workstreams edit the same shared file concurrently. If staffing requires a different order, serialize at minimum: all `App.tsx` edits; all `settings.json` edits; all `common.json` edits; shared E2E spec edits; and hosting config.

### WS1 - App Shell Navigation and Settings Entry

**Objective:** Deliver the approved five-destination primary navigation, the exact mobile bottom-bar usability contract, and Settings utility entry without changing Settings page behavior.

**Complexity:** M

**Existing code to read/reuse:** `Navigation/navigation.ts` (`NAV_ITEMS`, `SETTINGS_ITEM`, `MOBILE_NAV_ITEMS`, `isNavItemActive`), `AppBottomNav.tsx`, `AppRail.tsx`, `AppLayout.tsx` bottom-nav height/hidden state, `ProfileSidebar.tsx` self action area, `ProfilePage.tsx` self flags, `BottomNavProvider`, `useRooms`, existing `focusRingClasses`, `touch-targets.spec.ts`, `navigation.test.ts`.

**Existing vs proposed:** Existing five `NAV_ITEMS` and rail layout stay. Proposed: remove Settings from mobile rendering, expose a primary-only mobile list, add optional localized short labels, add the below-`lg` Settings Profile row, and rebuild the bottom-bar layout and tests. No new API or route is created here; `/settings` already exists.

**Scope:**

- `navigation.ts`: five primary items; Settings remains a separate utility item; add a localized Feed short-label key used by mobile and rail; document active matching for `/chat/*`, `/discover/groups`, `/friends`, `/profile/*` and no Settings primary matching.
- `AppBottomNav.tsx`: exact 5-column grid/row/label/badge/safe-area contract from Section 5.2. Keep hidden/`inert` behavior, z-index, border/background recipes and `--app-bottom-nav-h` compatibility. Do not put Settings in this bar.
- `AppRail.tsx`: five primary links plus Settings utility and Logout; Settings `aria-current` on Settings routes; same short label for Feed; >=44 px targets preserved.
- Self Profile Settings utility row: only on canonical own `/profile`, only below `lg`, fully keyboard/touch accessible, gear + visible localized label; no verification gate. If implementation needs to wait for WS5's read-only profile rewrite, WS1 may add it to the current self action area and WS5 must preserve exactly one row; it may not ship without this entry on mobile/tablet.
- Tests/spec updates: navigation tests and mobile/touch checks; update selectors rather than weakening coverage.

**Out of scope:** Settings content/routing (WS2), Profile read-only/edit move (WS5), theme (WS6), auth (WS3), broad visual restyle, rail redesign, new global headers, hiding labels or adding a "More" menu.

**Route/API/data dependencies:** `/settings` existing route (becomes overview in WS2); `useRooms().totalUnread` existing; `useLocation`; no API. Settings link action is ordinary navigation.

**Required behavior:** Sections 5.1, 5.2, 5.4 (entry only) and 6.1 active rules. At 390 and 768 the bar has five equal cells and no Settings; at 1024+ bottom bar is hidden and rail has five primary + Settings utility. No hidden labels, shrunk targets, wrapping, ellipsis or horizontal scrolling. Unread badge counts/suffix follow Section 5.2. A Settings route on mobile has no primary item active; Profile stays active on `/profile/edit` and `/profile/:userId`.

**Accessibility/localization:** 44 px+ cells, 64 px row, focus-visible ring not clipped, `aria-current`, decorative icon `aria-hidden`, localized nav landmark label, visually hidden plural unread suffix, no color-only active cue, safe-area padding. Labels for all four locales are the table in Section 5.2; add short keys for all locales even when values equal, and keep full-label keys where titles/descriptions use them. No hard-coded visible labels in components beyond icon paths. RTL is out of scope.

**Unit/component tests:** Exactly five mobile items, no Settings item; item order; active/inactive cases including `/settings`, `/profile/edit`, `/discover/groups`, `/profilex` negative; badge 0/1/99/100 visible text and accessible suffix; label short-key selection; Settings row rendered only for canonical own profile below lg (render/media test if existing pattern; otherwise class assertion plus E2E); Settings row hidden for other profile and `/profile/:myId`; rail includes Settings + Logout and primary active exclusion. Update `navigation.test.ts` and any component tests; no test may only assert Tailwind class strings as the sole coverage for behavior.

**E2E:** At 390/768, assert exactly five bottom links in order, no Settings link in the nav, all visible labels non-wrapping/non-clipped inside cell bounds, no document horizontal overflow, each cell width/height >=44, active indicator/`aria-current`, Settings accessible via self Profile -> Settings; at 768 same bottom bar; at 1440 rail has five primary + Settings utility and Settings active on Settings routes. Run label matrix across the four locales (language switch or seeded preference) at 390 and 768. Check unread badge fixture if available; otherwise component-level plus an E2E badge injection fixture if existing. Keep/update `touch-targets.spec.ts` and any contrast/nav selectors. Verify `env(safe-area-inset-bottom)` computed padding/height via CSS assertion or documented manual device check; cannot be fully simulated in desktop Chromium, so do not claim a notch test passed without actual emulation.

**Acceptance criteria:**

- Mobile/tablet primary nav has exactly five destinations and no Settings item; desktop primary set is unchanged with Settings utility.
- At 390 and 768 with each locale, all five labels are visible in one line, fit their cells and no horizontal scroll exists; targets are at least 44 x 44 px; bar height preserves content and safe area.
- Settings is reachable: desktop rail one action; mobile/tablet self Profile row one extra action, for verified and unverified users.
- Active, unread and focus behavior matches Sections 5.1-5.2; no hidden/shortened beyond documented localized labels.
- Existing skip link, drawer toggle, hidden-bottom-nav behavior and rail logout continue to work.

**Risks and mitigations:**

- Label expansion (French Feed; future translations) -> use localized short keys, no ellipsis; E2E measures real rendered boxes in all locales at 390.
- Selector changes break contrast/touch tests -> update selectors in the same change using role/name/URL, never drop a check.
- Settings row duplicated by WS5 -> single owner at a time; WS5 must preserve, tests assert count one; hide at `lg` to avoid duplicate rail entry.
- Safe-area CSS can look fine in desktop emulation while failing on iOS -> CSS must use env fallback and `--app-bottom-nav-h`; note real-device check where possible.

**Completion conditions:** Code, tests and locale parity pass; `navigation.test.ts` and affected E2E updated; real browser checks at 390/768/1440 in all four locales show no overflow; Settings entry behavior is covered; no files outside WS1 ownership changed; no Settings/Profile/theme logic implemented in this workstream.

**Investigation requirements (close during implementation, not plan blockers):** Measure rendered widths with the project's actual fonts in Playwright at 390 to confirm the label table and short keys; inspect the current `ProfileSidebar` insertion point so the WS5 rewrite can preserve one Settings row; confirm Playwright can emulate a safe-area inset or mark that check as a manual/device verification item.

---

### WS2 - Routable Settings and Deterministic Up Navigation

**Objective:** Turn Settings into a URL-addressable overview plus eight section routes with stable headings/titles, desktop sidebar and mobile drill-down, without changing section APIs or form semantics.

**Complexity:** L

**Existing code to read/reuse:** `pages/SettingsPage.tsx` (tab state, category config, header, section component switch, `usePageTitle("Settings")`), existing `ProfileForm`, `PasswordForm`, `SessionManager`, `ThemeToggle` (until WS6 replaces it), `LanguageSettings`, `NotificationSettings`, `BlockedUsers`, `DeleteAccountModal`, `SettingsSkeleton`, locale `settings.json`, `common.json` navigation/action keys, `NotFoundPage` copy to extract, route tests/E2E.

**Existing vs proposed:** Existing section components and their API/validation behavior are retained. Proposed: route config for eight slugs, a Settings layout (sidebar on `md+`, overview list below `md`), overview page/section page renderers, shared `NotFoundContent` (minimal first version for invalid slug), ParentBack links, settings-specific headings/titles, and tests. No backend work.

**Scope:**

- `App.tsx`: add `/settings` index overview and `/settings/:section` routes inside the existing `PrivateRoute`/`AppLayout`; keep lazy loading/skeleton behavior; use config-driven section resolution.
- New Settings feature/layout files under `client/src/features/settings/` (or equivalent existing structure) plus `SettingsPage.tsx` split into layout/overview/section renderer; no giant tab component.
- Fixed config mapping slug -> existing section component, category ID, title key, description key. Unknown slug renders in-shell not-found rather than selecting a default.
- Sidebar on `md+` with grouped links, overview all widths, mobile list/drill-down; back/up links with replace as Section 5.3/6.3. Header no longer hard-codes `/chat`; overview does not choose a random section.
- Headings/titles: overview and section ownership; no nested duplicate h1; document title set at layout/section boundary using localized section title composition. Account does not gain the edit-profile link here (WS5 owns it). Appearance continues rendering existing `ThemeToggle` until WS6; WS6 updates the control without changing route logic.
- Minimal localized not-found content for invalid settings slugs; WS7 finalizes and reuses it for top-level 404.
- Tests: route/component tests and updates to existing settings/theme-selector specs that assume buttons/tabs or `/settings$` only. Form components remain mounted only for the selected route, not all eight simultaneously.

**Out of scope:** Changing any settings form's API, validation, password/email/session/notification logic; adding new settings sections; changing account identity flows; theme three-way redesign (WS6); profile editor (WS5); top-level 404 final polish (WS7); new icons/design system.

**Route/API/data dependencies:** Paths `/settings` and `/settings/:section`; existing eight section components call their existing APIs; config and translations only. No new fetch. Invalid slug must not call a section API. Layout reads location only.

**Required behavior:** Sections 5.3, 6.1-6.3 and Journey F1. `/settings` shows the grouped overview; each section URL loads direct/reload with the correct heading, section content, selected sidebar/overview link state and document title. All eight valid slugs are reachable on mobile via overview and on `md+` via sidebar. `md+` sidebar and content fit 768 with bottom bar; below md no sidebar list; overview links have 44 px targets. Section header up link replaces to `/settings`; overview header up link replaces to `/profile`. Clicking sidebar links pushes history; browser Back moves through visited sections/overview. Unknown slug shows in-shell not-found content (Chat/Discover for an authenticated user), no section highlighted, and title "Page not found" via in-app title authority. No `role="tab"`/`aria-selected` for these URLs. Existing forms keep their labels/validation and are not unmounted/reset by parent title changes beyond normal route navigation.

**Accessibility/localization:** One h1 per page; landmarks for main/nav; sidebar nav labelled and `aria-current`; links vs buttons semantics; focus-visible; 44 px targets; 390 mobile drill-down remains keyboard-accessible; error/empty states from existing components remain intact. New keys in `settings.json`/`common.json` exist in all four locales with native translations; section title composition key interpolates the already-translated section label, e.g. `{{section}} · Settings`, and `usePageTitle` adds the app suffix. Not-found title/copy uses common keys. No raw English fallback copy.

**Unit/component tests (MemoryRouter):** overview renders grouped links and one h1; every valid slug renders the expected existing section component and heading; links have correct hrefs; invalid slug renders not-found content with Chat/Discover and no section; unknown nested path falls to outer 404; direct initial entry at each section works; title per section/overview/invalid (mock/inspect `document.title`); `aria-current` active on correct link; no `role=tab`; parent links have replace semantics (history length/back target test); existing form components still submit/cancel as before (rerun existing suites); config uniqueness/completeness; no API called for invalid slug.

**E2E:** Direct load/reload each section URL; browser Back/Forward across overview -> section A -> section B; section header Back replaces to overview and Back then leaves to prior source rather than bouncing to the section; overview header Back to Profile; 390 overview list drill-down and link target sizes; 768/1440 sidebar; no horizontal overflow at 768 with persistent bottom bar; form smoke for Account/Security/Sessions/Appearance/Language/Notifications/Blocked/Danger; invalid slug shows in-shell not-found; titles via `toHaveTitle`; update old Settings tests from tab buttons/`/settings$` assumptions to links/URLs while preserving coverage. Theme radio-specific selectors are deferred to WS6.

**Acceptance criteria:** Every Settings section has a stable URL and survives reload; `/settings` is overview; mobile drill-down and `md+` sidebar work; parent links and browser history match Section 6.3; no settings form behavior regressed; invalid slug renders accessible localized in-app not-found content with correct title; all tests/locale parity pass; no CSS horizontal overflow at 390/768/1440.

**Risks and mitigations:**

- Existing form components may depend on mount context/props from the old switch -> render each in a route-level test with mocked APIs before relying on visual smoke; preserve error/validation tests.
- At 768 the sidebar + form + bottom bar can overflow -> use one-column main area, 200-224 px sidebar, wrapping inputs/actions, test actual scrollWidth; no forced horizontal scroll.
- Parent-link semantics confusing vs `navigate(-1)` -> tests assert replace destinations and browser Back separately.
- Title duplicated by old `SettingsPage` plus section wrappers -> only route/layout authority sets page title; sections set headings only.
- Invalid slug accidentally renders Account by default -> explicit config lookup; no fallback section; unit/E2E coverage.
- Workspace sharing with WS5/WS6 -> WS2 completes before those edit Settings/Theme; WS5 owns Account link, WS6 owns Appearance control.

**Completion conditions:** All eight routes/overview/invalid path implemented and tested; existing Settings tests migrated without loss; titles/headings/link semantics match; no form API/behavior change; locale parity passes; no files owned by WS5/WS6 modified except shared layout scaffolding needed for mounting untouched existing children.

**Investigation requirements:** Inspect each existing section component for dependency on tab-panel mount behavior or local props; verify `SettingsSkeleton`/lazy route fallback does not create a second title writer and does not flash a wrong h1; empirically test 768 layout overflow with German-length-like longest existing translations in es/pt-BR/fr; check existing E2E settings helpers/selectors before editing.

---
### WS3 - Canonical Registration and Getting Started Guidance

**Objective:** Give registration a canonical localized `/register` URL with reliable wizard history/guards, migrate internal signup links, preserve verification outcomes, and add the non-blocking empty-Chat Getting started panel.

**Complexity:** M

**Existing code to read/reuse:** `pages/LoginPage.tsx` (auth screen shell, SEO, AuthTabs + LoginForm/RegisterForm switch), `components/Auth/AuthTabs.tsx`, `RegisterForm.tsx` (four steps, validators, `register` auth call, success info vs token), `LoginForm.tsx`, `AuthLayout`, `authStyles`, `VerificationBanner`, `App.tsx` PublicRoute/PrivateRoute and existing public routes, `i18n/routing.ts` `PUBLIC_PATHS`, `scripts/prerender.mjs`, `scripts/verify-seo.mjs`, marketing signup links, `ChatPage.tsx` empty state, `SuggestedUsers.tsx`, `RoomsProvider`, `useAuth`, `useRooms`, existing auth/chat locale files and tests.

**Existing vs proposed:** Existing registration API, validators, auth context, verification flow and Chat suggestions stay. Proposed: extract the existing login screen's outer presentation into a shared auth-screen component if needed; new `RegisterPage`; Login only renders LoginForm; AuthTabs becomes navigation links; RegisterForm derives visible step from search params and guards; success state makes registration terminal; canonical marketing links; new GettingStarted component in Chat; routes/scripts/SEO entries; locale additions.

**Scope:**

- **Routes/auth workspace:** add `/register` (default and `:locale` trees) under `PublicRoute`; add `/register` to `PUBLIC_PATHS`, prerender and SEO verification page lists. `/en/register` follows the existing unprefixed redirect. Canonical step URLs and guards in 6.1/6.3.
- **LoginPage/AuthTabs:** `/login` always renders LoginForm; remove register-mode local state. AuthTabs renders replace links for the current locale and uses `aria-current="page"` for the active auth page instead of a tablist/arrow-key widget. Preserve the visual tab styling. Old `/login?mode=register` uses a replace redirect to localized `/register`; authenticated users still land on `/chat` via PublicRoute first.
- **RegisterPage/RegisterForm:** new page uses the shared auth screen shell and registration SEO title/description from `auth.json`; register headings/title/description stay. Form inputs remain local and unpersisted. Visible step comes from the step query URL; validation uses existing validators; Next pushes the next canonical step; Back uses history for later steps; direct/reload guard replaces to earliest incomplete step; submit on the final step validates all. Errors use existing localized messages and `role="alert"`; success token/no-token behavior is terminal as in Sections 6.3 and 7A.
- **Signup links:** replace all internal `to="/login?mode=register"` CTAs with localized `/register` links using the existing localized-link mechanism, without rewriting surrounding marketing/legal copy. Known current call sites: `SiteNavbar.tsx`, `LegalLayout.tsx`, `HomePage.tsx`, `FeaturesPage.tsx`, `HowItWorksPage.tsx`, `ArchitecturePage.tsx`, `SecurityPage.tsx`; re-run `rg "login\\?mode=register" client/src` during implementation so none remain except redirect/test/compatibility references.
- **Getting started:** new `features/onboarding/components/GettingStarted.tsx` (name/path illustrative; follow existing feature organization) rendered in the Chat empty state under the exact rules in Section 7A. It accepts rooms/loading/error/user state via existing hooks or focused props and has no fetch/storage. Optional status link is enabled only after WS5 exists (execution order guarantees `/profile/edit#status`). Keep `SuggestedUsers` independent and unchanged; do not hide error/retry or mobile open-conversations controls.
- **Auth guard replace semantics:** update `PrivateRoute`/`PublicRoute` `<Navigate>` calls and successful auth navigation as required by Section 6.3 so Back does not bounce between login and app. Do not add a routing library.

**Out of scope:** New registration fields or validation rules; changing the registration API or auth token logic; storing drafts or onboarding state; forced onboarding; verification-email changes; analytics events; redesign of auth/hero visuals; new profile-completion scoring; marketing copy rewrite beyond signup link targets; changing `SuggestedUsers` behavior.

**Route/API/data dependencies:** `/register` localized public route and SEO/prerender/sitemap entries; `/login` redirect compatibility; existing register API/auth context; existing `/users/suggestions` remains owned by `SuggestedUsers`; `useAuth().user` (verified/status) and `useRooms()` for checklist state. `/profile/edit#status` is supplied by WS5 in this sequence; WS3 starts after WS5. No backend change.

**Required behavior:** Sections 6.1-6.3 and 7A including the full Getting Started Contract table. Reload loses wizard data by design and returns to Account. No query/state allows re-editing a successful registration. Direct `/register` shows Account; `/register?step=account` canonicalizes; unknown step canonicalizes to earliest incomplete; next/back browser history matches. Token success replaces to `/chat`; no-token success shows localized confirmation with Login link and removes editable form. Checklist visibility/condition rules are exact and it makes no requests or storage writes. Checklist does not block navigating away, using sidebar/search/create group, or opening conversations.

**Accessibility/localization:** Existing step heading focus retained; on URL-driven step change focus the step heading once (not on initial load); errors are announced and step progress has accessible text; 44 px links/buttons; AuthTabs is a labelled navigation with clear current state; checklist section labelled by its heading, links not buttons, optional label visible, no color-only cues. New auth SEO keys (`register.seoTitle`, `register.seoDescription`), canonicalization/error copy if needed, checklist copy, optional/status wording go in all four locale catalogs with native copy. Auth tabs and links use localized URLs and language-aware navigation. Suggested-user/retry copy already localized remains. No hard-coded English in new UI.

**Unit/component tests:** `PUBLIC_PATHS` includes `/register` and locale paths; LoginPage no longer renders RegisterForm; AuthTabs renders real links with active current and replace behavior; Login old mode redirect target with locale; RegisterPage SEO title/canonical and h1/heading; RegisterForm step parsing/canonicalization/guard with validators; Next push, Back history, invalidated earlier data replaces; browser-history-style navigation in MemoryRouter; unknown step; token success replace/terminal; no-token success terminal/canonical and no resubmit form; validation coverage preserved by adapting `RegisterForm.test.tsx` harness (wrap router/harness; do not delete assertions); checklist matrix for all visible/hidden cases and optional profile conditions, optional link href with hash, no fetch/storage calls, user null/verified/status blank/filled, unverified; route guard replace tests. Locale parity tests cover every new key/interpolation.

**E2E:** Old `/login?mode=register` redirects to localized `/register` with replace (including one non-English locale); login/register tab links and Back leaves auth flow; step forward/back/refresh guards/validation; final submit token vs no-token fixtures (use existing test API/user setup; no production test-only endpoint); success panel login path; post-token `/chat` empty state checklist visible; create/send first room and verify checklist disappears; return to `/chat` with no rooms rechecks guidance; unverified user has no optional status item; verified blank-status user sees optional action and realistic status save updates user (with WS5 screen) and hides item; checklist visible with suggestion endpoint error/loading (mock request delay/failure) and does not block open conversations; `/es/register` direct load, title/canonical/hreflang, no redirect loop; keyboard/focus checks. Update existing registration E2E/specs if they visit `/login?mode=register`; keep old-URL redirect coverage.

**Acceptance criteria:** `/register` works under all four locales as a canonical prerendered/indexable page with correct title/description/hreflang; old links redirect with replace; registration wizard cannot be reached in a later valid step after direct reload and cannot return to an editable form after success; Back does not bounce between app/login; internal signup CTAs target `/register`; checklist follows exact visibility/action/completion rules, with no mandatory gate, no profile scoring and no persistence; existing auth verification/registration behavior remains.

**Risks and mitigations:**

- Password/registration draft persistence accidentally added -> explicitly forbid storage/sessionStorage; guard handles loss safely; tests assert no storage keys.
- History loops from Next/Back/guards -> use push only for validated Next, replace for guards/canonicalization/success; test Back/Forward/direct load.
- Marketing page scope creep -> only signup link targets/imports change; re-run grep; do not rewrite copy.
- Checklist flickers on cache/invalid room -> canonical `/chat`, exact provider conditions, no checklist on `/chat/:id`; cached silent-refresh behavior documented; tests cover cache states.
- Checklist pressures profile completion -> optional status only and only when verified/blank; never other fields; no progress count; hide entirely once a room exists.
- Auth screen copy extraction changes login design/SEO -> shared shell preserves DOM/styles; separate SEO/title checks for login/register; do not let Helmet output two titles/canonical sets.
- Prerender/SEO omission -> add both scripts and `PUBLIC_PATHS`, run `verify:seo` on built output; update tests that assert route lists.
- Title ownership confusion -> Register/Login use SEO only; app Chat/checklist remain on existing `usePageTitle`.

**Completion conditions:** Routes, UI, guards, redirection, links, SEO/prerender and checklist are implemented; all new tests and adapted existing auth/chat tests pass; locale parity passes; built output exposes localized `/register` and old-link redirect behavior; no storage/API additions; no unrelated marketing/routing changes.

**Investigation requirements:** Confirm with existing `AuthProvider`/`register` implementation whether a token applies auth synchronously and which navigation mechanism triggers the guard; use that single path and test it rather than inventing a second auth update. Confirm the prerender script can render RegisterPage without browser-only APIs at module scope (SSR-safe exports; theme bootstrap is client-only). Inspect current marketing link wrappers to choose localized-link usage correctly. Verify Playwright fixtures for unverified account, suggestion failure and successful registration; if not already available, create test setup through existing public APIs, not server changes.

---
### WS4 - Discover, Groups and Friends Core Flows

**Objective:** Make action hierarchy, page identity, empty states and tab URLs deterministic in Discover People/Groups and Friends while preserving existing search, filters, join, friend and messaging behavior.

**Complexity:** M

**Existing code to read/reuse:** `DiscoverPage.tsx`, `DiscoverGroupsPage.tsx`, `FriendsPage.tsx`, `DiscoverTabs.tsx`, `DiscoverUserCard.tsx`, `DiscoverResults.tsx`, Discover filter components, `useDiscover`, `useDiscoverParams`; `PublicGroupResults.tsx`, `PublicGroupCard.tsx`, `CreateGroupDialog.tsx` (existing `onCreated`, `onClose`, create/upload API), `Sidebar.tsx` usage, `usePublicGroups`, `useGroupParams`, `joinPublicGroup`; `useFriends`, `useFriendRequests`, `useFriendActions`, `useFriendsContext`, `FriendCard`, `FriendRequestCard`; `usePageTitle`, `useRooms`, `useToast`, `EmptyState`/`ErrorState`/`Button`, discover/friends locales and tests/E2E.

**Existing vs proposed:** Existing data fetching, API calls, filters, join/preview and friend actions stay. Proposed: distinct titles/headings per Discover tab; People card action hierarchy cleanup; new empty-state props/actions in `PublicGroupResults`/`DiscoverResults`; local create-dialog mounting in `DiscoverGroupsPage` with refresh/navigation handler; Friends tab query-driven links/canonicalization; tests. No new endpoints or group features.

**Scope:**

- **Discover People:** page title/heading "Discover people"; empty/error actions as 7B; `DiscoverUserCard` keeps profile link but removes the non-interactive "View profile" span; Message is the one dominant primary action; friendship action is secondary/outline; preserve profile navigation from card (careful overlay/z-index/focus order); loading/error/retry/load-more states preserved.
- **Discover Groups:** page title/heading "Discover groups"; `DiscoverGroupsPage` mounts `CreateGroupDialog` on the unfiltered empty-state CTA; pass a handler that calls `loadRooms()` then pushes `/chat/:roomId`; `PublicGroupResults` adds needed callbacks/props (e.g. `onCreateGroup`, secondary people link) without changing loading/error/join/card behavior. Filtered empty shows Clear filters only; unfiltered empty shows one primary Create group + secondary Discover people; do not show Clear filters with no filters. Keep existing Sidebar dialog/`onGroupCreated` behavior unchanged.
- **Friends:** replace local `tab` state with validated query state (canonical `/friends` or `?tab=incoming|outgoing`); tabs are links; active `aria-current`; preserve existing hooks mounted for all three datasets, search state and refresh behavior; single header Find people link; empty states have no duplicate CTA; existing accept/reject/cancel/remove/message and error/retry behavior unchanged.
- **Titles:** set distinct localized page titles/headings here so WS7 only audits them. No title writers inside child results/cards.
- **Tests/E2E:** update discover/group/friends unit/component tests and existing E2E assumptions; add empty-state, query/history and action hierarchy coverage.

**Out of scope:** Changing Discover ranking/search/filter sets, adding endpoints or group admin/management UI, merging Friends into Discover, redesigning cards/theme, adding persistent Create group buttons outside the existing Sidebar dialog and empty-state CTA, changing friend request semantics, adding friend search URL params, changing direct-room API, or changing `SuggestedUsers` in Chat. Do not modify `App.tsx`, Settings, Profile/Theme files or locale `chat.json`; use existing group-dialog copy in its current namespace.

**Route/API/data dependencies:** `/discover`, `/discover/groups`, `/friends` query; existing friends/request APIs, group explore/join APIs, `createDirectRoom`, `createGroup`/avatar upload via dialog, `useRooms().loadRooms`. No new server fields/query params beyond UI `tab`. `/profile/:userId` links remain. Pushing `/chat/:roomId` from WS4 pages relies on existing Chat routes/PrivateRoute.

**Required behavior:**

- **Titles/headings:** `/discover` has one distinct People heading/title; `/discover/groups` distinct Groups heading/title; `/friends` Friends. Tabs keep their short labels. Localized values must not both collapse to the same generic Discover title.
- **Discover card:** one Message action is visually primary; profile is accessed via the existing card link (accessible name identifies person and action); friendship action is secondary; no faux control span; buttons remain usable with keyboard and do not trigger the overlay profile link. Existing friend-state behavior preserved.
- **Discover empties:** loading with no data keeps existing loading state; error with no data keeps Retry (and load-more error keeps its existing retry); filtered zero results shows only Clear filters; unfiltered zero results shows a secondary Explore groups link/navigation, no Clear filters. Do not show actions while loading or error.
- **Groups empties:** filtered zero -> Clear filters only; unfiltered zero -> Create group (primary) + Discover people (secondary). While loading/error, no empty CTA. Clicking Create opens dialog; after cancel/close focus returns to trigger (or existing dialog focus restoration, once); after successful create, wait for `loadRooms()` to settle, then push `/chat/:newId`; do not call `replace` from Discover. If refresh fails, still navigate and let Chat recovery handle it; do not falsely report creation failure after the group was created. Dialog stays responsible for its existing inline create errors/loading and closes through `onClose` as designed; prevent duplicate callbacks.
- **Friends URLs:** parse `tab`; missing/`friends` => accepted list; `incoming`/`outgoing` valid; explicit `tab=friends` or invalid => replace to `/friends`; tab links use canonical hrefs and normal push. Query change does not reset mounted friend data/search except what existing hooks naturally do. Back/Forward selects the corresponding tab/list. Do not use ARIA tabs for URL navigation.
- **Friends CTA:** exactly one Find people link (header), pointing `/discover`, on all tab/empty states. Empty states are copy-only (plus error Retry on error), not new CTA buttons. Message pushes `/chat/:id`; actions retain current refresh/tabs; no auto-switch after mutations.
- **Preserve:** filter URL semantics (replace for typing/filter updates), Discover tabs real links, join flow awaiting rooms and pushing chat, preview dialog behavior, friend counts and busy/disabled states.

**Accessibility/localization:** Distinct page h1s; tab/link nav labelled with current state; no fake button/spans; overlay link delegation and z-index must preserve a logical tab order and visible focus rings; all buttons/links >=44 px in touched layouts; `aria-busy`/loading/status and error alerts preserved; dialog trigger focus return and accessible dialog remain. New empty-state/action/title/heading keys in owning namespace (`discover.json`, `friends.json`) exist in all four locales with native copy. Reuse existing common/discover keys where semantics already match. No hardcoded English; counts/localized plurals remain. Do not use icons/color alone for primary/secondary action distinctions; style plus semantics.

**Unit/component tests:** Distinct page/route titles and h1 keys for People/Groups/Friends; Discover card renders one primary Message, secondary friendship action, accessible profile link, no non-interactive View profile text/role and buttons don't nest in link; DiscoverResults empty variants (loading, error+retry, filtered clear only, unfiltered explore groups only) assert action count/callback; PublicGroupResults same filtered/unfiltered logic and no Clear filters when none; CreateGroup trigger opens dialog/onCreated ordering awaits `loadRooms()` then navigate (mock resolved order), refresh rejection still navigates, Sidebar existing callback untouched; DiscoverGroups page direct empty/unfiltered fixture; Friends query helper/component with `?tab=incoming|outgoing`, missing, `friends`, invalid, canonical replace, link hrefs, active current, Back/Forward in MemoryRouter, no unnecessary hook refetch on tab switch (spy), single Find people link across tabs/empty states, action/friend message behavior preserved; dialogs/focus return tests where jsdom supports. Adapt existing tests rather than dropping cases.

**E2E:** Verify touched screens in both resolved themes; at 390/768/1440 verify Discover People card focus/action hierarchy, Groups empty/unfiltered CTA and filtered Clear filters, and Friends query share/refresh/Back/Forward/active state. Use Playwright request interception or existing fixtures for an empty unfiltered group result and suggested/zero-result People; then exercise Create group dialog and successful creation against local stack or a documented existing seeded flow, assert navigation to Chat and that the room appears in Chat/Sidebar after refresh. Verify join/start chat and Back returns to the source and preserves filters/tab. Verify exactly one Find people CTA in Friends empty states, no duplicate buttons; 44 px targets; dialog cancel focus return; keyboard activation. If a true empty group list cannot be guaranteed by shared fixtures, isolate the empty state with request interception in the test and state that in the test setup; do not add backend test endpoints.

**Acceptance criteria:** People/Groups/Friends each have distinct meaningful titles/headings; Discover cards have one dominant Message action and no faux control; each empty state shows the exact allowed action(s) for its filter state, including unfiltered Groups Create group; group creation refreshes rooms then pushes Chat and appears in room list when refresh succeeds; Friends tabs are canonical shareable/reloadable URLs with working Back/Forward and one Find people CTA; existing filters/join/friend/message behavior remains; all touched flows are keyboard/touch accessible and localized.

**Risks and mitigations:**

- `CreateGroupDialog` onCreated doesn't await async refresh and closes immediately -> handler must own readiness; block duplicate creation via existing dialog state; tests assert load-before-navigate and failure fallback; do not make Sidebar create flow async-incompatible.
- Card overlay link blocks action buttons or invalid nested interactive HTML -> inspect DOM pattern; keep link overlay separate from buttons, style z-index for buttons and verify tab order in E2E; never wrap buttons inside an anchor.
- Query-state loops or remount resetting Friends data -> derive tab without effects that push on every render; canonicalize only from validated parsed value; test Back/Forward and spy refetches.
- E2E emptiness depends on live database -> use request interception or isolated fixtures; never add test-only backend controls.
- Localized titles collide ("Discover") -> dedicated keys asserted in tests; WS7 audits.
- Stale rooms after create or join -> await existing `loadRooms()`; fallback navigation on refresh failure with Chat recovery; assert room list in E2E where refresh succeeds.
- Action count duplication -> component tests assert exact counts/roles; header Find people remains the only CTA in Friends.
- Parallel file overlap -> WS4 avoids `App.tsx`, Settings/Profile/Theme/locale `settings.json`, `chat.json`; coordinate shared E2E helpers and do not edit files WS5/WS7 own concurrently.

**Completion conditions:** All scoped UI, URL-state, callbacks and copy keys implemented; component tests for every empty/tab/card condition pass; E2E updated/added for discover/group/friends flows; locale parity passes; build/lint/typecheck pass; no new backend or unrelated card redesign; no shared-file conflicts.

**Investigation requirements:** Inspect `useDiscover`/`usePublicGroups` response `mode` and whether a truly unfiltered empty list is distinguishable from suggested fallback so the CTA rule uses `hasFilters` only and never mislabels a zero-suggestion state. Confirm the existing card DOM/focus overlay pattern before removing the faux span. Confirm whether `CreateGroupDialog` already restores focus; avoid double restoration. Find existing Playwright helpers/fixtures for empty group/friend lists and decide bounded `page.route` interception if none exists.

---
### WS5 - Profile View and Edit Consolidation

**Objective:** Make profile viewing read-only, consolidate all public-profile editing into one verified-only `/profile/edit` page, and add only the approved lightweight status shortcut.

**Complexity:** L

**Existing code to read/reuse:** `pages/ProfilePage.tsx`, `profile` feature folder: `ProfileSidebar.tsx`, `ProfileStatusEditor.tsx`, `ProfileDetailsEditor.tsx`, `ProfileAboutTab.tsx`, `ProfileAboutCard.tsx`, `ProfileInterestsCard.tsx`, `ProfileLanguagesCard.tsx`, inline edit components/buttons, `useProfileSectionEditor.ts`, profile hooks/services (`getPublicProfile`, `updateAbout`, avatar API, posts/stats/share actions), `ProfileForm.tsx` in Settings, `useAuth().updateUser`, `VerificationBanner`, `usePageTitle`, profile Settings route and `App.tsx`, profile locale files/tests/E2E.

**Existing vs proposed:** Existing profile data fetching, section forms, APIs, verification rules and share/public actions remain. Proposed: new `ProfileEditPage` route component; read-only self/public Profile view; remove inline editing from the view; relocate/reuse section edit forms on the edit page; introduce read-only flag/props or presentation extraction as needed; add status shortcut; add Account reciprocal link; tests. `/profile/:userId` is always read-only by route, even when it is the signed-in user's ID.

**Scope:**

- **Self `/profile`:** read-only for all viewers. Single primary **Edit profile** link to `/profile/edit` only on canonical own `/profile` when signed in; preserve existing share, copy public ID, message/other-user, more actions, gallery/publications/tabs and stats. Remove inline avatar/edit triggers and inline status/bio/interests/details/languages editors. Preserve the WS1 Settings row below `lg` on canonical own view exactly once.
- **Status shortcut:** on canonical own view only and only when verified: secondary "Add a status" (blank) or "Edit status" (present) link -> `/profile/edit#status` per Sections 5.4 and 7E. No inline editor, modal or duplicate save. No shortcut on own-ID `/profile/:userId`, other users, or unverified own view.
- **Edit page:** new lazy route `/profile/edit` inside the existing `PrivateRoute`/`AppLayout`, declared before `/profile/:userId`. Reuse existing edit forms grouped into Photo, Status (`id="profile-edit-status"`), About (bio), Interests, Details (gender/birthdate/country/city), Languages. Display current values with per-section Edit controls (and photo upload/remove controls when permitted); only one text section editor is open at a time; disable other edit/photo triggers while a request is active. Save/cancel behavior as 7E; no unified multi-section save. The editor title/h1 is "Edit profile"; "Back to profile"/"View profile" is a replace link to `/profile`. Include name/sign-in email explanation plus link to `/settings/account`; do not include identity/email fields in this editor.
- **Account reciprocal:** add a link-only "Edit public profile" from Settings > Account (`ProfileForm` context) to `/profile/edit`; no move of name/email/password/pending-email logic. WS2 completed Settings routing first; WS5 owns this ProfileForm change. It is okay for unverified users to follow it and see the gate explanation.
- **Verification gate:** if `user.verified` is false, show localized explanation and existing verification controls via banner; no edit/upload/remove API call; disable/omit all editing controls including file input. Direct `/profile/edit` and `#status` still render the explanation/read-only sections, not blank or an unauthorized request. Server authorization remains unchanged.
- **Save/data consistency:** each successful section save must update the profile source used by subsequent `toAboutInput(profile, patch)` calls before another save is allowed, so saved fields are not overwritten with stale values. Reuse existing `updateAbout` response/refresh path, `updateUser` and toast/error behavior. Avatar update similarly updates displayed profile/user; do not touch unrelated fields. Save failure preserves drafts, shows inline error/alert and leaves read-only state unchanged. Save stays on `/profile/edit`; focus returns to the section Edit trigger after the editor closes. Avoid double submits and concurrent section/avatar writes. This page adds no permission bypass or endpoint.
- **Hash/focus:** after the self profile data loads, a `#status` hash on `/profile/edit` opens the Status editor once when verified, scrolls the status section into view and focuses its field; if unverified, it scrolls to the status section/verification notice and focuses a heading/notice, never a disabled control. In-page section switching adds no hash/history. Direct hash URLs work without relying on browser anchor timing/`ScrollToTop` (which skips hash scrolling).
- **Tests/spec updates:** adapt tests that expected inline editing; add route/editor/shortcut/hash/read-only/Account links and E2E coverage. WS1's Settings row must not be lost in the read-only refactor.


**Out of scope:** Changing profile schema/API/validators; adding profile fields or completeness scoring; moving name/sign-in email out of Settings Account; changing share/copy-ID/server permissions; adding image cropping/new upload pipeline; unified multi-endpoint save; adding another editor route/modal; redesigning public profile visuals/tokens; allowing edits on public profiles; unsaved-change prompts or draft persistence.

**Route/API/data dependencies:** `/profile` and `/profile/:userId` existing; new `/profile/edit` static route under `PrivateRoute`; `/settings/account` and `/settings` from WS2; status hash; APIs existing (`getPublicProfile`, `updateAbout`, avatar upload/delete, posts/stats) and auth user update. `useProfileSectionEditor` existing contract, extended only as needed for page reuse/focus/read-only; no new backend. Depends on WS1 Settings entry; WS2 route; WS6 order only because of shared settings locale file. No functional theme dependency.

**Required behavior:** Sections 5.4, 6.1-6.3 and 7E in full. `/profile` has no inline edit fields/file input; the only editing navigation is Edit profile and the conditional status shortcut. `/profile/:userId` never has editing controls even for self ID. `/profile/edit` shows all groups; Photo can upload/remove only when verified and no other request is active; text sections open one at a time, retain draft on failed save, reset on Cancel, save independently, and refresh profile state before the next operation. The next save uses the latest full profile plus only the active section patch (existing `AboutInput` pattern). Verification false blocks controls/API; verification becomes true after refresh and then controls become available. Status hash behavior is exact and non-repeating. Account link is a navigation link only; identity security behavior unchanged. Direct unauthenticated route goes through PrivateRoute to login.

**Accessibility/localization:** one page h1 per view, logical h2 section headings; shortcut links at least 44 px and accessible names ("Add a status"/"Edit status", not generic "Edit"); section Edit triggers are buttons with unique context (section name or `aria-describedby`); inline errors `role="alert"`, success feedback announced by existing toast; focus returns to the triggering button after save/cancel and moves to field on explicit `#status`; disabled explanation is visible and programmatically associated; dialogs/file controls keep labels; no color-only verification state. New profile/editor/shortcut/Account/verification messages in `profile.json`/`settings.json` exist in all four locales with native copy; page title "Edit profile" localized; error fallback localized. No hard-coded English. Settings locale edits happen after WS6 in sequence.

**Unit/component tests:** canonical self view read-only/no file input/no inline editor buttons; exactly one primary Edit profile on canonical own verified view; Settings row once; no edit on other profile and on own-ID `/profile/:userId`; status shortcut rendered only self+verified with correct Add vs Edit label/href; unverified no shortcut; `/profile/edit` route resolves before `:userId`; verified edit page lists all groups, opens each, saves only its patch with full latest profile, updates state so a second section save does not overwrite the first; failure retains draft/error, Cancel resets, pending disables other triggers, avatar upload/remove path (mock) calls existing API and updates; unverified direct edit page explanation and zero write calls/file input; `#status` verified opens/focuses/scrolls once, unverified focuses notice and not disabled input, repeated render does not refocus; Account link and reciprocal link; header/title ownership; existing share/copy/message/gallery tests still pass. Existing profile tests expecting inline controls must be migrated to edit-page coverage, not deleted.

**E2E:** Verified user: self profile has Edit profile only, opens editor; edit status via shortcut from profile (URL ends `/profile/edit#status`, field focused, save, return profile shows updated status); edit bio/interest/location/language through edit page, return and see changes; direct load `/profile/edit` and `#status`; reload and Back/Forward (profile -> editor -> profile, source Back behavior); status shortcut from Chat checklist optional action; Account link both ways; share/copy ID still works; other user's profile and own-ID public URL show no edit/shortcut. Unverified user: use existing unverified account fixture through existing registration/auth setup; verify explanation, no controls/file input, no 403 request, no shortcut; verification transition fixture if existing flow permits or component test covers. 390/768/1440 layout target sizes, keyboard focus in editors, no horizontal overflow. Update existing profile E2E/specs and keep public actions coverage.

**Acceptance criteria:** Exactly one full public-profile editor route and one primary entry point; canonical self view and all public views are read-only; `/profile/:userId` has no edit controls even for own ID; status shortcut matches exact verified/self/route/blank-status rules and lands on editor status field; all existing editable public-profile fields still work via `/profile/edit`; each save updates fresh data with no cross-section clobbering; errors preserve inputs; unverified gates hold in UI and no new API bypass; name/email/password/pending-email remain in Settings Account with existing security; all old actions and WS1 Settings row remain; all tests/locales pass.

**Risks and mitigations:**

- Stale profile prop after save overwrites another section on next save -> await profile refresh/update before re-enabling actions; test sequential saves; serialize page operations.
- Editing accidentally retained on `/profile/:userId` when ID equals self -> route-aware own canonical flag, not only `isSelf`; explicit component/E2E tests.
- Shared hook only supports one active section or assumes inline layout -> extend carefully for edit-page reuse without duplicating forms; preserve existing API; if multiple hook instances are needed, ensure one shared profile refetch and page-level pending lock. Do not create a second form implementation.
- Hash focus on lazy-loaded profile or unverified state -> run once after data/profile load, guard route/verification, test repeated renders; do not focus disabled field.
- Removing inline editing breaks tests/expectations -> migrate all related assertions into editor tests; keep all fields/actions coverage; document quick status handled via shortcut.
- Account link/edit link confusion or identity move -> link-only changes; no handlers moved; test ProfileForm security tests unchanged.
- Parallel locale conflict with WS6 -> WS5 starts after WS6; only ProfileForm link/profile keys/settings Account link touched.
- Double submit/concurrent avatar and text save -> page-level pending state disables triggers; tests mock slow promises.
- Route fallback/hosting -> WS5 route order test plus WS7 hosting final verification; do not mark deployed direct-load complete before WS7.

**Completion conditions:** Read-only view, edit page, status shortcut, hash behavior, Account link, verification gate, data refresh and tests are complete; old inline-edit tests migrated with coverage preserved; all profile/public action tests pass; locale parity passes; no new endpoint/schema/permission; WS1 Settings row preserved; no workstream-owned conflicts.

**Investigation requirements:** Inspect `useProfile` refresh/fetch contract and `updateAbout`/avatar service return payload to choose the single source-of-truth update after save; verify whether `updateAbout` expects full `AboutInput` (currently built via `toAboutInput`) and that latest profile updates happen before enabling another save. Map existing inline components' test dependencies before altering props/read-only modes. Confirm how browser/Playwright can seed an unverified account without changing production verification behavior; if no fixture exists, register through the existing test API path. Confirm whether existing dialog/focus utilities cover section focus return; otherwise add a small local helper, not a new dependency.

---
### WS6 - Theme Preference (System / Light / Dark)

**Objective:** Replace the binary theme switch with an accessible three-way preference whose resolved theme is applied before React, follows OS changes only in System mode, preserves legacy explicit preferences, and fails safely under storage/media/CSP constraints.

**Complexity:** M (not S: storage, media-query and pre-render lifecycle are part of the behavior)

**Existing code to read/reuse:** `contexts/ThemeContext.tsx` (`Theme`, context shape), `providers/ThemeProvider.tsx` (storage key, initial read, effect writing `data-theme` and `color-scheme`, transition class, `toggleTheme`), `components/Settings/ThemeToggle.tsx` (switch UI, accessible description, 44 px target), `hooks/useTheme.ts`, `main.tsx` mount order, `index.html` (no inline script), server Helmet CSP (`scriptSrc: ["'self'"]`), `settings.json` theme keys, `ThemeToggle.test.tsx`, `theme-contrast.spec.ts`, `touch-targets.spec.ts`, existing theme tokens/test seeding.

**Existing vs proposed:** Existing root attributes (`data-theme`, `color-scheme`), storage key `convo-talk-theme`, legacy `"light"`/`"dark"` values, tokens/theme CSS, transition behavior and Appearance route stay. Proposed: pure `lib/theme` helper; preference vs resolved types; new context fields; bootstrap before `createRoot`; provider subscription/cleanup/storage error state; native radio control in `ThemeToggle` (filename may remain for churn control); tests/spec updates. No CSS token redesign.

**Scope:**

- **Types/helpers:** `ThemePreference = "system" | "light" | "dark"`; resolved `Theme = "light" | "dark"` (retain existing `Theme` meaning as resolved where consumed). Constants `STORAGE_KEY = "convo-talk-theme"`, media query `(prefers-color-scheme: dark)`. Pure functions for reading a stored preference (missing/invalid -> system; legacy values preserved), resolving (System -> media match; Light/Dark -> explicit; media unavailable/throwing -> dark fallback), applying resolved root attributes/style, and safe storage write; expose `systemPrefersDark()` guard. No DOM side effects in resolution functions beyond an explicit apply helper.
- **Pre-React bootstrap:** a synchronous exported initializer invoked in `main.tsx` before `createRoot(...).render(...)`, after imports but before any React render: read storage once with failure guard, resolve System with matchMedia/fallback, set `document.documentElement.dataset.theme` and `.style.colorScheme` to resolved only. Does not write storage, add transition class, subscribe, or touch React. Must be safe if `window`/`document` absent (test/prerender) and never introduce an inline `<head>` script because `script-src 'self'` would block it. Do not change CSP, HTML inline scripts or hosting headers for this.
- **Provider/context:** Initialize preference from the same read helper (no initial storage write); derive resolved theme; apply root attributes/style in layout/effect on changes with existing transition behavior only after mount/first render. Expose at least `preference`, resolved `theme` (keep field name for compatibility if practical), `setPreference(preference)` and `persistenceError` (or equivalent boolean/status). Remove/replace `toggleTheme` and its test-only switch dependency; update all consumers. Listener only when preference is System: subscribe with `addEventListener("change", handler)` to the media query, update resolved on change; remove with `removeEventListener` on preference change to Light/Dark and unmount. Cleanup is exact and idempotent under React StrictMode double-invocation. If matchMedia is missing/throws, no listener and System resolves dark; explicit Light/Dark still work. Stored preference changes only on explicit user selection.
- **Storage failure:** wrap access to `window.localStorage` (the getter may throw) and both `getItem`/`setItem` in try/catch; don't access storage at module import without guard. Read failure/blocked storage -> System (then OS or dark fallback) without crashing. Write failure -> keep selected preference active in memory for the session, set non-blocking `persistenceError`, keep System live behavior if selected; a later successful write clears it. Initialization never reports a write error because it never writes. UI displays localized warning in Appearance, announced via status/alert-appropriate role, without blocking or reverting selection. No cookies/server sync/cross-tab listener.
- **Control:** Replace `role="switch"` with a labelled fieldset/legend containing three native radio inputs (System, Light, Dark), vertically stacked full-row targets >=44 px. Checked state comes from preference. Each option has localized label and optional short description; show a textual current effective theme/status so the System result is clear and not color-only. Selecting an option (mouse/keyboard/arrow keys through native radio group) applies immediately and persists; selecting the current value is a no-op (no extra write/error). No Apply button, no extra history entry, no segmented strip that overflows at 390. Existing focus ring recipe and token classes only.

**Out of scope:** New tokens/visual restyle; adding more themes (sepia/high contrast/custom); syncing theme to server/account; cross-tab/storage event synchronization; changing meta theme-color/OS status bar theming; system font scaling; adding a dependency; changing CSP to permit inline script; settings state management outside Appearance.

**Route/API/data dependencies:** Appearance section from WS2 (WS6 follows WS2); settings locale and `ThemeToggle` component; `main.tsx`; no API. Storage key is device-local only. Existing tests' legacy seed format is the migration input. WS6 updates shared theme E2E selectors after WS2's Settings link changes; WS5 comes after to avoid Settings locale overlap.

**Required behavior:** Start-up state matrix (all must be covered):

| Stored `convo-talk-theme` | System media | Resolved initial `theme`/DOM | Preference shown | Notes |
|---|---|---|---|---|
| missing | dark | dark | System | No write on boot |
| missing | light | light | System | No write on boot |
| missing | unavailable/throws | dark | System | Dark fallback; explicit options still apply |
| invalid/empty/other | either | follows OS; dark if unavailable | System | Invalid is not migrated by init; no crash |
| `light` | either | light | Light | Legacy explicit preserved; no follow OS |
| `dark` | either | dark | Dark | Legacy explicit preserved; no follow OS |
| `system` | dark/light | matches OS | System | Live listener attached |
| storage getter/getItem throws | any | follows OS; dark fallback | System | No crash; no boot write |

Selecting System writes non-resolved `"system"` (if writable), resolves current OS, and starts live updates; selecting Light/Dark writes that explicit value, disables OS follow and detaches listener. OS change while System updates resolved root attributes without writing storage. `data-theme` is always `light|dark`, never `system`; `color-scheme` matches exactly. Legacy key/value semantics preserved. On unmount/listener cleanup no handler fires. First paint/DOM before React has resolved theme; no storage write on boot; no transition class at boot. All previously themed pages/tokens remain visually unchanged in each resolved theme.

**Accessibility/localization:** fieldset/legend labelled "Appearance" or "Theme"; each native radio has accessible label and checked state from preference, not resolved color; current effective theme described textually and updated when OS changes; no `role="switch"` leftover; full-row >=44 px targets; focus-visible; keyboard operation uses native radio group. Storage warning and effective-theme status use appropriate non-intrusive live semantics and localized keys in all four locales. Option labels/descriptions and warning keys exist in `settings.json` (all locales), replacing/retaining old `theme.darkMode` keys only if still referenced. Do not hard-code "System/Light/Dark" in JSX; no color-only selected state. Warning is dismissible only by successful write or leaving? It may remain while session preference unsaved; do not add a separate dismiss control unless translatable copy is added. Screen readers are not overwhelmed by system changes; do not announce every resolved change if a persistent textual description suffices, but test accessible description updates.

**Unit/component tests:** pure helper matrix above including missing/invalid/legacy values; matchMedia true/false, missing, throwing; apply helper updates only resolved attributes/style; bootstrap sets DOM before render with no storage write or transition class; malformed storage getter/isolation; write success/failure and warning state clearing; provider initialization (no initial write); setPreference writes `"system"`/`"light"`/`"dark"` correctly; legacy Light/Dark remain explicit; System OS change updates resolved theme/DOM and leaves stored `"system"`; switching System -> Light/Dark detaches the exact listener, switching back reattaches once, unmount removes, StrictMode double mount leaves one active handler; missing matchMedia no subscription/crash and explicit controls work; selecting same preference no-op. Component: three native radios with legend, names, checked from preference, target/class >=44 px, keyboard arrow behavior, current effective theme text, warning from persistence error; no `role="switch"`; mocked context updated. Reset `ThemeToggle.test.tsx` to test meaningful radio semantics without losing accessible-description/target coverage. Test environment must stub `matchMedia`/storage explicitly and restore it.

**E2E (update both shared specs together):** `theme-contrast.spec.ts`: navigate Appearance via section link/reload; choose System/Light/Dark by role radio/name; assert root `data-theme` and `color-scheme` resolved only; legacy seed values `"light"`/`"dark"` still select explicit theme and pass contrast; invalid/missing storage falls to System (emulated media decides); System + `emulateMedia` before load resolves; System + `emulateMedia` after load updates live without reload and stored preference stays `"system"`; explicit Light or Dark ignores later media change; reload preserves explicit/system; selecting System does not add history; persisted warning path if test can make localStorage throw via addInitScript; no console errors. Keep/expand contrast suites across auth, app and 404 in both resolved themes. `touch-targets.spec.ts`: replace switch selectors with radio labels and assert all options >=44 px; keep 390/768/1440 and mobile nav/touch checks; update Settings navigation to section link. Add storage-failure or missing-matchMedia E2E only if environment permits; otherwise pure/component coverage is explicit. Do not weaken contrast loops or remove route coverage.

**Acceptance criteria:** System, Light and Dark are selectable with native accessible radio controls; selection applies immediately, persists appropriately, and survives reload; System follows live OS changes while Light/Dark stay explicit; legacy stored values keep their meaning; first render has correct resolved theme with no React-mount flash and no storage write; `data-theme`/`color-scheme` never contain `system`; listener attaches/detaches safely; missing/throwing matchMedia falls back to dark for System without breaking explicit options; storage failures never crash and inform the user in the session; CSP and HTML inline-script restrictions are untouched; all four locales and existing contrast/touch suites pass.

**Risks and mitigations:**

- Flash of wrong theme -> synchronous bootstrap before `createRoot`, no initial animation, provider uses same resolver; test DOM attributes before first React render with a controlled harness, not only after mount.
- CSP blocking an inline script -> no inline script; module entry only; no CSP relaxation. If a hosted page can still paint before module entry, document as known limitation only if measured; do not add an inline script without separate owner/CSP decision.
- Initial mount writes resolved value and breaks System follow -> bootstrap/resolver read-only; provider initial state from preference; test stored key remains missing/`system` after boot and OS change.
- System value leaks to `data-theme`/`color-scheme` -> apply helper accepts resolved type only; tests both explicit and System across OS toggles.
- Listener leak/duplicate under StrictMode or preference changes -> effect/dependency and exact remove; tests spies and rerender/unmount; only one active handler.
- localStorage getter throws even before `getItem` -> isolate access in try/catch helper and test getter failure, quota/blocked write; keep in-memory preference plus warning.
- jsdom lacks matchMedia / browser emulation difference -> explicit helpers injected in unit tests; E2E uses real `emulateMedia`; tests for unavailable fallback.
- Selector/test coupling (`role=switch`, local tab buttons) -> WS6 owns final theme-related changes to both shared specs after WS2; tests use accessible radio names and effective resolved assertions; never delete contrast cases.
- Concurrent locale edit conflict -> WS6 after WS2 and before WS5; only theme keys plus required Settings section integration; WS5/WS7 later edit different keys/files.
- Better-solution scope creep (server sync, themes) -> explicitly deferred; storage remains local.

**Completion conditions:** Helper, bootstrap, provider/context, radio control, warning behavior, all locale keys and test updates are complete; unit tests cover full storage/media/failure matrix; shared theme-contrast/touch specs pass with expanded resolved-theme coverage; no CSP/HTML inline changes; no unrelated theme tokens changed; code/typecheck/lint pass.

**Investigation requirements:** Confirm whether prerender or any SSR path imports `main.tsx` or theme helpers and ensure the bootstrap is browser-guarded and does not serialize a theme-specific DOM into static HTML; verify production built HTML/script loading order and that no inline script is emitted by Vite (`script-src 'self'`). Confirm exact Playwright helper names for setting storage/media before navigation and existing contrast route lists; preserve list coverage. Confirm how to simulate storage getter failure and whether `addInitScript` can override Storage methods in the test browser; if not, rely on unit tests and do not claim E2E storage failure. Check `ThemeToggle` filename/import usage before deciding rename; keeping filename is acceptable.

---
### WS7 - 404, Title Consistency, i18n, Hosting and Final Accessibility Pass

**Objective:** Finish the cross-cutting behavior that spans routes: localized auth-aware 404, one title authority per route, complete locale parity, targeted SPA hosting fallback, and final accessibility/regression verification across workstreams.

**Complexity:** L

**Existing code to read/reuse:** `pages/NotFoundPage.tsx`, `components/SEO.tsx` (Helmet, noindex, canonical behavior), `usePageTitle`/`lib/pageTitle.ts` (unread prefix, cleanup, `DEFAULT_TITLE`), in-app not-found content introduced by WS2, route pages and their title calls, locale catalogs and `locales.test.ts`/i18n tests, `client/netlify.toml`, `client/nginx.conf`, `scripts/verify-seo.mjs`/prerender outputs, all existing E2E contrast/touch/navigation specs and test helpers.

**Existing vs proposed:** Existing Helmet/title mechanisms, token styles, 404 route, localized routing and tests stay. Proposed: one shared `NotFoundContent` presentation (variants for top-level/in-shell), localized auth-aware copy/actions, no canonical on 404 and `noindex` placement, title composition fixes, new host fallback rules, any missing locale keys parity, and final test matrix. WS2 already created initial not-found content and route hooks; WS7 finalizes it and reuses it rather than duplicating components. WS7 does not redesign prior workstream UI.

**Scope:**

- **Shared 404 content:** `NotFoundContent` owns heading/copy/action links, not title/SEO. Auth-aware actions: logged out -> localized Home (`/` for current locale) + Sign in (localized `/login`); logged in -> Chat (`/chat`) + Discover (`/discover`). Avoid rendering actions in a misleading auth state while auth is loading; either wait for resolved auth or render a neutral placeholder without flashing wrong actions, with tests. Actions must be real links >=44 px. Root `NotFoundPage` wraps shared content in `SEO` with localized unique title, localized description as appropriate, `noindex`, and no canonical/hreflang (404 is not indexable). In-shell invalid Settings slug uses the same content inside `AppLayout` with `usePageTitle` only (no Helmet/SEO). Unknown top-level path retains top-level 404. No auto-redirect.
- **Localization of 404:** remove all hard-coded English from `NotFoundPage`; add `common:notFound` title/heading/body/action keys in all four locales. Unknown localized paths (`/es/...`, `/pt-br/...`, `/fr/...`) display that locale's copy/actions when the path locale is recognizable; unsupported prefixes behave as normal unknown routes using the active/default language without crashing. Top-level 404 title uses SEO authority; in-app uses `usePageTitle` and its suffix. Actions link to localized auth/marketing pages where applicable; app routes are unprefixed as existing.
- **Titles:** audit all touched routes and enforce one owner per page class. Use the registry below; keep existing unread badge prefix for app pages. Titles must be set on direct load, after lazy chunks resolve, on navigation and after locale change; no stale title from a previously mounted page. Cleanups must not overwrite the next page's title race; follow existing hook pattern, test after lazy route. Do not add titles inside `PublicGroupResults`, section forms, checklist, or cards. WS7 may make minimal title-call edits in pages owned earlier; no behavioral UI edits there.
- **Locale parity:** ensure all new keys from WS1-WS6 exist in `en`, `es`, `pt-BR`, `fr` with native copy, interpolation variables preserved and plural forms where counts are used (notably unread conversations). Verify no hard-coded user-facing strings in touched components/dialogs (existing exceptions documented if outside scope). `locales.test.ts` plus targeted tests for interpolated settings titles and plural keys.
- **Hosting fallback:** update explicit SPA rewrites for direct loading. Netlify currently covers `/chat`, `/chat/*`, `/feed`, `/discover`, `/profile`, `/profile/*`, `/settings`, account flow routes but lacks `/friends`, `/discover/*`, and `/settings/*`. Add targeted `/friends` -> `/app.html` (200), `/discover/*` (keeping `/discover` exact), `/settings/*` (keeping `/settings` exact); `/profile/*` already covers editor. Ensure `/register` (all locales), other prerendered public pages and assets are not captured by app rewrites, and unknown URLs remain real 404 (no `/*` catch-all). Nginx currently catches `chat|feed|discover|profile|settings|verify-email|reset-password|confirm-email-change` for SPA; add `friends` to that SPA regex and to the `X-Robots-Tag` noindex map, preserving public static precedence. Verify `/discover/groups`, `/profile/edit`, `/settings/<slug>`, `/settings/invalid`, `/friends?tab=...` direct loads on a preview/host-like server after build. This is a hosting-config change only, no server/API change.
- **Final quality pass:** accessibility, contrast, focus, keyboard, no-horizontal-overflow, touch targets, heading structure, reduced-motion-safe behavior and visual regression across routes/screens touched by WS1-WS6 in both resolved themes at 390/768/1440; update/complete shared tests and remove obsolete selectors only where coverage was migrated. Run final commands and record actual results; do not claim unexecuted checks.

**Out of scope:** Analytics, new errors/telemetry, broad visual/token/accessibility redesign beyond regressions caused by Phase 3, legal copy changes, backend routes, adding a catch-all hosting rewrite, SSR/prerender architecture changes, new languages, localized app route prefixes (app routes remain unprefixed), and adding third-party test/a11y dependencies. Do not fix unrelated legacy hard-coded strings outside touched UI; record them as follow-up.

**Route/API/data dependencies:** All Phase 3 routes; `useAuth` for 404 action state; `SEO`, `HelmetProvider`, `usePageTitle`, `pageTitle` badge; current locale from path/language provider; `netlify.toml`, `nginx.conf`, generated `dist` outputs from build/prerender; `verify:seo`; Playwright local stack. No backend change. `/register` must already be in prerender from WS3 before final SEO verification.

**Title registry (one authority per route class):**

| Route/state | Authority | Title source / semantics |
|---|---|---|
| `/login`, localized login | `SEO` only | localized login SEO title; no `usePageTitle` |
| `/register`, localized register | `SEO` only | localized registration SEO title; no `usePageTitle` |
| Other public marketing/legal pages | existing `SEO` only | unchanged |
| `/chat`, `/chat/:roomId` | `usePageTitle` only | active room name when available, otherwise localized Chat |
| `/feed` | `usePageTitle` only | localized Feed |
| `/discover` | `usePageTitle` only | localized Discover people (distinct from groups) |
| `/discover/groups` | `usePageTitle` only | localized Discover groups |
| `/friends` (all tabs) | `usePageTitle` only | localized Friends |
| `/profile` and `/profile/:userId` | `usePageTitle` only | existing profile-name/title semantics with localized fallback; public/own-ID same read-only page |
| `/profile/edit` | `usePageTitle` only | localized Edit profile |
| `/settings` | `usePageTitle` only | localized Settings overview title |
| `/settings/<valid section>` | `usePageTitle` only | localized section title composed with localized Settings label, e.g. interpolation of section and settings label; suffix added by hook |
| `/settings/<invalid>` (in shell) | `usePageTitle` only | localized Not found title; no section/tab title writer, no SEO |
| Top-level `*` 404 | `SEO` only | localized Not found title, noindex, no canonical/hreflang |
| Account flow routes | existing title mechanism | unchanged; no conflict introduced |

For app pages the visible document title includes the existing app suffix and unread prefix where `pageTitle` applies. Public/auth/404 titles are Helmet-owned and do not use the unread-prefix hook. Unknown top-level 404 must not render `usePageTitle`; in-shell not-found must not render `SEO`. Locale changes update public/auth Helmet titles on re-render and app titles via existing page title dependencies; test both.

**Unit/component tests:** top-level 404 logged out shows localized Home/Sign in and `noindex` via SEO; logged in shows Chat/Discover; auth-loading state does not flash wrong actions; in-shell invalid Settings slug renders same content with Chat/Discover and no SEO element; no h1 duplication; 404 localized strings in all four locales and localized path locale; canonical/hreflang absent on not-found; title authority tests for every registry row (including public vs in-app title suffix); document title after unread badge update remains correct; settings interpolated section titles all locales; route change from app 404 to valid page clears not-found title (and no cleanup overwrites next page); `NotFoundPage` no hard-coded English; locale parity keys/plurals; hosting config fixture/text tests only as a guard for required patterns (not a substitute for real direct-load testing). Adapt existing NotFound/SEO/routing tests without deleting coverage.

**E2E:** direct load `/this-does-not-exist` logged out and logged in at one default and one locale-prefixed path; title/noindex/actions/44 px links and no canonical; direct load `/settings/not-a-section` in shell with not-found title and Chat/Discover; browser Back/Forward from 404 actions; titles matrix for Login, Register, Chat room/no room, Feed, Discover people/groups, Friends tabs, Profile self/public, Profile edit, Settings overview/every section (or representative + config test), invalid Settings, top-level 404; assert titles after lazy route resolves and after switching locale; unread badge title prefix regression; localized unknown path 404; `/register` direct load + SEO tags using `verify:seo`; contrast in both resolved themes for top-level and in-shell 404, auth, app and settings pages; touch target/tap checks across nav/settings/profile/discover flows at 390/768/1440; no horizontal overflow in touched pages; keyboard-only primary flows and skip link. Hosting: run built app direct-load checks against Netlify preview/deploy-like server and nginx if available for `/friends`, `/discover/groups`, `/profile/edit`, `/settings/appearance`, `/settings/invalid`; verify a random unknown URL remains non-200/real 404. If no preview/nginx runtime is available, explicitly report as unverified rather than passing; configuration diff plus `verify:seo` on the deployed target may be done separately when credentials/environment exist. Do not claim these routes work in production from Vite dev tests alone.

**Acceptance criteria:** Top-level and in-shell 404 are fully localized, auth-aware, accessible and use the correct title authority/noindex rules; no hard-coded English on 404; every touched route has one meaningful title set on direct load/navigation/locale change with no title race; locale parity and plural interpolation pass; targeted Netlify/nginx fallbacks exist without broad catch-all; direct loads work in a production-like verification (or are explicitly recorded as unverified with exact remaining checks); contrast, touch, focus, keyboard, no-overflow checks pass in both themes at required viewports; no production behavior outside Phase 3 changed.

**Risks and mitigations:**

- 404 double title/SEO or canonical leakage -> one wrapper per page class; `NotFoundContent` renders no title/canonical; tests inspect head for canonical/hreflang absence and only one title.
- Auth-loading flash on 404 -> wait for resolved auth state before action links or render neutral non-action state; test loading state. No layout jump if avoidable.
- Title race after lazy routes/unmount -> existing `usePageTitle` cleanup pattern plus route tests; never call `document.title` directly outside title helper/Helmet; test after awaited lazy load and unread badge updates.
- Locale path not recognized for unknown localized URLs -> use existing language/path resolution; tests for supported locale prefixes; do not create new locale routes after catch-all at the expense of real 404.
- Hosting rewrite captures prerendered public routes or hides 404 -> explicit targeted paths, keep `/discover` and `/settings` exact rules plus wildcard; test `/register`, `/login`, `/terms`, unknown paths; no `/*`.
- Netlify preview/nginx unavailable -> record exact unverified check; do not substitute dev-server success for host proof. This is a release gate for deployment.
- Broad audit turns into redesign -> only fix regressions/titles/404/hosting/a11y of touched UI; log unrelated debt separately.
- E2E shared-file collisions -> WS7 runs after WS1-WS6; edits title/404/a11y specs and hosting config as last owner; no concurrent workspace.

**Completion conditions:** Shared not-found content, localized top-level/in-shell 404, title registry fixes, locale parity and plural coverage complete; host fallback rules in both configs reviewed; unit/E2E/SEO/a11y/contrast/touch suites run with actual results recorded; release-gate checklist in Section 12 satisfied or remaining environment-only checks explicitly listed as unverified; no scope exclusions violated.

**Investigation requirements:** Confirm current `SEO` handling of canonical when `noindex` (does it omit canonical automatically or must 404 pass/disable it) and adjust only the shared SEO props/404 usage without breaking public canonical logic. Inspect how `LanguageProvider`/`languageFromPath` handles unknown locale-prefixed paths and preserve the correct localized copy/actions. Confirm Netlify rewrite ordering/force behavior and whether `pretty_urls=false` plus prerender static files mean `/register` is served before wildcard app rules; test on a preview. Confirm nginx regex/order for `friends` and static routes with an actual config run if available. Locate Playwright project/stack ability to test real built static output; if only Vite dev server is configured, document deployment-preview verification as a remaining release check.

---
## 9. Cross-Workstream Audit and File Ownership

| Area / shared file | Decision and owner | Required audit/check |
|---|---|---|
| `client/src/App.tsx` routes/guards | Sequential, never parallel: WS2 adds Settings routes; WS3 adds `/register` localized trees and auth guard replace semantics; WS5 adds `/profile/edit` static route; WS7 makes only minimal title/catch-all fixes if needed. | Route order `/profile/edit` before `/profile/:userId`; `/register` inside both localized trees with PublicRoute; guard Navigate replace; `/en` redirects; no wildcard route steals `/register` or Settings. |
| New Settings files vs existing components | WS2 owns layout/route/config and existing SettingsPage refactor. WS6 owns only ThemeToggle/theme integration. WS5 owns only account reciprocal link in `ProfileForm`. | No concurrent edit; section form APIs and validation unchanged; Appearance switch replaced after WS2, not during route migration; Account link added after WS6. |
| Shared locale catalogs | Namespace ownership: WS1 `common.nav` (+ unread plural); WS2 `settings` routing/back/title + initial common not-found if needed; WS3 `auth`, `chat` checklist; WS4 `discover`, `friends`; WS6 `settings.theme`; WS5 `profile` + `settings` account link; WS7 final `common.notFound` + title audits/parity. All four locale folders changed together per turn. | No two workstreams edit the same catalog concurrently. Sequence settings edits WS2 -> WS6 -> WS5; common WS1 -> WS2 (if needed) -> WS7. Run locale parity after every merge; interpolation variables/plurals in all four. |
| Shared E2E specs | `touch-targets.spec.ts` updated by WS1 (nav count/routes), then WS6 (theme radio/touch), then WS7 final a11y. `theme-contrast.spec.ts` updated by WS2 (Settings links), WS6 (theme/system/live), WS7 (404/title/contrast final). WS3/WS4/WS5 add or own focused specs; they do not concurrently edit theme/touch specs. | No skipped/deleted cases; selectors use role/name/URL; rerun after each sequential change. |
| Routing precedence and invalid sections | WS2 validates Settings slug against fixed config; invalid stays at URL with in-shell not-found. WS5 static profile editor route. WS3 `/register` public route. WS7 final host fallback. | Unit/E2E for static-vs-param precedence, direct/reload, invalid slug, unknown nested path fallback to top-level 404; no default section on invalid slug. |
| Registration localization | WS3 owns `PUBLIC_PATHS`, both route trees, prerender/SEO lists, localized links, AuthTabs links and old redirect; WS7 audits titles/404 and runs SEO verification. | `/register` and `/es|pt-br|fr/register` load direct from prerender; no `/en/register`; old `mode=register` redirects to same locale; internal CTAs no longer point to old route; sitemap/hreflang/canonical correct. |
| Title ownership | Public/marketing/auth/top-level 404: Helmet `SEO`. App shell and in-shell 404: `usePageTitle`. Section/page children never set document title. | Registry in WS7; test one title owner per page, unique titles, lazy-load timing, locale switch, unread prefix, cleanup/no stale override. |
| Active states | Primary nav active matcher boundary-safe; Settings utility active only desktop rail; Settings section/sidebar links active by exact slug; Friends tabs active by validated query; invalid slug/tab has no false active primary/section. | Unit/config and E2E: `/settings` none primary in bottom nav; `/profile/edit` activates Profile; `/profilex` not; invalid settings no section active; Friends missing/invalid = friends current and canonicalized. |
| Verification rules | Existing server authorization remains final. WS5 UI gates edit/avatar; status shortcut/tab/checklist hidden when unverified; Account name/email gating unchanged; Settings accessibility not gated. | UI tests for unverified self/public/direct edit URL/shortcut and no write calls; server authorization tests unchanged; no new bypass. |
| Profile own-ID route | WS5 distinguishes canonical `/profile` from `/profile/:userId`; WS1 Settings row also canonical-own-only. | `/profile/:myId` shows read-only public layout, no Edit/Settings/status shortcut; `/profile` shows exactly one Edit and one Settings row below lg. |
| Group creation / room refresh | WS4 awaits `loadRooms()` then pushes from Discover; existing join does same; Sidebar/Chat group creation keeps its existing replace callback. Failure after creation still navigates and relies on Chat recovery. | Component ordering test and E2E new room appears in Chat/Sidebar; Back from Chat returns Discover Groups; no false error/duplicate onCreated; existing Chat creation not regressed. |
| Back/Forward and direct loading | Push for peer navigation/wizard Next; replace for parent links, auth tabs/guards, canonical redirects, success; browser Back is real history. No history-depth helper. | Tests for direct load, reload, Back/Forward across Settings, Friends, Discover, profile/edit, auth tabs/wizard, old links; no redirect loops; parent links replace. |
| Hosting fallback and real 404s | WS7 sole owner of `netlify.toml`/`nginx.conf`. Targeted rules only; `/register` static prerender untouched; no catch-all. Nginx robots map and SPA regex include friends. | Direct-load checks on built output/preview/nginx if available; unknown URL remains real 404; config diff reviewed. Vite dev success alone is not proof. |
| Theme initialization/CSP | WS6 sole owner of `main.tsx`, theme helper/context/provider/control; no inline script; no Security Policy change. | CSP-compatible module boot; storage/media matrix; StrictMode cleanup; tests in shared specs; confirm no other workstream changes theme storage or `data-theme`. |
| Parallel execution boundaries | WS1 -> WS2 -> WS6 -> WS5 -> (WS3 parallel WS4) -> WS7. WS4 may overlap WS5/WS3 only if it avoids shared E2E files/settings/profile/locales. | Merge order documented; no simultaneous `App.tsx`/locale/shared-spec edits; run full affected tests after each merge and final full suite at WS7. |
| No plan expansion | Conflicts are recorded in the final report/issue rather than silently changing scope. | Final diff review against allowed files and Non-Goals; no backend/other docs/config outside explicit list. |

---

## 10. Resolved Decisions and Investigation Register

### 10.1 Resolved Product/Design Decisions

All prior owner decisions remain in force. Refinements A-D and the cross-workstream review resolve the following without adding product surfaces:

| ID | Decision | Resolution |
|---|---|---|
| D1 | IA model | Option A confirmed: Chat, Feed, Discover, Friends, Profile primary; Settings utility. No Option B work. |
| D2 | Settings model | `/settings` overview + eight validated section URLs; below 768 mobile drill-down; 768+ grouped sidebar; deterministic parent links. No section switcher tab strip. |
| D3 | Onboarding | Non-blocking Getting started panel on canonical empty Chat only. Visibility/actions/completion are exactly Section 7A. No persistence, no dismissal, no mandatory gate, no profile-completion score. Optional status link only when verified and status blank. |
| D4 | Profile editing | Single public-profile editor `/profile/edit`; name/email remain Settings Account; Account has link only; canonical self/public views read-only. |
| D5 | Profile shortcut | Approved only as secondary verified self-only status link to `/profile/edit#status`; never inline, never public, gated. |
| D6 | Theme default/legacy | Missing/invalid/blocked storage = System, with dark fallback only when OS query unavailable. Legacy Light/Dark remain explicit, never auto-migrated. System persists as `"system"` only on explicit selection. |
| D7 | Register SEO | `/register` is localized, canonical, indexable with hreflang/sitemap/prerender like login. Marketing signup links point to it; old login-mode links redirect with replace. |
| D8 | 404 actions/title | Top-level logged out: Home + Sign in; logged in: Chat + Discover. In-shell invalid settings same interaction inside AppLayout. SEO owns top-level title with noindex/no canonical; usePageTitle owns in-shell. |
| D9 | Parent/back navigation | Parent/up controls are explicit replace links; peer links/wizard Next push. No generic history-depth helper or navigate(-1) guess on headers. |
| D10 | Mobile navbar | Five equal columns, full-width at 390/768, 64 px row + safe area, 20 px icon, 12 px single-line label, 44 px+ cells, top indicator + current, badge suffix; short localized labels (French Feed `Fil`). No hidden/ellipsis/scroll. |
| D11 | Profile status shortcut in checklist | Optional checklist action appears only under the same verified/blank-status condition as the profile shortcut, linking to the same editor hash; not shown to unverified users. |

No product decision is intentionally left to implementation. Changing any row requires re-planning affected workstreams/tests rather than silently expanding scope.

### 10.2 Investigation Requirements (implementation-time, not open product choices)

| ID | Investigation | Owner | Resolution expected during workstream |
|---|---|---|---|
| INV-1 | Measure all mobile nav labels in real fonts at 390/768 for four locales; safe-area/emulation capability. | WS1 | Use table/short keys; if a locale still overflows, add a localized short key (do not shrink/truncate). Document real-device-only safe-area check if browser cannot emulate. |
| INV-2 | Existing Settings section components' mount assumptions and 768-px layout overflow. | WS2 | Map each component to route test; adjust only layout wrapper/props needed; no API changes. |
| INV-3 | Register API token application/navigation and prerender SSR safety; existing E2E helpers for unverified/failed cases. | WS3 | Reuse AuthProvider path; SSR-safe page/helper exports; setup via existing public APIs with no server change. |
| INV-4 | Discover/Group `mode` semantics and empty search states; card overlay/focus DOM; dialog focus restoration; Playwright interception for empty lists. | WS4 | Use `hasFilters` for CTA rules; keep accessible card structure; no duplicate focus restore; bounded test interception if needed. |
| INV-5 | Profile fetch/update payload and refresh behavior; existing inline component tests; unverified fixture. | WS5 | Ensure latest profile after each save before next; preserve tests migrated; use existing registration fixture for unverified account. |
| INV-6 | Prerender/static HTML path for main entry/bootstrap under CSP; Playwright storage/media failure simulation. | WS6 | Bootstrap client-guarded, no inline script; unit coverage if browser cannot simulate failure; preserve contrast cases. |
| INV-7 | `SEO` noindex/canonical behavior, language resolver for unknown localized routes, built-output/static hosting preview availability. | WS7 | Fix shared SEO usage/404 props minimally; verify paths on preview/nginx if available, otherwise explicitly report remaining environment-only checks. |

---
## 11. Test Strategy and Release Gates

### 11.1 Unit / Component (Vitest + Testing Library)

- **Navigation:** five primary items, no Settings bottom item, active/negative matching, badge 0/1/99/100 visible and accessible plural suffix, localized short labels, canonical-own Settings row, rail utility active. Existing navigation tests evolved without dropping coverage.
- **Routes/back/guards:** Settings config/overview/every slug/invalid slug; title per registry row; parent replace links; route precedence `/profile/edit` vs `/profile/:userId`; `PUBLIC_PATHS` includes `/register`; localized old-login redirect; auth tabs links/replace; wizard URLs/guards/back/success terminal; guard Navigate replace; Friends query canonicalization; direct initial location; Back/Forward in MemoryRouter.
- **Journeys:** all Getting started visibility cases (loading, error, cached empty, room present, `/chat/:roomId`, verified blank/present status, unverified, user unavailable), no fetch/storage; checklist optional link target; Discover/Groups empty actions and Create group ordering; Discover card hierarchy/no faux control; Friends one CTA and query tabs; Profile read-only/edit/status shortcut/gating/data consistency/hash focus; Account link; Settings forms still work.
- **Theme:** full storage/legacy/invalid/media/unavailable/failure matrix; bootstrap before React and no initial write; provider no initial write; `data-theme`/color-scheme resolved-only; live change; listener count/cleanup under StrictMode; radio semantics/warning/effective-theme description.
- **404/titles/i18n:** auth-aware top-level and in-shell 404, no canonical, localized; title authority/cleanup and unique titles; locale parity/keys/plurals; host config invariants as guard tests only.
- Existing suites to migrate, not delete: navigation, ThemeToggle, RegisterForm, ProfileForm/profile/discover/group/friends/settings tests, routing, locale parity, SEO/not-found tests. New tests follow existing test organization.

### 11.2 End-to-End (Playwright, local stack/fixtures; both resolved themes; 1440/768/390)

1. **IA/navigation:** nav count/order/labels/targets/no overflow at each viewport across `en`/`es`/`pt-BR`/`fr`; Settings via rail or self Profile; active states; unread badge; keyboard/skip link.
2. **Auth/onboarding:** old link -> localized register replace; tab links/Back; wizard forward/back/reload guards/validation; token/no-token success; checklist empty/loading/error/room-create transitions; optional status visibility verified/unverified and after save; `/es/register` direct load and SEO.
3. **Settings:** overview; every section direct/reload; Back/Forward across sections; header parent replace behavior; invalid slug; all forms smoke; 390 drill-down, 768 sidebar, no overflow; titles.
4. **Discover/Groups/Friends:** action hierarchy, filtered vs unfiltered empty CTA, Create group dialog/cancel focus/refresh-then-chat and room appearance, join/Back filters, Friends shareable query/Back/Forward/single CTA/actions.
5. **Profile:** canonical self read-only; public/own-ID read-only; edit route direct/hash focus; each section sequential save/no clobber; failure retains draft; avatar path if fixture; shortcut from Profile and Chat checklist; Account link; unverified gate; share/copy intact.
6. **Theme:** Appearance radio selection; System OS emulation before/after load; legacy values; invalid/missing storage System; no initial write for missing; no `system` in root attrs; contrast suite across auth/app/404 both resolved themes; touch suite radio labels/targets; local-storage failure if environment permits.
7. **404/titles:** unknown localized path logged in/out, top-level and in-shell, noindex/no canonical, action links; title matrix after lazy load/locale switch; unread prefix regression.
8. **Hosting/direct load:** built app against Netlify preview/deploy-like server and nginx where available for `/friends`, `/discover/groups`, `/profile/edit`, `/settings/appearance`, `/settings/invalid`, `/register` localized; unknown path remains real 404. If environment unavailable, record unverified and do not pass the release gate on dev-server evidence; browser tests cannot prove hosting.

### 11.3 Commands / Quality Gates (run in `client/`; confirm script names in `client/package.json`)

- Typecheck/build: `npm run build` (includes typecheck/prerender as configured) and/or `tsc -b`/`vite build`.
- Lint: `npm run lint`.
- Unit/component: `npm test` (or targeted Vitest then full suite).
- E2E: `npm run test:e2e` for updated specs and focused new specs against local stack/fixtures.
- SEO/prerender: `npm run verify:seo` against built/prerendered output or deployed target where configured; verify `/register` localized outputs/sitemap and private noindex.
- Server typecheck/tests are not expected because no server files change. If a server file unexpectedly needs modification, stop for scope review and run its checks before proceeding.
- Report exact commands/results; never claim executed checks that were not run or production checks without target access.

### 11.4 Release Gate (all must pass or be explicitly recorded as environment-only unverified)

- Approved file ownership respected; no backend/schema changes, no Phase 2 token/visual migration, no analytics/dependency additions, no `.env`/secret changes, no skip/deleted tests.
- All unit/component suites and locale parity pass; all touched E2E suites updated and pass in both resolved themes at 390/768/1440; zero console errors on touched flows.
- Mobile nav six-item bug gone; five labels fit at 390/768 in all locales without hidden/ellipsis/shrink/overflow; targets >=44 px; 768 Settings layout no overflow.
- Getting started exact contract verified, no profile-completion scoring/storage/pressure; unverified paths and profile gates hold with no unauthorized writes.
- Theme full matrix passes, no initial storage write, CSP unchanged, no inline script, System live update/listener cleanup, missing storage/media safe.
- 404 localized/auth-aware/no canonical/one title authority; title registry verified; `/register` localized prerender/SEO and old links redirect.
- Shared URLs resolve with replace redirects; no Back loops; `/profile/edit` route precedence verified; group creation refresh/navigate and room appearance verified.
- Hosting fallback direct-load checks pass on a real deployed/preview-like host, or the only remaining checks are explicitly listed with exact URLs/environment and not misreported. Dev-server tests alone do not satisfy this gate.

---

## 12. Metrics

### Engineering / Release Metrics (no new instrumentation; gate release)

- 0 mobile primary nav items above five; 0 Settings bottom-nav entries; 0 touch/hit targets under 44 px on touched routes at 390/768; 0 horizontal overflow/clipped nav labels at 390/768/1440 in four locales.
- 100% preserved shared URLs resolve or redirect without loops; 100% touched routes have one correct title; 0 hard-coded 404 strings.
- 100% Settings sections have stable direct-load URLs and correct parent behavior; 0 dead ends in unfiltered Discover/Groups/Friends empty states.
- 100% new locale keys/interpolations/plurals present in all four locales; 100% updated unit/E2E/contrast/touch suites pass; 0 changed CSP directives or initial theme storage writes.
- Theme matrix (legacy/missing/invalid/System OS/unavailable/storage failure) covered by passing tests; 0 `system` values emitted to root theme attributes.
- Hosting direct-load matrix passes on the target environment or remains explicitly unverified as a release blocker.

### Product Outcome Metrics (post-release; require separate future instrumentation provider decision)

No analytics package exists. Do not add one in Phase 3. If separately approved later, useful measures would include: new account first-room creation within 24h; registration step drop-off/completion and verification completion; Getting started link clicks (Discover people, Explore groups, optional Add status) and first-room rate; unfiltered Groups Create group -> created -> chat opened; Settings section direct loads/parent returns; 404 recovery action clicks; theme preference distribution and storage-failure frequency. These are future metrics only; baseline is not currently measurable. Until then, release checks and moderated journey usability checks are the measurement method. No metric for "profile completion" is defined because the product does not require full optional profile completion.

---

## 13. Risks and Mitigations (Program-Level)

| Risk | Impact | Mitigation |
|---|---|---|
| Selector-coupled tests (Settings tabs as buttons, theme switch, `settings$` route assumptions, old register URLs) | High false failures or weakened coverage | Migrate selectors to roles/links/URLs in the same workstream; keep contrast/touch cases; sequential shared-spec ownership; full rerun at WS7. |
| Shared `App.tsx`/locale/spec collisions in parallel work | Medium merge conflicts/locale drift | Enforce Section 8/9 sequence; only one owner at a time; locale parity after every merge; WS4 parallel only on non-overlapping scope. |
| `/profile/edit` captured by `/profile/:userId` or hosting not matching | High direct-load failure | Static route before dynamic + router-ranking tests; `/profile/*` host rewrite already exists; WS7 verifies built direct loads. |
| Mobile labels overflow or targets shrink at 390 across translations | High usability/a11y failure | Five-column grid + 12 px labels + localized short keys (French Feed `Fil`); no ellipsis/wrap/scroll; measured E2E in all locales; real-device safe-area check. |
| Getting started becomes nagging/completion score or shows during loading/error | Medium product/a11y harm | Exact Section 7A predicate and action rules; no storage/dismissal/profile scoring; hide on error/room/roomId; tests cover cache and status conditions. |
| Profile save overwrites newer fields or duplicate editors remain | High data loss/confusion | Single editor; latest profile refresh before next operation; page pending lock; read-only view; migrate inline tests; hash focus once; Account identity untouched. |
| Unverified users hit dead ends or bypass gates | High trust/security | Hide/disable editors and shortcuts with explanatory path; direct URL shows gate; no write calls; server auth remains final; tests for unverified/own-ID/public paths. |
| Group creation leaves rooms stale or Back lands wrong | Medium | Wait `loadRooms()` then push; fallback navigate on refresh failure; test room appearance and Back; Sidebar/Chat replace flow untouched. |
| Theme flash, CSP violation, storage write freezes System, listener leak | High UX/runtime failure | Synchronous module bootstrap before React, no inline scripts/CSP change, no boot write, resolved-only attrs, guarded storage/media, exact cleanup/StrictMode tests. |
| Title race between Helmet and usePageTitle, 404 canonical/indexing | Medium SEO/UX regression | One authority registry; shared NotFoundContent no title; no canonical on 404; test title after lazy load/locale/unread changes. |
| Hosting fallback missing or overbroad | High direct-load/SEO regression | Targeted Netlify and nginx rules; no catch-all; explicit `/register` static precedence; unknown URLs stay 404; real host-like verification or explicitly unverified release check. |
| Scope creep into backend/analytics/redesign | High schedule/risk | Section 3 exclusions and Section 10 decisions enforced; report conflicts; future instrumentation/backend work needs separate plan. |

---

## 14. Deferred / Out of Scope

- Backend endpoint/schema/auth/permission changes, onboarding persistence/fields, server-synced theme, cross-device onboarding state, email-change API changes.
- New analytics/telemetry provider, tags, A/B experiments, event schema, metrics dashboards.
- Activity Inbox, command palette, pin/mute/archive/mark-unread, new notification types/infrastructure, call dock.
- Large visual redesign, new theme system/tokens/high-contrast/custom themes, Phase 2 token or design-system migration, rounded visual restyle beyond reuse of existing recipes.
- Merging Friends into Discover (Option B), merging Feed into Chat, removing primary Feed.
- Feed content/ranking changes, chat message/composer/call redesign, broad virtualization, new group management features beyond reusing existing create/join/preview.
- Offline/draft persistence for registration/profile, unsaved-change prompts, new languages, localized authenticated app prefixes, full i18n audit/fixes outside touched UI.
- Global catch-all hosting rewrite or SSR/prerender architecture changes; new third-party test/a11y dependencies.
- Any changes to marketing/legal copy beyond replacing signup link targets and adding localized `/register` auth page copy.

---

## 15. Planning Artifact Confirmation

- This document is a planning artifact only. No application source, tests, translations, configuration, backend, token, design-system, `DESIGN.md`, `docs/TOKEN-CONTRACT.md` or audit files were modified; no implementation started; no tests were run.
- The only repository-external file written is `C:\Users\caiqu\.opencode\plan\PHASE-3-PLAN.md` (the allowed plan location). A temporary scratch copy created during editing was removed; no second plan document remains. Repository working tree remains unchanged.
- Implementation must begin only after switching out of Plan mode and should follow the execution order in Section 8. When implementation starts, re-check `git status`/`git diff` and existing repository work before editing.
