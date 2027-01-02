# Phase 4 - Conversation Control, Activity Inbox & Global Quick Switcher

**Status:** Revision 3 - canonical architecture; WS1, WS2 and WS3 implemented and reconciled (2027-01-01); WS4 plan documentarily revised 2027-01-02 (Stage 0 audit corrections applied; D7 **APPROVED**; D5 pending for deploy; D8 pending for G4; not implemented; Stage 0 re-review/approval pending before any implementation); WS5 gated
**Date:** 2026-12-29
**Canonical plan path:** `docs/design/PHASE-4-PLAN.md` (tracked in git; the only authoritative Phase 4 handoff)
**Local scratch path:** `.opencode/plan/PHASE-4-PLAN.md` is ignored by git and is not present or maintained; do not treat it as a handoff or mirror this file there.
**Scope:** Per-user conversation management, a persisted Activity Inbox with deep links, and a global Ctrl/Command+K Quick Switcher.
**Constraints:** Build on committed Phases 0-3 behavior plus committed WS1/WS2/WS3 through current validated HEAD `2907bce34733ed754a6e7c1395f2cfa5fb06f8ca`; preserve existing real-time, auth/authorization, i18n (`en`, `es`, `pt-BR`, `fr`), semantic tokens, light/dark contrast, WCAG 2.2 AA, 44 px targets and 1440/768/390 layouts. No new runtime dependency is required.

---

## Implementation Status (2027-01-01)

This block supersedes the earlier "not implemented" status and historical baseline notes while preserving Revision 3 contract content below. Detailed evidence lives in the workstream plans.

| Workstream | Status | Commits / evidence | Next gate |
|---|---|---|---|
| WS1 - conversation state/realtime foundation | **Implemented** | `09b6657`; `conversationPreferences`/`conversationRealtime`/`conversationMembership`/`conversationSmoke` server suites pass (4 files / 21 tests on 2027-01-01); no contract changes by later workstreams. | G1 complete (historical) |
| WS2 - Activity backend + message context | **Implemented** | `a357c69`, `0cea5aa`; reconciled in `PHASE-4-WS2-PLAN.md` Section K; all 8 WS2 server suites pass (8 files / 55 tests on 2027-01-01); server build passes. | G2 complete |
| WS3 - conversation UX + global notification bridge | **Implemented** | `2ada6f7`..`2907bce`; reconciled in `PHASE-4-WS3-PLAN.md` Section 20; targeted client suites (19 files / 300 tests) and full client suite (138 files / 1092 tests) pass, client typecheck/lint pass; `phase4-conversation.spec.ts` 13/13 E2E passed on rerun (one earlier run had a transient `E2E-CONV-6` failure; isolated rerun and full rerun passed); details in Section 17. | G3 complete |
| WS4 - Activity UI, deep links, hosting | **Planned next** | Detailed staged plan at `docs/design/PHASE-4-WS4-PLAN.md`, documentarily revised 2027-01-01 (explicit Provider↔Page contract, `activity:new` incremental + coalesced GET reconciliation, `activity:read`/POST read responses as read-state + invalidation never ordered count snapshots, stale/epoch/sequence guards, bounded anchored deep links without forward pagination) and 2027-01-02 (Stage 0 audit corrections: explicit tsconfig typecheck command, code/documentary baselines and absent type re-exports at baseline, Sidebar message search migration to canonical `?message=` URL plus legacy hash/sequenced scroll/focus/reduced-motion, AuthProvider `appKey`/async SocketProvider listener lifecycle tests, deterministic E2E baseline/delta isolation with `server/src/e2e/e2eServer.ts` unchanged without separate approval, expanded test matrix and D7 surface conditionals). D7 **APPROVED**; D5 pending for deploy; D8 pending for G4; not implemented; Stage 0 re-review/approval pending before implementation authorization. | G4 pending |
| WS5 - reduced Quick Switcher/search fix/copy | **Gated** | Not started; requires green G4, D8 approval and owner capacity; fallback if deferred is a separate recorded change. | G5 gated |

---

## Revision Log - Why the Original Plan Changed

Each correction below records the original issue, the revised decision, the reasoning, and the affected workstreams/tests. Correct content from the original plan is preserved; corrections are also reflected in the relevant sections below.

| # | Original issue found in code/plan review | Revised decision and reasoning | Affected workstreams / tests |
|---|---|---|---|
| R1 | Conversation state had no ordering token. REST responses and `conversation:*` socket events could arrive out of order and overwrite newer state. | Add a monotonic `revision` per `(userId, roomId)` to `ConversationPreference` and `ConversationStatePayload`; increment on every preference/read/unread/receipt state change; clients apply only newer revisions and refetch on gaps/reconnect. Drop the unused speculative second preference index. | WS1, WS3; revision/ordering/race tests |
| R2 | Read semantics were ambiguous: client `markRoomRead` is local-only, `read_messages` updates `readBy`/`lastReadAt`/`ReadLog` after 800 ms, and `POST /read` risked fighting it. Manual unread while a room is open across tabs was contradictory. | Preserve the existing debounced `read_messages` receipt/read-log flow in `ChatWindow` and `Room.lastReadAt` as the unread-count cursor. Add a shared read helper used by `POST /rooms/:id/read` and `read_messages`; both advance `lastReadAt` monotonically, clear `markedUnreadAt`, and emit `conversation:updated`. Server does not track which room is "open"; UI hides Mark unread for the active room in that tab. Concurrent read/unread is ordered by the server on `ConversationPreference` per Section 5.2.1: the last successfully committed preference write determines the effective `markedUnreadAt` and revision, regardless of which tab initiated it; a read clears the marker only when its preference phase commits after an unread. Cover cross-tab races explicitly. | WS1, WS3; read/unread/race and two-tab tests |
| R3 | Activity write reliability was overstated. The codebase uses standalone MongoDB (no replica set/transactions in production config, tests or E2E) and `messageHandler` currently fires push/mention work asynchronously. The plan claimed refetch recovered lost Activity writes. | Do not introduce transactions, replica-set requirements or an outbox in Phase 4. Record Activity as an awaited, idempotent, bounded-retry write after source persistence and before `activity:new`; on failure log without blocking the source operation and emit nothing. Refetch recovers missed socket events only, not failed writes; Activity is an explicitly best-effort derived inbox whose source of truth remains messages/friendships/rooms. Replace synthetic `group_added` event IDs with stable dedupe keys. | WS2; failure-isolation, dedupe/concurrency, reconnect-scope tests |
| R4 | Unread Activity count could differ from the authorized list because read-time authorization omitted inaccessible rows. TTL/cursor behavior was not explained. | Compute unread count over authorized unread items (same hydration/auth helper as list), never a raw count. Apply a 90-day logical cutoff so expired rows do not count before TTL deletes them; keyset cursor by `(createdAt, _id)` does not require the cursor row to still exist, so TTL does not break pagination. R12 bounds the scan and defines completeness. | WS2; authorization, logical-expiry, TTL, pagination tests |
| R5 | Critical notification gap: `useNotifications` is mounted only in `ChatPage`; non-Chat routes/tabs never mounted it. `conversation:message` was planned only for list state, so users outside Chat would get no toast/sound/browser fallback, while normal `message` events only reach joined rooms. | Move the single `useNotifications` mount to the authenticated shell (`AppLayout`/NotificationBridge) inside `RoomsProvider`. `conversation:message` becomes the minimal user-targeted message hint used by both rooms state and notifications; include `sender` summary, `preview`, `createdAt`, `mentionedUserIds`. Generic notification skips when the recipient is mentioned; existing `mention:new` remains the mention-specific toast/sound/browser path. Mute and existing per-device notification settings gate both. | WS1, WS3; global notification bridge, mute, mention dedupe tests/E2E |
| R6 | Missed-call detection was assumed reliable. `webrtcHandler` has no accepted state or ring timeout; reject, caller cancel, disconnect and callee disconnect all converge on `call:end`/`ended`; state is in-memory only. | Narrow `missed_call` to a server-observable transition: caller explicitly emits `call:end` while the call is still unaccepted (`acceptedAt == null`). Add `acceptedAt` set by `call:accept`. Do not log caller/callee disconnect grace, callee reject, accepted-then-ended calls, or server restarts. R13 adds the required observable connected-recipient offer. Document the limitation; no call-history model. | WS2; call lifecycle/classification tests |
| R7 | Quick Switcher reused `/messages/search`, which does not exclude `deletedFor`, system messages, or blocked direct rooms, and added public group search plus a new `?group=` preview deep link on Discover Groups. | Add a targeted visibility fix to existing global message search (exclude `type:system`, `deletedFor: user`, and blocked DMs). Remove public group search and the Discover `?group=` preview deep link from Quick Switcher; local conversations already include groups and Discover retains group discovery. Quick Switcher uses only local rooms/commands, `/users/search`, `/messages/search`; no new search API or second search architecture. Update marketing copy accordingly. | WS5 (plus WS3 provider consumption); search visibility tests, QS tests/E2E, copy parity |
| R8 | Leaving/removal only updated membership and room broadcasts; user sockets that had joined the room were not forced out, so a removed/left user could keep receiving room events until reload. | Add a small server helper to make a target user's sockets leave a room when they leave, are removed, delete a DM, or are removed with room deletion. Emit `conversation:removed` to that user's sockets and ensure existing room broadcasts no longer reach them. | WS1, WS2 cleanup calls; socket removal/authorization tests |
| R9 | Taxonomy rationale for `reply`, friend acceptance and group invitations was thin. | Keep `reply` as distinct when parent author is not already mentioned (one Activity per recipient; mention wins). Keep mentions group-only to match existing `triggerMentionNotifications` behavior. Do not add `friend_accepted` or group-invitation types: acceptance is a transient confirmation already covered by `friend:accepted` event/push and Friends list; no group-invite acceptance flow exists. | WS2; taxonomy/hook tests, owner decision D2 |
| R10 | Workstream/testing gaps: heavy integration only at WS4; `useNotifications` move and global search fix were missing; some tests assumed public groups or transactions. | Add early two-account realtime smoke after WS1 and before WS4; include NotificationBridge move in WS3; include search visibility fix and copy alignment in WS5; remove public-group/Discover tests; split automated vs manual verification. | WS1-WS5; Section 12 matrix |
| R11 | Read/unread state spans two standalone collections (`Room.lastReadAt` and `ConversationPreference.markedUnreadAt`/`revision`) without a transaction. The plan did not define update order, partial-failure state, concurrent read/unread/preference behavior, stale retries, or whether refetch repairs a partial write. | Define the explicit non-atomic protocol in Section 5.2.1: Room cursor advances first with a monotonic atomic update; preference marker clear + `$inc revision` is the second single-document atomic step. A failure after step 1 leaves only the cursor advanced, returns an error, emits no state event, and is repaired only by an idempotent read retry, not by refetch. Unread/PATCH are single-document targeted updates; concurrent reads/unreads serialize at the preference document; independent fields are preserved; explicit values are ordered by server arrival, not client intent. No automatic stale retries; full GET refetch reconciles authoritative snapshots at equal revision for cursor-only changes. Document guaranteed vs best-effort behavior explicitly. | WS1, WS3; partial-failure/concurrency/retry/refetch/stale-response tests |
| R12 | Authorized Activity unread count could scan the entire 90-day unread window and become expensive; no scan bound or overflow contract existed. | Count candidate unread documents within the logical retention cutoff (`createdAt >= now - 90 days`) via the unread index in batches, hydrate/authorize only projected references using the same helper as list, and cap at 500 candidate documents (plus one key-only lookahead for completeness). Complete results return exact count; capped results return a truthful lower bound plus `unreadCountComplete: false` on list/count/read responses and the `activity:read` socket payload (`activity:new` remains item-only without count/completeness). UI shows exact count or `${count}+`, never a silently clamped "exact" badge. Expired rows are excluded by query cutoff even before TTL deletes them; unauthorized rows are skipped. No counters, workers, or second source of truth. | WS2, WS4; count-cap/expiry/authorization/badge tests |
| R13 | R6 still classified a missed call when the recipient had no connected socket. `webrtcHandler` has no delivery acknowledgement and only emits `call:incoming` to sockets in `onlineUsers`; a caller cancelling an offline call is not a receivable missed call. | Narrow `missed_call` to an observable server-side offer: `call:incoming` was emitted to at least one currently connected callee socket at initiation (`incomingOffered: true` in memory), caller emits `call:end`, and `acceptedAt == null`. No client delivery ack, ring timeout, call history, or persistent state. Offline/no-socket cancellation creates no Activity; reject/accept/disconnect/restart still create none. Document that "offered" does not prove browser receipt/visibility. | WS2; online-offline call lifecycle tests/E2E |
| R14 | Best-effort Activity writes lacked minimum operational logging requirements for failure diagnosis, dedupe vs failure distinction, retry outcome, and sensitive-data exclusion. | Use existing Pino logger only with allowlisted structured fields: fixed event names, `activityType`, `source`, `sourceId`, attempt/outcome, safe `errorName`/`errorCode`. Log duplicate-key 11000 as deduped success (not error), retry warnings, recovery, and final failure with outcome. Never log message content/preview, names/emails, tokens/cookies/auth headers, request bodies, raw Mongo documents/error objects, or socket payloads. No new monitoring provider or infrastructure. | WS2; logger-output/privacy/duplicate/retry tests |
| R15 | Documentation authority was stale: the plan pointed to an ignored external `.opencode` path and claimed `docs/design/PHASE-4-PLAN.md` was ignored, while the tracked `docs/design` file actually exists in git at `35df349` and the `.opencode` copy is absent. | `docs/design/PHASE-4-PLAN.md` is the single tracked canonical handoff. Do not maintain a synchronized duplicate under ignored `.opencode`; contributors read/review the tracked file and its git history. Update baseline/checklist wording and remove stale external-path/ignored claims. | Documentation/readiness checklist only; no implementation impact |
| R16 | Activity `activity:read`/`POST /activity/read` counts were described as authoritative snapshots without proving chronological ordering. The real payloads have no monotonic revision, global sequence, watermark, or event ID; concurrent tabs/devices and cross-channel delivery can arrive out of order, and client request sequence only orders client requests. | Treat `activity:read` and `POST /activity/read` as monotonic read-state updates (`ids`/`through`) plus count invalidations; never apply their count/completeness as confirmed. Confirm count only from eligible `GET /activity/unread-count` or token-guarded `GET /activity` list snapshots under auth-generation, request-sequence, and safety-point invalidation-epoch guards; single-flight GET with at most one pending follow-up; discard invalidated/stale responses; failure stays `stale`; incomplete never promoted to exact; no local `+1`/`-1`; auth switch clears/ignores late state. Document that stronger ordering needs a separate future contract decision (no WS4 payload/API changes). | WS4; out-of-order/concurrency/coalescing/stale/auth tests; parent Sections 6.6, 8.2, 12.2 |
---

## 1. Executive Summary

Phase 4 adds the missing control layer around conversations: users triage a busy chat list, review directed events they may have missed, and jump anywhere from the keyboard. It does not add a feed, notification provider, call surface, search backend or design system.

**Selected direction: Option A, staged, with a reduced and independently shippable WS5.** Implement all three capabilities in this order:

1. **WS1 - Server conversation state + user-targeted realtime foundation:** durable per-user pin/mute/archive/marked-unread/read state with revisions, existing `Room.lastReadAt`/read receipts preserved, mute-aware push filtering, `conversation:*` user-targeted events (including minimal message hints for global notification/list state), socket room-leave on removal.
2. **WS2 - Persisted Activity Inbox server:** recipient-owned Activity for `mention`, `reply`, `friend_request`, `group_added`, `missed_call`; read-time authorization/hydration; dedupe/TTL; narrow missed-call rule; message-context endpoint.
3. **WS3 - Conversation management UX + global notification bridge:** row menu (pin, mute, mark unread, archive, leave/delete), Pinned/Recent/Archived organization, server-backed read/unread, move `useNotifications` to the authenticated shell, client mute handling, realtime revision-safe reconciliation.
4. **WS4 - Activity UI + deep links + hosting:** `/activity` page/provider/nav entries, cursor pagination/read state/live buffering, `/chat/:roomId?message=...` anchored history and fallback, Netlify/nginx noindex/fallback config.
5. **WS5 - Global Quick Switcher (gated, simplified):** authenticated-shell command palette opened by platform-correct Ctrl/Command+K using local conversations/commands, existing people search and existing message search; no public-group discovery or Discover preview deep link; targeted global message-search visibility fix; honest marketing copy.

**Why Option A still wins (and why Option B remains the fallback):** UX-01 (persisted Activity) and UX-05 (conversation control) are the core user value and account for most architectural cost. WS5 after removing public groups is now a smaller (~2-3 day) client-plus-small-search-fix increment that delivers the already-promised Quick Switcher and honest search copy. The WS4 gate remains an objective stop line: if WS4 checks or owner capacity are not green, ship WS1-WS4 plus the honest shortcut/copy fallback and defer WS5 without undoing earlier work.

**Resolved in this revision:**

- `ConversationPreference` stays a separate per-user collection; `Room.lastReadAt` and read receipts are preserved. Add `revision` for deterministic multi-tab ordering, not a second notification preference system. Read helpers use the explicit two-step standalone protocol in Section 5.2.1: cursor advances monotonically first; preference clear/revision is single-document second; partial failure is truthful, non-atomic, and repaired only by idempotent retry, not refetch.
- Activity is a derived, recipient-owned, best-effort inbox (no transactions/outbox): source collections remain authoritative; read-time authorization is mandatory; unread count counts only authorized items within the 90-day logical cutoff, bounded by a 500-candidate scan with an explicit completeness flag and no silent clamp; stable dedupe keys; TTL is a backstop.
- Activity write failures use existing structured Pino logging only (type/source/sourceId/attempt/outcome/error code), distinguish duplicate-key success from failure, log retry outcome, and never include content or secrets.
- Notification responsibilities are explicit: Activity (persisted, not interruptive), `conversation:message`/`mention:new` (in-app toast/sound/browser fallback, now global via shell bridge), Web Push (server filtered by room mute), existing per-device settings (localStorage, unchanged), email (auth only, untouched). Room mute suppresses interruptive channels, not unread counts or Activity.
- Missed call requires an observable server-side offer: `call:incoming` was emitted to at least one connected callee socket, caller explicitly ended the still-unaccepted call. Offline/no-socket cancellation, rejection, acceptance, disconnects, no-timeout, and restarts do not create Activity; no delivery ack or call history is added.
- Quick Switcher scope is conversations (including groups), people, messages and non-destructive commands. Public group discovery stays in Discover; no new `/discover/groups?group=` contract.
- Global message search gets a small visibility correction before Quick Switcher uses it: exclude system messages, `deletedFor` for caller, and blocked direct rooms.
- Removing/leaving a room makes that user's sockets leave the Socket.IO room, closing a real-time access leak.
- `docs/design/PHASE-4-PLAN.md` is the only tracked canonical handoff; no ignored `.opencode` mirror is maintained.
- D6 (archive/read consistency semantics and the standalone consistency boundary) was explicitly approved by the product owner on 2026-12-30; the approved WS3 interpretation is recorded in `docs/design/PHASE-4-WS3-PLAN.md` Sections 1.4 and 18.1.

---

## 2. Verified Current State (2026-12-30)

The current validated implementation baseline is `2907bce34733ed754a6e7c1395f2cfa5fb06f8ca` (WS1/WS2/WS3 committed); the WS4 documentary audit HEAD `663afe331c4d09c20532cd594a3c39496267c35a` differs from it only by `.gitignore` and `docs/design/PHASE-4-*.md`, so production source behavior is unchanged. `docs/design/PHASE-4-PLAN.md` is tracked, not ignored; ignored `.opencode/plan/PHASE-4-PLAN.md` is absent. Findings below come from current source code, not the audit alone.

| Area | Evidence in current code | Planning implication |
|---|---|---|
| Conversation model | `server/src/models/Room.ts` has `participants`, `admins`, `lastReadAt: Map<userId, Date>`, `lastMessageAt`, room-wide `pinnedMessages`. No per-user pin/mute/archive/unread state. | Keep `lastReadAt` as read cursor; separate `ConversationPreference` with revision; distinguish conversation pin from message pin. |
| Room list and unread | `server/src/services/room.ts#getRoomsWithMeta` aggregates unread/mention counts after each room's `lastReadAt`, excludes sender/system/deleted/deletedFor, hides blocked direct rooms, returns rooms sorted by `lastMessageAt`. `RoomsProvider` caches rooms/unread locally and `markRoomRead` is local-only. | Batch-load preferences in one query; return authoritative state; server-backed read/unread and reconciliation. |
| Existing read flow | `ChatWindow` waits 800 ms then emits `read_messages` for visible unread messages; `readHandler` sets `readBy`, `lastReadAt` and `ReadLog`, then emits `messages_read` to room. `ChatPage` clears local unread immediately on selection. Messages set sender's `lastReadAt` and `lastMessageAt` asynchronously. | Preserve the existing debounced `read_messages` receipts/logs flow in `ChatWindow`; add shared monotonic read helper + `POST /read` for manual unread/open cases; don't claim read_messages can clear a manual-unread marker. |
| Membership actions | `leaveGroupRoom` handles creator succession/admin requirement; `removeMemberFromRoom`; `deleteRoomService` removes DM membership or deletes room/messages; account deletion removes user messages/DMs/rooms and groups membership. | Reuse endpoints; add preference/Activity cleanup and force user sockets out of room on leave/removal/delete. |
| Activity sources | Mentions emit `mention:new` + push only for groups; friendship emits `friend:request`/`friend:accepted`/`friend:removed` and push; `addMemberToRoom` updates Room + system message + `room_updated`; calls are in-memory in `webrtcHandler` with `call:incoming/accepted/rejected/ended`, no accepted state/ring timeout, no client delivery acknowledgement, 7 s disconnect grace. `call:incoming` is emitted only to socket IDs currently in `onlineUsers` for the callee. | Persist only selected directed events after source persistence. Narrow missed call to an offered incoming event (at least one connected callee socket) plus caller cancel before accept; no invite model; no call history or delivery ack. |
| Realtime delivery gap | `connectionHandler` joins a room only when the client emits `join`; `useChatSocket` does that only for the open room. Ordinary `message` is emitted with `io.to(roomId)`, so non-open rooms/pages do not receive it. `mention:new`/friend events use user socket IDs (`utils/socket.ts#emitToUser`, onlineUsers map). | Add lightweight user-targeted `conversation:*`/`activity:*` events; do not rely on room joins for list/Activity. Keep active room join for full messages/typing/receipts. |
| Notification architecture | `useNotifications` is mounted only in `ChatPage`; listens to `message`/`mention:new`; sound/browser/title prefs are device-local localStorage (`utils/notificationPrefs.ts`). Web Push subscriptions are per user; `triggerPushForRoom`/`triggerMentionNotifications`/friend flows call `sendLocalizedPush` with no room mute filter. Email exists only for account verification/email change, not chat. | Move `useNotifications` to the authenticated shell so non-Chat pages receive global `conversation:message`/`mention:new`. Keep per-device settings and email untouched; add server push filter for muted rooms; no second notification preference system. |
| Search assets | Existing authenticated endpoints: `GET /api/messages/search?q=&limit=` (global message search), `GET /api/users/search?q=&limit=` (min 3, no `@`, `searchLimiter` + `searchUserLimiter` 30/min), `GET /api/rooms/public?q=&sort=&limit=` (public groups, not already member, `searchUserLimiter`), `GET /api/rooms`, `POST /api/rooms/direct`. `/messages/search` matches any participant room and does not exclude `deletedFor`, system messages or blocked DMs. | Quick Switcher uses local rooms/commands + `/users/search` + `/messages/search` only. Add targeted visibility filters to `/messages/search`. Remove public-group search/preview deep link from Quick Switcher. No unified search endpoint. |
| Shortcut and copy | `Sidebar.tsx` has its own document keydown listener for meta/ctrl+k that only focuses sidebar message search; hard-coded `⌘K`; only works when Chat mounted. Marketing `home.json`/`features.json` promise "Smart search" and "quick commands". | Remove Sidebar listener/keycap; add single authenticated-shell Quick Switcher and platform helper; update copy in all four locales to delivered behavior. |
| Navigation and IA | `navigation.ts` has five primary destinations + Settings utility; `AppRail` renders nav and utility Settings/Logout; below `lg` own Profile has Settings link (`ProfileSidebar`); `AppLayout` mounts `RoomsProvider`/`FriendsProvider`/BottomNav. | Preserve five primary destinations; add Activity utility entry (rail, Chat header/sidebar, own-Profile utility) and global providers; no sixth bottom-nav item. |
| Primitives | `Modal` + `useModalDialog` register with `modalManager` (focus trap, inert background, Escape stack, focus return, scroll lock). `DropdownMenu`, `Dialog`, `ConfirmDialog`, `ToastProvider` exist. `modalManager` has no `hasOpenModal()` check yet. | Reuse managed primitives; add only read-only `hasOpenModal()` guard for Quick Switcher. Do not redesign primitives/tokens. |
| Message history/deep links | Sidebar message search fills ephemeral `highlightMessageId` via `onSelectRoom(roomId, messageId)`; `ChatPage` reads only `useParams().roomId` (no URL query). `ChatWindow` accepts `highlightMessageId`, writes a legacy `#message-<id>` hash via `history.replaceState`, and loads older via `before`/`beforeId` only. `MessageList` virtualizes rows, scrolls to bottom on initial load via `requestAnimationFrame`, calls `scrollToIndex` to the highlighted row without explicit focus, and uses unconditional smooth scrolling without `prefers-reduced-motion`. | Add canonical `/chat/:roomId?message=:messageId` + `GET /api/messages/:roomId/context`; migrate Sidebar search to the query (no parallel highlight path); clear query/legacy hash on Jump to latest; sequence scroll/focus with reduced-motion support; keep latest pagination untouched outside anchored mode. |
| Hosting/SEO | Phase 3 added explicit SPA fallback/noindex for private routes in `netlify.toml` and `nginx.conf`, with `hostingConfig.test.ts` and `verify-seo.mjs` private-route fixtures. | Add `/activity` to both configs and guard/verify fixtures; no public/prerender route. |
| Tests/infra | Vitest/RTL/supertest/Socket.IO tests, Playwright two-context E2E with `server/src/e2e/e2eServer.ts` (one shared MongoMemoryServer, fixed seeded accounts, no reset between specs; `phase4-conversation.spec.ts` leaves Activity rows for Xena). MongoDB is standalone (no replica set/transactions). Phase 3 baseline recorded 126 files / 873 tests and Playwright 53/53. | Extend existing infrastructure; no transaction tests; WS4 E2E uses baseline/delta/cleanup without automatic `e2eServer.ts` changes (fixture change needs separate owner approval); add early two-account smoke and automated vs manual matrix. |
---

## 3. Goals and Scope Guardrails

### Goals

1. Give every conversation durable per-user state: pinned, muted, archived, marked unread and read, synchronized across devices and isolated from other members.
2. Make mute effective on interruptive channels (push, toast, sound, browser notification) while preserving message delivery, unread counts and reviewable Activity.
3. Give users a persisted, secure, paginated Activity Inbox for directed events with accurate per-event read state, authorized unread count and reconnect recovery.
4. Make every Activity target deep-link reliably, including messages older than the initially loaded page, with a safe fallback when the resource is gone.
5. Provide a global authenticated-app Quick Switcher for conversations, people, messages and app commands using existing search assets, with platform-correct shortcut labeling and honest copy.
6. Deliver all surfaces across 1440/768/390, four locales, light/dark themes, keyboard and screen-reader use, without adding design tokens, dependencies, analytics or backend providers.

### Non-Goals / Explicit Exclusions

Unless a critical dependency is proven and approved, Phase 4 excludes:

- In-call chat, minimized call dock/PiP, audio-device selection, new call UI/visualizer, live latency strip.
- Call history, persistent WebRTC call state, ring timeouts, missed calls caused by disconnect/timeout/crash, or reopening call controls from Activity.
- Group invitation acceptance/decline, invite links, or changing direct member-add to an invite flow; no friend-acceptance or group-invite Activity type.
- Generic message Activity, reactions, admin/system notices, self-joins and feed/social notifications.
- A new notification provider, email templates, service-worker overhaul, notification scheduling/digests, or new global notification preference storage.
- New feed/social graph, unified search backend/endpoint, search ML/suggestions, saved searches, or public-group search/preview inside Quick Switcher.
- Broad Chat composer/message-bubble redesign, unread divider, full Chat visual redesign, or 768 split-layout re-architecture.
- Broad design-token/system migration, new icon library, modal/dropdown rewrite, or replacing `DropdownMenu`/`Modal`.
- MongoDB transactions, replica-set requirements or outbox infrastructure; Activity remains best-effort derived data.
- Analytics/telemetry infrastructure, experiment flags or conversion tracking.
- Unrelated refactors, renaming `/rooms` to `/conversations`, or migrating existing `lastReadAt`/read receipts.

If implementation finds an unlisted conflict, stop and report it rather than broadening scope.

---

## 4. Option Evaluation and Recommendation

### Option A - Integrated communication control layer (selected, staged)

Deliver conversation management, Activity Inbox and a **simplified global Quick Switcher** in the WS1-WS5 order, with WS4 as the release gate. Freeze contracts at WS1; WS2 and WS3 run in parallel; WS4 ships Option B at its gate; WS5 starts only if approved.

**User value:** completes the triage loop: control a noisy conversation, review directed events, jump directly to conversations/people/messages from anywhere, and make "Smart search" truthful.

**Architectural cost after review:** high but concentrated in WS1/WS2 (realtime targeting, notifications bridge, authorization/hydration, missed-call narrowing, cleanup/socket-leave). WS5 is now small because public-group discovery and Discover preview routing were cut; it needs only local state, two existing search endpoints, a targeted global-search visibility fix, a managed modal and shortcut helper. Quick Switcher does not need a new backend model or endpoint.

### Option B - Conversation management + Activity first; defer Quick Switcher

Ship WS1-WS4 and replace the Sidebar shortcut/copy with honest message-search wording.

**Advantages:** removes the last client/search touchpoint and its accessibility/rate-limit surface; Option B is shippable earlier.

**Cost:** leaves UX-02 and the compact "Smart search" promise unresolved; saves only about **2-3 person-days** now that WS5 excludes public groups. All hard server work and the WS4 gate remain identical.

### Option C - Copy-only shortcut fix or local-only preference toggles (rejected)

Relabeling `⌘K` and adding client-only pin/mute/archive would not survive devices, would not stop push, and would leave Activity absent. It does not satisfy control or reliability goals.

| Criterion | A (selected, staged) | B (fallback) |
|---|---|---|
| Addresses UX-01 Activity Inbox | Yes | Yes |
| Addresses UX-05 conversation control | Yes | Yes |
| Addresses UX-02 and marketing mismatch | Yes, full reduced-scope palette | Only honest shortcut/copy fix |
| New server persistence | 2 small collections + visibility fix in existing message search | Same 2 collections; no search/QS client work |
| New backend endpoint surface | Preferences/read + Activity + message context | Same minus Quick Switcher client (no endpoint difference) |
| Main architectural risk | Activity authorization/reliability + global notification bridge | Same |
| Incremental Quick Switcher value | High for keyboard users; conversations/people/messages/commands | Deferred |
| Release flexibility | WS4 is shippable stop line; WS5 independent | Already stops there |
| Estimate | 17-23 person-days | 15-20 person-days |

**Decision:** Option A, with WS5 gated after WS4 verification. If the WS4 gate is not green or D1/D8 are unresolved, ship WS1-WS4 plus the honest shortcut/copy fallback and record WS5 as deferred rather than rushing it.
---

## 5. Data Model, Indexes, Ownership and Retention

### 5.1 `ConversationPreference` (new collection)

One document represents one user's private relationship with one conversation. It never contains another member's state and does not replace read receipts.

| Field | Type | Rules |
|---|---|---|
| `userId` | ObjectId ref `User` | Required; always derived from auth; never accepted from request body/query. |
| `roomId` | ObjectId ref `Room` | Required; mutations require current membership. |
| `pinnedAt` | Date or null | Non-null means pinned; set only on false->true; repeated pin preserves original time; unpin clears. |
| `mutedAt` | Date or null | Non-null means indefinite mute in v1; repeated mute preserves timestamp; unmute clears. |
| `archivedAt` | Date or null | Non-null means archived; archive preserves `pinnedAt`; archived view does not render pinned grouping. New messages do not auto-unarchive. |
| `markedUnreadAt` | Date or null | Non-null means manually marked unread; cleared by any accepted read action/receipt. Independent of `Room.lastReadAt`. |
| `revision` | Number (integer, default 0) | Monotonic per `(userId, roomId)` preference-state revision. Incremented atomically in the same single-document update as each preference/marker mutation and each successful read helper preference phase (Section 5.2.1). It is the revision authority for emitted `ConversationStatePayload`; a partial failed cursor update can exist without a revision bump and is reconciled through refetch/retry, never treated as a successful state event. |
| `createdAt`, `updatedAt` | Date | Mongoose timestamps. |

**Indexes:**

- Unique `{ userId: 1, roomId: 1 }` - ownership boundary, idempotent upserts, batch lookup by `roomId: { $in: roomIds }`. No second speculative index: the server does not sort preferences and the client sorts merged room data.
- Single-document mutations use `findOneAndUpdate` with targeted `$set` (never replace the whole preference document), upsert/defaults, and `$inc: { revision: 1 }` in the same atomic write; a duplicate-key race on first creation is retried once. Read/unread and `read_messages` preference phases increment revision even if all preference booleans remain false. See Section 5.2.1 for the non-transactional read protocol.

**Ownership and cleanup:**

- Every query includes `userId = req.user._id`; a member can never read or mutate another member's preference.
- No TTL: preferences last while membership lasts. Delete preferences when a user leaves a group, is removed, deletes a DM, is removed by account deletion, or when a room is permanently deleted. Rejoining starts clean.
- Leaving/removal/DM/room deletion must also call the socket-leave helper so that user's sockets stop receiving room events immediately (R8).
- `Room.lastReadAt` remains the read cursor; `getRoomsWithMeta` computes actual message unread/mention counts unchanged. Effective unread UI = `unreadCount > 0 || mentionUnreadCount > 0 || preferences.markedUnread`.

### 5.2 Read and unread state transitions

- **Authoritative sources:** `Room.lastReadAt` determines message unread/mention counts; `Message.readBy` + `ReadLog` remain per-message read receipts; `ConversationPreference.markedUnreadAt` only adds a manual-unread marker. No data backfill.
- **Shared read helper:** both `read_messages` and `POST /rooms/:id/read` call one service helper implementing Section 5.2.1: advance `Room.lastReadAt.<userId>` monotonically first, then clear `markedUnreadAt` and increment preference `revision` in one single-document update; return/emit authoritative `ConversationStatePayload` only after both succeed.
- **`read_messages`:** existing debounced emission and receipt ownership remain in `ChatWindow`; WS3 preserves that flow without duplicating or relocating it. It keeps marking message IDs read, respects room participant and message-in-room constraints, persists `readBy`/`ReadLog`, then calls the shared helper; only after helper success emits `messages_read` to room and `conversation:updated` to that user's sockets. If the helper fails, receipts remain persisted, no success events are emitted, and refetch/retry/receipt reconciles truthfully. This is the receipt path for visible messages.
- **`POST /rooms/:id/read`:** used on room activation (deduped once per activation) and when there is manual unread/no unread message to trigger `read_messages`; it uses the shared helper and does not write per-message `readBy`/`ReadLog`. Partial cursor-only failure persists no marker/revision change and is completed only by retry/receipt.
- **Mark unread:** `POST /rooms/:id/unread` atomically sets `markedUnreadAt` if null, preserves `lastReadAt` and actual counts, increments revision, and emits `conversation:updated`. The active-room UI hides this action. The server does not track open rooms across tabs/devices; concurrent read/unread is ordered by preference-document commits (Section 5.2.1): a read clears the marker only when its preference phase commits after the unread; otherwise the unread remains with the advanced cursor. No server-side active-room presence or automatic stale retry is added.
- **Ordering:** clients track the highest applied `revision` per room. REST mutation responses and `conversation:updated` use full state; lower/equal mutation revisions are ignored as stale. A revision gap or reconnect/focus triggers `GET /api/rooms` refetch. A full GET snapshot is reconciled per Section 5.2.1 (including equal-revision derived-count snapshots after a cursor-only partial read). `conversation:message` is a delta ordered by message `createdAt`/`_id` and deduped by `messageId`; it never overwrites preference state.

#### 5.2.1 Standalone consistency protocol (guaranteed vs best-effort)

No transaction is available or added, so `Room.lastReadAt` and `ConversationPreference` cannot commit atomically. `ConversationPreference` is the linearization point for per-user preference/marker changes and the `revision` authority; `Room.lastReadAt.<userId>` is a separate monotonic read cursor. A successful read response or `conversation:updated` event is emitted only after both steps succeed.

**Read helper update order (`POST /rooms/:id/read` and preference phase of `read_messages`):**

1. **Room cursor first, atomically:** update only `Room.lastReadAt.<userId>` with a server timestamp using a monotonic compare-and-set/`$max`-style single-document update (never move backward; concurrent receipts/reads keep the maximum). If this phase fails, make no preference change, return the existing error envelope (database failure; no success response), emit nothing, and log safely.
2. **ConversationPreference second, atomically:** one `findOneAndUpdate` on `(userId, roomId)` (upsert with duplicate-key retry once) that sets `markedUnreadAt: null` and `$inc: { revision: 1 }` in the same document update. Only after this succeeds does the helper compute/return authoritative state and emit `conversation:updated`.

`POST /rooms/:id/unread` and `PATCH /rooms/:id/preferences` touch only the preference document (targeted `$set` + `$inc revision`), so each is atomic in MongoDB without cross-document coordination. `read_messages` persists its `readBy`/`ReadLog` receipt data before calling the helper; if the helper fails, persisted receipts are not rolled back, no `messages_read`/`conversation:updated` is emitted for the failed helper, and the next refetch/receipt/retry reconciles. All failures use existing error/logging conventions without exposing internals.

| Case | Guaranteed contract | Not guaranteed / explicit recovery |
|---|---|---|
| Both read phases succeed | Cursor advanced monotonically, marker cleared, revision incremented, response/event reflects committed state. | No multi-document all-or-nothing guarantee if the process fails after both writes but before response/event; refetch shows committed state, retry is idempotent. |
| Failure before/at Room cursor write | No cursor, marker, or revision change; error response; no event. | Nothing to recover beyond retry. |
| Failure at preference step after cursor advanced | Cursor advance persists; marker/revision are unchanged; error response and no `conversation:updated`. Refetch reports this truthful partial state (new message counts + possibly existing manual marker). | **Refetch never repairs a write.** Only an explicit idempotent read retry/receipt completes step 2 (monotonic cursor no-op then clear marker + revision bump). Until then tabs may differ until refetch; no rollback of cursor. |
| Concurrent reads / receipts | Monotonic cursor remains the maximum; preference revision increments per successful preference phase; final marker is cleared. | Individual response order may vary; clients apply only newer revisions, full GET reconciles counts. |
| Concurrent read and mark-unread | Both single-document preference updates serialize on the preference document; whichever commits last owns `markedUnreadAt` and the highest revision. If unread commits last, marker stays true with the read-advanced cursor; if read preference phase commits last, marker clears and revision is higher. | Reads do not lock out later unread; cursor can already be advanced when unread commits. No mixed state where an older revision overwrites a newer marker. |
| Concurrent preference mutations (pin/mute/archive) and read | Targeted `$set` updates preserve unrelated fields; `$inc revision` is atomic per write; concurrent different fields all survive. Responses arrive with distinct revisions; lower revisions are ignored by clients. | Same-field concurrent updates from different tabs are last-server-arrival wins; no field-level merge beyond last write. |
| Explicit-value retry / stale request | Server linearizes commands by arrival/completion of their single-document writes; requests carry no `expectedRevision`/client timestamp. An explicit-valued retry is a new command and can overwrite the same field again; a read retry can clear a manual unread that arrived earlier. | Cannot recover overwritten user intent after a stale request/retry reaches the server; clients serialize per room in one tab, do **not** auto-retry failed mutations/reads in the background, and treat user reissue/next activation/receipt as a new command. Cross-tab intent conflicts are reconciled to server truth, not merged. |
| Full `GET /api/rooms` refetch | Read-only authoritative snapshot; per room, apply snapshot if its `revision >=` highest applied revision. Equal revision may update derived `unreadCount`/`mentionUnreadCount` because a cursor-only partial failure can change counts without a preference revision bump. Lower-revision snapshots do not overwrite newer socket/mutation state (ignore and schedule a fresh refetch). | Refetch cannot guarantee repair of partial cursor/preference state, cannot reconstruct intent, and cannot resurrect a failed Activity write. Request sequence guards discard older in-flight responses. |

**Explicit guarantee boundary:** Mongo single-document atomicity, monotonic `lastReadAt`, atomic revision increments, revision-ordered client application, and no backwards cursor writes are guaranteed. Cross-document all-or-nothing commit, automatic stale-request rejection, automatic background retry, and refetch-based write repair are **not** guaranteed. Partial read failure is visible, truthful, and retry-repairable; it is not silently presented as a successful read.

### 5.3 `Activity` (new collection)

One document per directed event per recipient. Events are immutable except `readAt`; display data resolves from current sources at read time.

| Field | Type | Rules |
|---|---|---|
| `recipient` | ObjectId ref `User` | Required owner; every read/count/update filters by authenticated user. |
| `actor` | ObjectId ref `User` | Required user whose action caused the event. |
| `type` | Enum | `mention`, `reply`, `friend_request`, `group_added`, `missed_call`. |
| `room` | ObjectId ref `Room` or null | Required for mention/reply/group_added/missed_call; null for friend_request. |
| `message` | ObjectId ref `Message` or null | Required for mention/reply. |
| `friendship` | ObjectId ref `Friendship` or null | Required for friend_request. |
| `callType` | `audio` or `video` or null | Set only for missed_call. |
| `dedupeKey` | String, max 160 | Logical source identity, unique per recipient. |
| `readAt` | Date or null | Non-null means read; only recipient can change. |
| `createdAt`, `updatedAt` | Date | `createdAt` is event time/TTL basis. |

**Dedupe keys and source rules:**

| Type | Source moment | Recipient(s) | Dedupe key |
|---|---|---|---|
| `mention` | Group message/reply persisted with mentions | Each mentioned group member except sender and blocked relationships (match existing mention recipients) | `mention:<messageId>` |
| `reply` | Reply persisted; parent author exists | Parent author if not sender, not mentioned in that reply, and not blocked | `reply:<messageId>` |
| `friend_request` | Friendship request actually created (`created === true` in `sendFriendRequest`) | Request recipient | `friend_request:<friendshipId>` |
| `group_added` | `addMemberToRoom` succeeds for a newly added member (not public self-join) | Added member | `group_added:<roomId>:<userId>` (stable across retries/concurrency; one visible item per room/member while row exists; re-add inside TTL does not create a duplicate) |
| `missed_call` | Caller explicitly emits `call:end` while call is unaccepted (`acceptedAt == null`) **and** `call:incoming` was emitted to at least one connected callee socket (`incomingOffered == true`) | Callee | `missed_call:<callId>` |

**Taxonomy rationale:**

- `mention` only applies to group rooms, matching current `triggerMentionNotifications` which returns early for direct rooms.
- `reply` is distinct from `mention`: being replied to is meaningful without an `@` token and has its own copy/target. If the reply also mentions the parent author, only `mention` is created for that recipient; one item per recipient per message.
- `friend_request` is persisted; `friend_accepted` is not (existing `friend:accepted` event/push plus Friends list covers the transient confirmation). `group_added` is labelled "added you" because no group-invite acceptance flow exists.
- No direct-message/generic message/reaction/edit/delete/pin/admin/system/self-join Activity; those remain conversation unread/presence or transient room events.

**Indexes:**

- Unique `{ recipient: 1, dedupeKey: 1 }` - idempotent retries/duplicate hook protection.
- `{ recipient: 1, createdAt: -1, _id: -1 }` - keyset pagination.
- `{ recipient: 1, readAt: 1, createdAt: -1 }` - unread candidates/count within `createdAt` cutoff.
- `{ createdAt: 1 }` with TTL `expireAfterSeconds: 90 * 24 * 60 * 60` - physical deletion backstop. **Logical retention cutoff** is `createdAt >= now - 90 days`, applied to list, unread count, and cursors even if the TTL monitor has not deleted an expired document; read-time auth remains primary for dropped access.

**Consistency/reliability (no transactions/outbox):**

- Current MongoDB deployment/tests are standalone; transactions are unavailable without infrastructure change. Do not add replica set or outbox. Source write happens first (Message/Friendship/Room/system event), then Activity is recorded with awaited idempotent upsert (create; duplicate key 11000 => fetch existing/treated as success) with at most one bounded retry on transient error. Emit `activity:new` only when a new row was newly created; never block the source operation's success/ack.
- Activity is best-effort derived history. Reconnect/list refetch recovers **missed socket events**, not a failed Activity write. This limitation is explicit; source collections remain authoritative. Tests simulate Activity write failure and assert message still succeeds, no `activity:new`, and no false refetch claim.
- Duplicate hook calls/concurrent requests rely on unique `(recipient, dedupeKey)`; `group_added` uses stable room/member key rather than a per-request random event ID. Missed-call callId is unique in-memory for its lifecycle; `call:end` removes the call so repeated end is a no-op. `ActiveCall` holds `acceptedAt: Date | null` and `incomingOffered: boolean` in memory only; set `incomingOffered = true` only when `getUserSocketIds(calleeId)` is non-empty and `call:incoming` was emitted to at least one of those currently connected sockets. No delivery acknowledgement is added; "offered" does not prove browser receipt/visibility. Caller `call:end` before `acceptedAt` with `incomingOffered=false`/offline creates no Activity; reject, accept, disconnect, timeout (none), restart, and non-caller cancellation create none.

**Minimum Activity write observability (existing Pino only, no new provider/infrastructure):**

- Use a small Activity service logger child (or equivalent fixed context) with structured allowlisted fields only: fixed event name, `activityType`, `source` (`mention_message`, `reply_message`, `friend_request`, `group_added`, `missed_call`), `sourceId` (message/friendship/room/call ID as applicable), `attempt`/`attempts`, `maxAttempts: 2`, `retryOutcome`, `errorName`, and numeric/string `errorCode`. Never log message content/preview, mentions, names/emails, JWT/cookies/auth headers, request/socket payloads, raw Mongo documents, or raw error objects/stacks that may embed data.
- Distinguish outcomes: duplicate-key `11000` is idempotent dedupe success (debug/info `activity_write_duplicate`, `outcome: "deduped"`, never error and no duplicate `activity:new`); retryable first failure logs `warn` `activity_write_retry` with `attempt: 1`, `maxAttempts: 2`, safe error identity; successful retry logs `info` `activity_write_recovered` with `attempts: 2`, `retryOutcome: "succeeded"`; final failure logs `error` `activity_write_failed` with `attempts: 2` (or `1` with `retryOutcome: "non_retryable"`), `retryOutcome: "failed"`/`"non_retryable"`, safe error identity. Hydration/emit failure after a successful write logs separately with type/source/sourceId and no content so it is not misreported as a persistence failure.

**Unread-count algorithm and query bounds:**

- `GET /api/activity`, `GET /api/activity/unread-count`, `POST /api/activity/read` response counts, and `activity:read` use one authorization-aware count helper. It queries unread candidates `{ recipient, readAt: null, createdAt: { $gte: now - 90 days } }` using `{ recipient, readAt, createdAt }`, sorted/keyset in batches of 100, with projection limited to `_id`, `type`, reference IDs, and `createdAt` (no content/preview). Each batch resolves referenced Message/Room/Friendship/block state via `$in` lookups and applies the same Section 5.3 authorization predicates as list hydration.
- Hard cap: at most 500 candidate documents are hydrated/authorized per count request, with at most one key-only lookahead (501st `_id`) to detect truncation. Maximum scans: count = 500 candidates + one lookahead; list page additionally scans at most its documented three batches of page-size rows. Memory is O(batch + page). Expected cost is O(C) indexed candidates and O(C) batched reference lookups for C ≤ 500; typical small counts stop at exhaustion.
- If exhausted, return exact `unreadCount` with `unreadCountComplete: true`. If truncated, return the number of authorized unread candidates found (guaranteed lower bound) plus `unreadCountComplete: false`; never clamp to 500 and call it exact. Unauthorized/deleted/blocked/removed references are skipped by the shared predicates and do not count; expired rows older than the 90-day cutoff do not count even before TTL deletes them. If an item becomes accessible again before expiry, it legitimately counts on a later request (no cached counter). No denormalized counters, workers, or second source of truth. Activity read/count payloads have no per-user revision, global sequence, or watermark; client-side ordering/concurrency policy and its limits are defined in Section 8.2 and `PHASE-4-WS4-PLAN.md` Sections 3.2.2-3.2.3.

**Read-time authorization and hydration:**

- Store references only, never message content or name snapshots. On list/unread-count/`activity:new` hydration, batch-resolve current sources and omit invalid rows:
  - mention/reply: message exists, `deleted !== true`, `deletedFor` excludes recipient, room exists and contains recipient, direct room not blocked between participants; preview from current message truncated to 140 chars only after passing.
  - friend_request: friendship exists with matching requester/recipient; if pending and recipient is current recipient target `/friends?tab=incoming`, otherwise `/friends`; block hides it.
  - group_added: room exists, is group, contains recipient.
  - missed_call: room exists, is direct, contains recipient, direct room not blocked.
- Unread count is computed over **authorized unread items** within the 90-day logical cutoff via the bounded helper above, never a raw count of all `readAt: null` rows. When a room is removed/left or a reference becomes inaccessible, items disappear from list and count immediately even before cleanup/TTL. If a row becomes accessible again before expiry, still-valid unread rows may reappear; acceptable and auth-correct. Truncation reports `unreadCountComplete: false` with a lower-bound count; callers/UI never present it as exact.
- Cursor pagination over raw descending rows scans up to three batches to fill a page; unauthorized/expired rows are skipped, cursor is after last scanned row, and TTL deletion does not break cursor semantics because keyset queries only compare `(createdAt, _id)`. A cursor referencing an expired/deleted row still works because it is a value predicate, not a lookup.
- Best-effort cleanup on account deletion (recipient-owned and actor-owned), room permanent deletion, and group/DM removal (`recipient/actor` + room where appropriate). TTL remains physical backstop; logical cutoff and read-time auth do not depend on TTL timing.

### 5.4 Existing collections and shared types

- `Room`, `Message`, `Friendship`, `User`, `PushSubscription`: no required schema migration. Active call state adds `acceptedAt` and `incomingOffered` in memory only. Optional read helper may update existing lastReadAt map key safely; no data migration. No Activity counter or cursor-duplication fields are added.
- `shared/types.ts` adds `ConversationPreferencesPayload`, `ConversationStatePayload` (with `revision`), `ConversationMessageEvent`, `ActivityType`, `ActivityTargetPayload`, `ActivityItemPayload`, `ActivityPagePayload`, `MessageContextPayload`. `RoomPayload` gains optional `preferences?: ConversationPreferencesPayload`; client normalizes missing preferences to all-false/revision 0.
- No backfill; indexes created through existing Mongoose index deployment; verify unique/TTL indexes in target DB and tests.
---

## 6. REST and Socket.IO Contracts

All endpoints are under `/api`, require existing `auth`, validate params/query/body with Zod, use existing `handleError`/error envelope, and derive identity only from `req.user`. New conversation/Activity mutations are REST commands. Existing message/read-receipt socket mutations remain unchanged for Phase 4 compatibility. Socket.IO is server-to-client for the new state/events; no new client-to-server events are introduced except existing `read_messages`/message events.

### 6.1 Shared payloads

```ts
interface ConversationPreferencesPayload {
  pinned: boolean;
  muted: boolean;
  archived: boolean;
  markedUnread: boolean;
}

interface ConversationStatePayload {
  roomId: string;
  preferences: ConversationPreferencesPayload;
  unreadCount: number;
  mentionUnreadCount: number;
  revision: number;
}

interface ConversationMessageEvent {
  roomId: string;
  messageId: string;
  sender: { _id: string; name: string; avatar: string };
  preview: string;                 // truncated server-side to 100 chars
  createdAt: string;
  mentionedUserIds: string[];      // IDs from persisted message.mentions; client checks own ID
}

type ActivityType = "mention" | "reply" | "friend_request" | "group_added" | "missed_call";

type ActivityTargetPayload =
  | { kind: "message"; roomId: string; messageId: string }
  | { kind: "room"; roomId: string }
  | { kind: "friends"; tab: "incoming" | null };

interface ActivityItemPayload {
  id: string;
  type: ActivityType;
  createdAt: string;
  readAt: string | null;
  actor: PublicUserPayload | null;
  room: { id: string; type: "group" | "direct"; name: string; avatar: string; otherUser?: PublicUserPayload | null } | null;
  preview?: string;
  callType?: "audio" | "video";
  target: ActivityTargetPayload;
}

interface ActivityUnreadCountPayload {
  unreadCount: number;             // exact when complete; guaranteed lower bound when false
  unreadCountComplete: boolean;    // false when the bounded candidate scan was truncated
}

interface ActivityPagePayload extends ActivityUnreadCountPayload {
  items: ActivityItemPayload[];
  nextCursor: string | null;
}
```

Server responses carry structured enums/references, never localized prose. Direct-room display names resolve from `otherUser`; group names/avatars from current Room. No Activity content snapshots.

### 6.2 Conversation state and management endpoints

| Method and path | Request | Success | Rules and effects |
|---|---|---|---|
| `GET /api/rooms` (existing) | None | `Room[]` including `preferences` and existing counts | Batch preference lookup (`userId`, `roomId $in`) no N+1; include archived rooms; base order unchanged; client groups/sorts. |
| `PATCH /api/rooms/:id/preferences` | Strict body with at least one of `pinned?`, `muted?`, `archived?` booleans; no unknown keys | `200 ConversationStatePayload` | ObjectId/participant check. Explicit values (not toggle). Set timestamp only on false->true; false clears. Upsert + `$inc revision`. No effect on others/system message. Emits `conversation:updated` to all caller sockets. |
| `POST /api/rooms/:id/read` | Empty body | `200 ConversationStatePayload` | Participant only. Shared read helper follows Section 5.2.1: monotonic `Room.lastReadAt` cursor phase, then single-document preference clear marker + revision increment. Does not write per-message `readBy`/`ReadLog`. Success/event only after both phases; partial failure returns error, emits nothing, and is retry-repairable. Idempotent state; retries never move cursor backward. |
| `POST /api/rooms/:id/unread` | Empty body | `200 ConversationStatePayload` | Participant only. Single-document preference update sets `markedUnreadAt` if null, increments revision, preserves `lastReadAt`/counts. Idempotent state; emits `conversation:updated` after commit. UI hides on active room; server allows (concurrent read/unread serialized at preference doc, read-wins only if read commits last). |
| `POST /api/rooms/:id/leave` (existing) | Empty body | Existing updated room response | Existing group creator-successor/admin rules unchanged. Remove caller preference, make caller sockets leave room, emit `conversation:removed { roomId, reason: "left" }`; keep system message/room broadcast for remaining members. |
| `DELETE /api/rooms/:id` (existing) | None | Existing response | DM local delete/group delete unchanged. Remove caller prefs; make caller sockets leave room; emit `conversation:removed` reason `"deleted"`; all room prefs removed on permanent room deletion. |
| Existing member removal / account deletion / room deletion paths | Existing | Existing | Remove affected prefs + Activity best-effort cleanup; force affected user's sockets out of room on removal; existing room events for remaining members only. |

**Status codes/errors:** `400 VALIDATION_ERROR` for malformed IDs/body, empty PATCH, unknown keys; `401 UNAUTHORIZED`; `404 NOT_FOUND` missing room; `403 FORBIDDEN` non-member; `409 CONFLICT` only where existing leave/delete rules require. Error envelope `{ success: false, error: { code, message, details? } }`. UI maps codes to localized messages; never displays raw internals.

**Read/receipt integration:** `read_messages` validates participant, persists `readBy`/`ReadLog`, then calls the same two-phase read helper; after helper success it emits existing `messages_read` to room plus `conversation:updated` to user sockets. If the helper fails, persisted receipts remain, no success events are emitted, and the error is logged; refetch/receipt retry reconciles. Neither `POST /read` nor `read_messages` can move `lastReadAt` backward; use server-side monotonic conditional update, no client timestamp. Existing `Room.lastMessageAt`/sender `lastReadAt` async updates remain; sender-excluded unread aggregation prevents self-count. Partial-failure/retry behavior and stale-request rules are exactly Section 5.2.1.

### 6.3 Activity endpoints

| Method and path | Request | Success | Rules |
|---|---|---|---|
| `GET /api/activity` | `limit` int 1-30 default 20; optional opaque base64url cursor `createdAt|_id`; `filter` `all` default or `unread` | `200 ActivityPagePayload` | Recipient only; no user ID accepted. Sort `createdAt desc, _id desc`; `unread` adds `readAt: null`; all reads apply logical 90-day cutoff. Malformed cursor -> 400. Hydrate/filter per Section 5.3; `unreadCount` from bounded authorization-aware count helper with `unreadCountComplete`; page fill scan bounded to three batches. |
| `GET /api/activity/unread-count` | None | `200 ActivityUnreadCountPayload` | Bounded authorized unread count helper; drives shell badge/refetch. `unreadCountComplete:false` means `unreadCount` is a lower bound, not exact. |
| `POST /api/activity/read` | Strict discriminated union: `{ ids: string[] }` (1-50 unique valid ObjectIds) or `{ all: true }`; no other keys | `200 ActivityUnreadCountPayload & { ids?: string[]; through?: string }` | Update only `{ recipient: req.user._id, readAt: null }`. `ids` returns actually updated owned IDs. `all` captures server now, sets `createdAt <= now`; returns `through = now`. Receipt unchanged for events after now. Idempotent; bounded authorization-aware unread count recomputed after update with explicit completeness flag. Payload has no monotonic revision/sequence/watermark; emits `activity:read` to all own sockets after persistence and count recomputation, then returns the same payload; WS4 client treats response/event as read-state + count invalidation, never as an ordered confirmed count snapshot. |

Hydration details: mention/reply target message; friend_request target friends incoming only while pending and recipient still current recipient (else `/friends`); group_added target room; missed_call target DM room + callType only (no call modal). Omit rows whose actor/room/source is gone/inaccessible; never leak per-user deletion details. Empty/expired page may return empty items with cursor semantics as scanned.

### 6.4 Message-context deep-link endpoint

`GET /api/messages/:roomId/context?messageId=<ObjectId>` (new, declare before `/:roomId` patterns)

- Auth + current participant of `:roomId`; direct room blocked between participants -> 404/403 consistent with room visibility; validate both IDs.
- Target belongs to room, `deleted !== true`, `deletedFor` excludes caller, type not system -> else `404 NOT_FOUND` (do not reveal per-user deletion details).
- Returns ascending `MessageContextPayload`: up to 25 older + target + up to 25 newer, populated sender/parent/reactions/attachments using existing serializers; `hasMoreOlder`, `hasMoreNewer`.
- Client: latest page first; if target missing, call context and enter anchored history mode rendering the bounded returned window (at most 25 older + target + at most 25 newer); older pagination uses existing `before`/`beforeId`; there is no forward pagination (`GET /api/messages/:roomId` accepts only `before`/`beforeId`; WS4 adds no API) and no control/indicator implying unloaded newer messages can be paged in; `hasMoreNewer` is informational only. Sidebar message search uses only the canonical `/chat/:roomId?message=:messageId` path (no parallel local highlight mechanism); legacy `#message-<id>` hashes are not reintroduced and are cleared with the query on "Jump to latest". "Jump to latest" returns normal latest mode and clears `?message=` (and any legacy hash); send success exits anchored mode clearing the query. Context 404 or 403/inaccessible -> open room latest + generic localized "Message no longer available" toast without exposing the reason; target scroll/focus is sequenced after data load and respects `prefers-reduced-motion`. Existing latest pagination behavior unchanged.

### 6.5 Quick Switcher data sources (no new search endpoint)

- **Local (0 chars/no network):** current rooms from `RoomsProvider` (including groups/archived) under canonical comparator, max 5; static non-destructive commands.
- **1-2 chars:** filter local conversations/commands only; hint that people/message search starts at 3.
- **3+ chars after 250 ms debounce:**
  - `GET /api/users/search?q=<encoded>&limit=5` (existing min 3/no `@`; client skips and shows hint if query contains `@`).
  - `GET /api/messages/search?q=<encoded>&limit=5` (existing; applies WS5 visibility fix below).
- **Global message-search visibility fix (WS5 server):** in `searchMessagesGlobally`, add `type: { $ne: "system" }`, `deletedFor: { $ne: userObjectId }`, and exclude direct rooms blocked between caller and other participant (use existing block helper/visibility query). Keep participant scoping, text/attachment behavior, sender/room projection and descending order. Existing Sidebar message search benefits. Tests cover system/deletedFor/blocked/foreign rooms and unchanged valid results.
- **Rate limits:** user search shares `searchLimiter`/`searchUserLimiter` (30/min per user/IP) with current user search; message search has general limiter. Abort superseded requests, per-provider sequence guard, 60 s bounded in-memory cache, max 5 results, per-provider loading/error/429 state; partial results shown. No `/rooms/public` call; no new rate-limit middleware unless observed load proves necessary (separate owner decision).
- `POST /api/rooms/direct { userId }` is used only on explicit person selection; result creates/reuses DM and opens `/chat/:roomId`.

### 6.6 Socket.IO server-to-client events and source of truth

All new events target only the authenticated user's socket IDs via existing `emitToUser`/user-socket helper; no room broadcast, no other user's preferences.

| Event | Payload | When / guarantees |
|---|---|---|
| `conversation:updated` | `ConversationStatePayload` (full state + revision) | After successful single-document preference mutation, or after **both** read-helper phases succeed (Section 5.2.1). Never emitted on partial/failed read. Sent to all sockets of affected user. Clients ignore mutation/wire revisions <= last applied; gap/refetch on reconnect; full GET reconciliation handles equal-revision derived counts. |
| `conversation:message` | `ConversationMessageEvent` | After regular text/reply persistence (not system) to all connected participants' sockets, including sender's other tabs. Includes sender summary/preview/mentions. Drives list preview/unread and global notification bridge. Client dedupes by `messageId`; skips unread if self; active-room `message` remains source for message list. |
| `conversation:removed` | `{ roomId, reason: "left" | "removed" | "deleted" }` | After leave/removal/DM delete to affected user's sockets (after forcing sockets out of room). Removes room/counts locally in all tabs. |
| `activity:new` | Hydrated `ActivityItemPayload` (no count/completeness/sequence) | Only after Activity row creation/upsert and successful authorization/hydration; recipient sockets only. Client prepends/dedupes by id and treats it as an incremental item only, never an unread-count snapshot; the provider schedules coalesced authoritative unread-count reconciliation. Failure suppresses emit; list refetch recovers missed events only. |
| `activity:read` | `ActivityReadPayload`: `{ ids?: string[]; through?: string; unreadCount: number; unreadCountComplete: boolean }` (no ordering revision/sequence/watermark) | After Activity read state persists and count is recomputed; all own sockets receive read-state (`ids`/`through`) plus count snapshot. Client applies read state monotonically (`ids`; `createdAt <= through`) and treats the payload as a count invalidation, not an ordered confirmed snapshot: it schedules coalesced `GET /api/activity/unread-count` reconciliation and never writes the event count/completeness directly into confirmed state. Incomplete count is a lower bound and never rendered as exact. |
| Existing `message`, `thread_reply`, `mention:new`, `messages_read`, `friend:*`, `call:*`, `room_updated`, `room_deleted` | Unchanged | Active-room full message/typing/receipts continue. `mention:new` remains mention-specific notification signal; `message`/`conversation:message` may both reach a joined tab and must be deduped by `messageId` for list/notifications. |

**Source-of-truth table (important transitions):**

| State | Authoritative source | Optimistic/client behavior | Recovery |
|---|---|---|---|
| Pin/mute/archive/mark-unread | REST mutation + DB preference (with revision) | Send explicit value; apply response only newer revision; rollback to last confirmed on failure; serialize per room; no automatic background retry | Refetch `/api/rooms` on gap/reconnect/focus reveals confirmed state; same-field cross-tab last-arrival wins |
| Conversation unread/mention counts | DB aggregation from `Message` vs `Room.lastReadAt` | Active room read clears via server response/event only after full helper success; non-active increments from `conversation:message` deduped | Refetch `/api/rooms` (including equal-revision count reconciliation) on reconnect/visibility; partial read failure repaired only by read retry/receipt |
| Per-message read receipts | `read_messages` DB + `messages_read` room event | Existing receipt UI unchanged | Existing latest-load/reconnect merge |
| Activity item/read state | Activity DB + REST list/read endpoints; count confirmed by eligible GET count/list snapshot | Optimistic read styling best-effort (no count write); `activity:new`/`activity:read`/POST read responses invalidate count and trigger coalesced GET; read state monotonic; navigate even if read call fails | Eligible GET/list snapshot with auth/sequence/epoch guards; refetch list/count on reconnect/focus/gap; stale never confirmed |
| Notification toast/sound/browser | Event hint (best-effort) + device-local prefs | No persisted notification history; mute/device toggles gate | Push is separate; Activity is reviewable record |

### 6.7 Notification channel responsibilities, mute and reconnect

| Channel | Owner/behavior | Room mute effect | Global settings/prefs |
|---|---|---|---|
| Persisted Activity | Server Activity collection; list on `/activity`; `activity:new`/`activity:read` hints | **Not suppressed** (directed events remain reviewable) | None; 90-day TTL |
| In-app toast/sound | Global `useNotifications` mounted once in authenticated shell (moved from ChatPage); consumes `conversation:message` for generic messages and `mention:new` for mentions. | Suppressed for muted room; still update room list/unread | Existing sound toggle (device localStorage) remains |
| Browser Notification API fallback | Same global hook; only when hidden and no active push subscription (existing logic) | Suppressed for muted room | Existing browser toggle/permission remains |
| Web Push | Existing `sendLocalizedPush` + `PushSubscription`; server filters muted recipients before room message/mention pushes. Friend request pushes have no room pref and stay as-is. | Suppressed for muted room; message delivery/unread unchanged | Existing email/account push prefs untouched |
| Email | Auth/verification/email-change only; no chat notification email exists | N/A | No change |

- No second notification preference system. Room mute is a conversation preference; sound/browser/title remain device-local settings.
- `conversation:message` handling in the global hook: skip sender self; skip generic toast/sound/browser when self is in `mentionedUserIds` (mention:new handles it); skip transient notifications when active room visible; if room muted skip toast/sound/browser while RoomsProvider still updates counts/preview. Mention:new handler also checks mute. Title badge behavior remains existing local hook or can consume authoritative total later; do not add new global state storage beyond existing.
- Server push filter: in `triggerPushForRoom` and `triggerMentionNotifications`, query muted recipients `{ userId: { $in: recipients }, roomId, mutedAt: { $ne: null } }` and exclude before `sendLocalizedPush`; keep Activity recording independent. Client-side mute handles non-push channels even when server push unavailable.
- **Reconnect/refetch:** providers subscribe once, dedupe IDs, refetch authoritative `/rooms`, `/activity` and unread counts on reconnect/online/visibility regain, reset on auth user change; ignore in-flight responses after user/filter change/sequence. Full `GET /rooms` reconciliation applies per-room snapshot when `snapshot.revision >= applied revision` (equal revision can update derived counts after a cursor-only partial read); lower snapshot is ignored and schedules a fresh refetch. Socket events are current-state payloads, not a durable queue. Refetch observes persisted state and recovers missed events; it does **not** repair a partial read's marker/revision or a failed Activity write. Failed reads are repaired only by an idempotent retry/receipt (no automatic stale retry).

### 6.8 Security and privacy notes

- Activity list/count/hydration never expose messages/rooms the recipient cannot currently access, including `deletedFor`, blocked DMs, removed membership; read-time auth is primary, cleanup/TTL secondary.
- Preference API derives user from auth; `GET /rooms` only returns own preferences; socket events target own sockets only; removing/leaving forces sockets out of the Socket.IO room (R8).
- Cursor opaque/tamper-validated (400 on malformed); recipient filter always separate so cursor cannot query another user. Activity `ids` update constrained by recipient filter.
- New routes use existing auth/rate-limit/error middleware; do not log JWT/push tokens/content. No raw HTML rendering of previews; client truncates/escapes via React text nodes.
- Existing CSP/CORS/security headers unchanged. Global message search visibility fix closes existing deleted/system/blocked result leakage; add regression tests.
---

## 7. Conversation Management UX

### 7.1 Chat list organization

The Chat sidebar/drawer remains the home of conversations; no new primary destination. `RoomsProvider` merges rooms + preferences and derives sections using one pure comparator shared with tests:

1. **Pinned** - `preferences.pinned && !preferences.archived`, sorted by `lastMessageAt` desc, then stable room id.
2. **Recent** - non-archived, non-pinned, sorted by `lastMessageAt` desc.
3. **Archived** - reached via a 44 px "Archived (N)" button at the bottom of active list; opens an in-list Archived view with "Back to chats" row. Lists `preferences.archived` rooms by `lastMessageAt` desc; pinned state is preserved but not grouped; unarchive restores prior pinned state. New messages do not auto-unarchive. Show an unread/mention indicator on the Archived entry when any archived room has unread/mentions without exposing counts per hidden room. View state is local and resets on full load (no new route).

Rows keep existing avatar/name/preview/time/badge plus status cues: pin icon, mute icon with accessible label, manual-unread dot when `markedUnread` and no numeric count. Muted rows still show unread counts. If manual unread and numeric counts coexist, show the count/continuous unread styling; never fabricate a fake count.

### 7.2 Row action menu and state flows

Replace the hover-only DM trash with one conversation actions button per row: 44x44 px, visible/focusable ellipsis, `aria-haspopup="menu"`, `aria-expanded`, accessible name includes conversation name. On desktop it may de-emphasize until hover/focus-within but must remain keyboard-focusable and not `display:none`; touch always visible. Uses existing managed `DropdownMenu` (portal, Escape, arrow roving, outside click, no clipping in drawer); row selection remains separate.

| Item | Applies to | Behavior |
|---|---|---|
| Pin/Unpin | Active non-archived rooms | `PATCH preferences { pinned }`; moves sections; toast/reconcile; archived view doesn't offer pin. |
| Mute/Unmute | All member rooms | `PATCH preferences { muted }`; shows mute cue; changes push/toast/sound/browser behavior; no unread/Activity effect. |
| Mark as unread | Conversations that are not active in the current tab and have `!markedUnread`; archived conversations remain eligible where the existing contract permits | `POST /rooms/:id/unread`; shows dot/count styling; toast. Hidden when the conversation is active in the current tab. |
| Archive/Unarchive | DM/group | `PATCH preferences { archived }`; moves to/from archived; no leave/delete; no auto-unarchive. |
| Leave group | Groups incl. archived | Managed confirmation explaining access/history loss; existing `POST /rooms/:id/leave`. Disabled with inline reason "Promote an admin before leaving" when mirroring server rule; server authoritative. |
| Delete chat | Direct rooms | Managed `ConfirmDialog` naming other user; existing `DELETE /rooms/:id`; removes locally for caller only. |

No separate "mark read" menu item is required: opening/read receipt/server read clears unread; group deletion remains in group settings.

**Flow/reconciliation:**

- Optimistic update using exact booleans; per-room promise queue serializes rapid actions; apply REST response and socket `conversation:updated` only if `revision` is newer than last applied. Roll back to last server-confirmed state (not stale optimistic snapshot) on failure; error toast; keep focus on row/trigger.
- Success toasts concise localized action+room name; no toast for ordinary opening unless explicit action. Toasts use existing polite `ToastProvider`.
- After leave/delete success: if room active, replace-navigate to next active room or `/chat`; remove counts/preferences; existing ChatPage stale-URL recovery remains.
- **Read on open:** `ChatPage`/`ChatWindow` stop relying on local `markRoomRead` alone. On room activation call `POST /rooms/:id/read` once (deduped), and keep the existing debounced `read_messages` receipt flow in `ChatWindow` for visible unread message receipts/logs (ownership stays in `ChatWindow`; do not duplicate or relocate it). Both use the Section 5.2.1 helper; success clears `markedUnreadAt` and updates revision/state. If the read call/receipt fails (including cursor-advanced/preference-failed partial failure), UI does not fake permanent read or emit a state event; refetch shows persisted truth, and the next activation/receipt/user retry completes the idempotent read. No automatic background retry. If user marks unread in tab A while tab B has room active, the last successfully committed `ConversationPreference` write determines the effective `markedUnreadAt` and revision (read-wins only when its preference phase is last; no initiating-tab precedence); `conversation:updated`/refetch reconciles both to server truth.
- Menu `Mark as unread` absent on active room; opening an already-open room doesn't emit repeated POSTs on every render.

### 7.3 Viewport and accessibility behavior

- 1440: existing rail + 380 px sidebar; action button focusable, menu within viewport; status cues readable without truncating button.
- 768: existing sidebar+chat; no new horizontal overflow; portal menu fits; 44 px actions; archived/confirm dialogs fit.
- 390: drawer; action always visible; menu items >=44 px; confirmations focus-managed; no hover-only affordance/swipe requirement.
- Keyboard: row open control -> actions button; menu ArrowUp/Down/Home/End/Escape returns focus; Enter/Space opens room; accessible trigger name includes room. Decorative icons `aria-hidden`.

---

## 8. Activity Inbox UX and Routing

### 8.1 Route and entry points

New authenticated lazy route `/activity` inside `AppLayout`, canonical `/activity` and `/activity?filter=unread`; invalid filter normalizes with replace. Page title/`h1` "Activity"; private/noindex/no locale prefix.

Entry points follow **D7 APPROVED (2027-01-01)** and preserve five primary destinations:

- **Desktop >=1024:** Activity utility link (bell + authorized unread badge) in `AppRail` utility area beside Settings, not in `NAV_ITEMS`; active state on `/activity`.
- **Mobile/tablet <1024:** no sixth bottom-nav cell; bottom navigation keeps exactly the five primary destinations. 44 px bell link + unread badge in Chat header actions and Chat sidebar header; also an Activity utility row in own-Profile below `lg` beside Settings. Surface conditionals: the Chat header bell exists only with a resolved active room; the Sidebar bell exists only when the mobile drawer is open (on `/chat` without an active room, open the drawer via "Open conversations"); the own-Profile row appears only for the canonical self below `lg`; the desktop rail is the `>=1024` entry.
- Quick Switcher "Go to Activity" command and direct URL. Activity badges are separate from conversation message unread badges and friend-request badges; labels distinguish "unread activity" vs conversation unread; counts not merged. Opening one item does not mark others read.
- Badge count contract: when `unreadCountComplete` is true render the exact count (compact visual formatting allowed, accessible label exact); when false never render it as exact: show `${unreadCount}+` when `unreadCount > 0` with accessible "at least N unread activity items", and show no numeric badge/unread dot when the lower bound is 0 (avoid asserting unread that the truncated scan could not confirm). Opening `/activity`/refetching recomputes; no client-side counter truncation is misrepresented as exact. Approval of D7 is a plan decision only and does not authorize starting implementation.

### 8.2 Page structure and states

- Header: `h1` Activity, short explanation that only directed events appear; segmented All/Unread as real links/controls; Mark all read button visible, disabled only when pending or (`unreadCount === 0 && unreadCountComplete === true`), reason conveyed. When an incomplete scan returns 0, keep Mark all read enabled so it can clear unread rows beyond the scan cap (the response still carries completeness). 390: full-width segmented controls, no horizontal tab strip.
- Single-column list max ~760 px centered on wide screens; normal page padding; bottom-nav height handled by shell. Reverse chronological; rows: actor avatar, decorative type icon, localized sentence, room/context label, optional 2-line preview, timestamp, unread dot with visually hidden "Unread" text. Whole row is one link; no nested buttons.
- Copy composed client-side: mention "[Actor] mentioned you in [Room]"; reply "[Actor] replied to your message in [Room]"; friend request "[Actor] sent you a friend request"; group added "[Actor] added you to [Room]"; missed call "Missed audio/video call from [Actor]" with room context. Preview only when returned; no fake content. Time localized with exact date/time available to assistive tech.
- States: skeleton; initial error+retry; empty All (link to Chats); empty Unread (caught up + link All); paginated end; per-item errors via toast; Load more 44 px button appends without focus loss. No mandatory infinite scroll or virtualization for bounded pages.
- Live insertion: at top prepend deduped `activity:new`, polite announcement; away from top buffer and show "New activity" button; activate prepends/scrolls/focuses. The item appears live; the global badge/count updates only from the provider's authoritative snapshot/coalesced REST reconciliation (no direct +1; incomplete never promoted to exact; duplicates never double-count; failure stays unconfirmed/stale). Changing filter resets items/cursor and loads first page preserving filter focus. On reconnect/online refetch count and first page at top; otherwise count + New activity affordance; ignore stale in-flight responses after filter/user change.
- Read behavior: activating item optimistically styles that row read locally only (no page-side global count write), best-effort `POST /activity/read { ids:[id] }`, navigates in same gesture; read failure shows localized toast but does not block navigation. The provider applies `ids`/`through` read state monotonically to rows, treats the POST response/event as a count invalidation (never directly applying its count/completeness as confirmed), and reconciles count via coalesced `GET /activity/unread-count`. Mark all captures returned `through`, marks matching items with `createdAt <= through` read monotonically (not later items), invalidates count, and reconciles via GET; failure schedules reconciliation/refetch without fabricated decrement and announces. Only an eligible `GET /activity/unread-count` or token-guarded `GET /activity` list snapshot can confirm/update `unreadCount` and `unreadCountComplete` atomically; `activity:new` carries only the item and triggers coalesced reconciliation; truncated responses use the Section 8.1 lower-bound display and never silently clamp to 500/exact. Conversation read never changes Activity read; Activity read never changes conversation unread.
- Provider/page interface: `ActivityProvider` is mounted in the authenticated shell inside auth/socket providers and is the **sole** subscriber to `activity:new`/`activity:read` and the **sole** writer of global `unreadCount`/`unreadCountComplete`/`countStatus`: initial bounded count fetch with completeness, request sequence/invalidation-epoch/auth-generation reset, dedupe of `activity:new` by `id`, single-flight coalesced authoritative count reconciliation (one GET in flight plus at most one pending follow-up), safety-point epoch checks that discard invalidated in-flight responses, reconnect/online/focus/visibility refetch, and provider-owned read mutations. `ActivityPage` owns only visible items, cursor, active filter, list generations, and live buffering; it subscribes once through the provider's in-memory fan-out API (never `socket.on`), receives item/read events (including during in-flight list requests and filter changes), applies read markers monotonically, passes list count snapshots through the provider's epoch token, and unmounts cleanly with no listener leak. Exact interface/algorithm/state machine/transition table are defined in `PHASE-4-WS4-PLAN.md` Sections 3.2.1-3.2.3. Avoid duplicate count requests per screen; stale/auth-switch responses ignored. No count is adjusted locally (`+1`/`-1`), and no snapshot is marked confirmed unless auth/sequence/epoch validity holds; a failure or invalidated attempt leaves `stale`/`reconciling`, never `confirmed`.
- **Activity read concurrency/order limitation:** `ActivityReadPayload`/`ActivityUnreadCountPayload`/`ActivityPagePayload` carry no per-user monotonic revision, global read-mutation sequence, or watermark. WS4 therefore does not treat `activity:read` or `POST /activity/read` counts as ordered snapshots: read payloads update monotonic read state and invalidate count, and only eligible GET/list snapshots (auth generation + request sequence + unchanged safety-point epoch) confirm count. A stronger ordering guarantee would require a separate contract/backend decision outside WS4; residual cross-device lag and refetch recovery limits are recorded in `PHASE-4-WS4-PLAN.md` Sections 3.2.3 and 7.4.

### 8.3 Deep-link target matrix

| Event target | Navigation | Fallback/rules |
|---|---|---|
| mention/reply | Push `/chat/:roomId?message=:messageId` | Load latest; if target missing call context endpoint and enter anchored mode; context 404 opens room latest + localized "Message no longer available" toast. |
| friend_request | Push `/friends?tab=incoming` while pending; otherwise `/friends` | Server target reflects current friendship; client normalizes existing tabs. |
| group_added | Push `/chat/:roomId` | If membership removed, server omits item; navigation race uses existing Chat recovery. |
| missed_call | Push `/chat/:roomId` | Opens DM only; never reopens call UI. |

**Chat query handling:** ChatPage reads `message` search param; invalid ObjectId removed with replace; matching room passes target to ChatWindow; non-active URL selects room first. From Activity/Quick Switcher use push navigation so Back returns to source. Selecting another room inside Chat uses existing replace and clears stale `message`; Jump to latest clears query with replace. Anchored mode loads the bounded context window (<=25 older + target + <=25 newer), highlights/focuses existing highlight style, and uses only existing older pagination (`before`/`beforeId`); **no forward pagination exists or is implied**, and messages beyond the bounded newer window are reached only via `Jump to latest` (normal latest mode). Anchored indicators/actions are limited to target highlight, older pagination, and `Jump to latest`; no "newer messages" control that cannot be implemented. Send success exits anchored mode to latest. No `navigate(-1)` fallback or replace loops. Existing latest pagination outside anchored mode unchanged.

### 8.4 Responsive, i18n and accessibility

- 1440 rail utility + centered list; 768 full-width padded content with bottom nav; 390 single column, 44 px controls, long French labels wrap.
- All sentences/statuses in `activity.json` for `en`, `es`, `pt-BR`, `fr`; timestamps locale-formatted; no server-localized prose. Parity/interpolation tests in all four locales.
- One `h1`; semantic list; real links; filter labeled/real links or proper tab semantics; visible focus; polite live region; unread/mute/pin states not color-only; count badge/accessible label distinguishes exact vs "at least N" (and no false numeric badge on incomplete zero); contrast from existing semantic tokens in both themes; 44 px targets; reduced motion honored.
---

## 9. Global Quick Switcher UX

### 9.1 Trigger, shortcut and platform honesty

- One `QuickSwitcherProvider`/modal at authenticated `AppLayout` (not public/auth pages). One shell-level shortcut replaces Sidebar's local listener. Primary shortcut **Command+K on Apple**, **Ctrl+K elsewhere**; both `metaKey` and `ctrlKey` accepted as accessibility fallback; prevents default. Works on any authenticated route/input; does **not** open over another managed modal (`hasOpenModal()` check; if already open, focus input). No public/login activation.
- Pure platform helper (`isApplePlatform`/`getModifierKeyLabel`, using `navigator.userAgentData?.platform`/`navigator.platform` with safe fallback) renders `⌘K` or `Ctrl K`; no hardcoded `⌘K` remains in Sidebar/new UI. Tests cover Apple/non-Apple/unknown/jsdom.
- Open paths: shortcut; desktop rail utility search/quick-switch button; Chat header/sidebar visible trigger on mobile/tablet and desktop as appropriate. Existing sidebar message-search input remains for in-list message filtering and loses fake global shortcut badge/listener; add visible Quick Switcher trigger with platform keycap.
- Use managed `Modal` center variant + `modalManager` focus trap/inert/Escape/scroll lock/focus return; add only read-only `hasOpenModal()` to `modalManager`. No custom overlay.

### 9.2 Dialog structure and search sources

- Input: `role="combobox"`, `aria-expanded="true"`, `aria-controls`, `aria-activedescendant`, `aria-autocomplete="list"`, placeholder "Jump to a conversation, person or message", clear button, close affordance; max 100 chars.
- One scrollable grouped listbox (`role="listbox"` with group labels/options `role="option"` `id`/`aria-selected`): group order **Conversations, Commands, People, Messages** (empty query: Recent conversations then Commands, max 5). One active option at a time; hover may move active; click/Enter activates. Loading/error rows non-selectable status text. Polite status region for counts/loading/errors. Footer keyboard hints hidden only at 390 if space insufficient, behavior unchanged.
- **0 chars:** recent conversations from `RoomsProvider` canonical comparator (max 5, include groups/archived with indicator) + static Commands. No network.
- **1-2 chars:** filter local conversations/commands case/diacritic-insensitively; hint remote search starts at 3. No network.
- **3+ chars:** after 250 ms debounce, in parallel: local filter, `GET /api/users/search?q=&limit=5` (skip people if query contains `@`, show hint), `GET /api/messages/search?q=&limit=5` (server applies visibility fix). Each provider has AbortController + request sequence; stale responses never replace newer; per-provider loading/error/429 states don't hide successful groups; max 5/remote group; normalized-query 60 s bounded in-memory cache; no request under 3 chars or when unchanged/cached. No `/rooms/public` request and no new unified API.
- No public-group discovery or Discover preview deep link in Quick Switcher (R7); public groups remain in Discover and local groups are findable under Conversations.

### 9.3 Result activation

| Kind | Display | Activation |
|---|---|---|
| Conversation (local) | Avatar/name, DM/group/archived indicator, unread badge | Close; push `/chat/:roomId` (not replace). |
| Command | Label + optional icon/shortcut | Close/execute: navigate push to `/activity`, `/chat`, `/discover`, `/friends`, `/profile`, `/settings`, `/settings/notifications`; or "Mark all activity read" (only when `unreadCount > 0` or `unreadCountComplete === false`) using Activity mutation + toast. No destructive command. |
| Person | Avatar/name/publicId; blocked/self excluded by endpoint | Close/await existing `POST /rooms/direct { userId }` with pending state; call RoomsProvider `loadRooms`; push `/chat/:roomId`. On 403/blocked/error show localized toast and keep/reopen dialog with input focus; no premature navigation/duplicate request. |
| Message | Sender, room, excerpt, timestamp | Close; push `/chat/:roomId?message=:messageId`; deep-link/anchored behavior from Section 8 applies. |

Use buttons with `role="option"` consistently for entries; do not nest interactive elements. Pending options `aria-disabled` and not double-activated.

### 9.4 Keyboard, focus and responsive contract

- Open via shortcut/trigger; modalManager returns focus to opener (or last focused element). Focus input on open; Escape closes from input/any state; ArrowUp/Down wrap/clamp consistently; Home/End; Enter/Space activate; Tab follows normal focus trap. `aria-activedescendant` always references a valid option; when results change keep first option active if prior disappeared; hover never steals focus.
- Polite live status for result counts/loading/errors; no re-announcement every debounce keystroke.
- 1440/768: centered max-width ~600 px, bounded height (~70dvh), internal list scroll with header/footer fixed; 390: full available width with 16 px margins, 44 px option rows, long names/excerpts wrap/truncate with accessible full text, no horizontal scroll; background inert.
- All strings/group headings/hints/command labels/loading/error/empty/toasts in all four locales via `switcher.json` (or documented namespace).

### 9.5 Marketing copy alignment

Update existing Smart search copy in `client/src/i18n/locales/{en,es,pt-BR,fr}/home.json` (`features.search*`) and `features.json` (`search*`) to exactly delivered behavior: jump to conversations (including groups), people and messages, or app destinations; platform-correct Ctrl/Command+K wording. Remove claims about public group searching, AI, operators, external contacts, unspecified "quick commands" or anything not shipped. If WS5 is cut, still replace misleading Sidebar shortcut/copy with honest message-search wording in the WS4 fallback. No new legal/privacy copy.

---

## 10. Design, Localization, Accessibility and Responsive Integration

### 10.1 Visual language and primitives

- Use existing semantic tokens only (`background`, `surface-container*`, `on-surface*`, `outline-variant`, `primary*`, `on-primary`, `error*`, `focus-ring`, `overlay`, etc.) and existing typography/spacing; no color literals, theme values or token-contract change. Verify light/dark contrast from existing tokens.
- Reuse `Modal`, `DropdownMenu`, `ConfirmDialog`/`Dialog`, `ToastProvider`, `Avatar`, `Tooltip` (not for essential info), `focusRingClasses`, existing button/nav badge patterns. Do not refactor primitives beyond minimal `hasOpenModal()` export and necessary bug fixes.
- Activity rows use surface cards/dividers + primary unread marker; Quick Switcher uses elevated surface-container panel with clear active option; menu uses existing surfaces. No gradients/illustrations/confetti/new motion libraries.
- Motion: existing menu/dialog transitions; `prefers-reduced-motion` honored; no continuous animation; deep-link scroll respects reduced motion.

### 10.2 Localization contract

- New namespaces: `activity.json` for Activity; `switcher.json` for Quick Switcher; shared conversation/menu/nav keys in `chat.json`/`common.json` with unique prefixes. Register namespaces in i18n setup/type parity. Four locales `en`, `es`, `pt-BR`, `fr` authored in same PR; no English placeholders.
- Every visible/accessible string (menu labels, toasts, confirmations, error mappings, badge aria-labels, empty/error/loading, date grouping, keycap hint, commands, marketing) translated; i18next plurals/interpolation for names/counts.
- Server never returns display sentences for Activity; structured enums/payloads only. UI maps error codes to localized messages; no raw server internals.
- Locale parity tests (keys/interpolation) extended to new namespaces and must iterate all four supported locales (`en`, `es`, `pt-BR`, `fr`) as explicit parity targets, including `pt-BR` (not merely the base/reference locale); Playwright French long-label checks at 390/768.

### 10.3 Accessibility acceptance criteria

- All interactive targets >=44x44 CSS px at 390/768/1440 (row actions, menu items, Activity links/mark-all, Quick Switcher rows/clear/close).
- Visible focus, logical tab order, managed dialog traps/returns, dropdown focus return, skip link preserved.
- One `h1` per page; associated labels; `aria-haspopup/expanded`; valid combobox/listbox IDs; decorative icons hidden; unread/mute/pin states have text/accessible names.
- Polite status/live announcements for toasts/result counts/new activity; no assertive spam; errors associated/readable.
- No color-only state; contrast 4.5:1 text / 3:1 UI in light/dark; reduced motion; complete keyboard operation without hover.

### 10.4 Responsive matrix

| Surface | 1440 | 768 | 390 |
|---|---|---|---|
| Chat sidebar rows/menu | Rail + 380 px sidebar; focusable action, menu fits; Pinned/Recent/Archived clear. | Sidebar + chat; no new overflow; portal fits; 44 px actions. | Drawer; always-visible action; menu items >=44 px; confirm focus-managed; no hover dependency. |
| Activity page | Rail utility + centered max-width list; header actions one row. | Full-width padded content; filters/actions wrap; no overflow. | Single column; full-width filters/actions; text wraps; 44 px; bottom nav not overlapped. |
| Quick Switcher | Centered ~600 px dialog with list scroll; rail trigger visible. | Same dialog, bounded height; bottom nav inert behind modal. | Full width with 16 px margins, bounded height, internal scroll, 44 px rows, no horizontal scroll. |
| Archived view | Inside sidebar; Back to chats visible. | Inside sidebar/drawer; fits. | Inside drawer; scrollable; 44 px back row. |
---

## 11. Workstreams, Dependencies and Shared-File Ownership

Five workstreams; after WS1, WS2 (server) and WS3 (client) run in parallel; WS4 follows both; WS5 is gated after WS4. Integration smoke starts after WS1 rather than waiting for WS4.

### 11.1 Workstreams

#### WS1 - Contracts, conversation preferences, user-targeted realtime and push mute

**Outcome:** Frozen shared contracts and all server-side per-user conversation state/read semantics/mute-aware push/user-targeted events/socket-leave on removal. No Activity yet.

**Owned work:**

- Shared types: preferences, `ConversationStatePayload` with `revision`, `ConversationMessageEvent`, optional `preferences` on room payload; freeze names/payloads at exit.
- `ConversationPreference` model/service with unique `(userId,roomId)`, targeted single-document mutations + atomic revision increment, batch load, ownership-scoped updates; no speculative index.
- `GET /api/rooms` attaches preferences; implement `PATCH /rooms/:id/preferences`, `POST /read`, `POST /unread` with Zod/auth/participant validation and the explicit Section 5.2.1 standalone protocol: cursor-first monotonic Room update then single-document preference clear/revision; single-document unread/PATCH; no event on partial failure; explicit idempotent values; retry-safe.
- Extend existing `read_messages` to persist receipts (`readBy`/`ReadLog`) and then use the same two-phase helper, emitting `messages_read`/`conversation:updated` only after helper success without breaking successful receipt behavior; no automatic background retry; helper failure logged/reconciled truthfully.
- Preference cleanup + socket-leave helper on leave/removal/DM delete/room deletion/account deletion; emit `conversation:removed`; ensure removed user stops receiving room broadcasts without disturbing remaining members.
- `conversation:updated`, `conversation:message` (regular/reply messages; sender summary/preview/mentionedUserIds; deduped by messageId), `conversation:removed` via existing user-socket targeting (`emitToUser`/onlineUsers); no room-join requirement for list state. Keep full room `message` unchanged.
- Server mute filter before every room message/mention push; keep Activity out of WS1. Do not change email/auth flows or device-local notification prefs.

**Primary files:** `shared/types.ts`, new `server/src/models/ConversationPreference.ts`, new `server/src/services/conversationPreference.ts`, existing `server/src/services/room.ts`, `server/src/controllers/roomController.ts`, `server/src/routes/rooms.ts`, `server/src/validations/index.ts`, `server/src/socket/shared.ts`, `readHandler.ts`, `messageHandler.ts`, `connectionHandler.ts` (only if socket-leave/helper requires), `server/src/utils/socket.ts`, `server/src/services/pushNotification.ts`, plus new server tests.

**Dependencies:** None. Exit criteria: contracts compile; unique index/revision/idempotency/auth/read semantics tests pass including Section 5.2.1 partial-failure, concurrent read/unread/preference, monotonic cursor, retry/refetch, and stale-response cases; multi-socket user-targeted delivery reaches non-open rooms/tabs and never other users; socket-leave stops delivery after leave/removal; push mute verified; existing room/message/read tests pass; contract summary + early two-account smoke (manual/automated) completed.

#### WS2 - Activity persistence, hooks, server API and message-context endpoint

**Outcome:** Recipient-owned Activity API/events with read-time auth + context endpoint.

**Owned work:**

- `Activity` model/indexes/TTL and service: awaited idempotent upsert with bounded retry, hydration/auth, bounded authorization-aware unread count (500 candidates + lookahead, 90-day logical cutoff, shared predicates, `unreadCountComplete` lower-bound contract), keyset pagination with bounded scan, mark-read ids/all, cleanup helpers; existing Pino structured allowlisted observability for duplicate/retry/recovery/failure without content or secrets.
- Activity routes/controllers/validators (`GET /activity`, `GET /activity/unread-count`, `POST /activity/read`) + app mount; emit `activity:new`/`activity:read` only to recipient sockets after persistence/hydration; `activity:new` carries only the hydrated item, while `activity:read` carries read `ids`/`through` plus a server-computed count + completeness snapshot with no ordering revision (WS4 treats it as invalidation/read-state, not an ordered count confirmation).
- Source hooks: group mention after message/reply persistence (recipient rules match existing mention helper, block filtering); reply parent author unless already mentioned/self/blocked; friend_request only when created; group_added stable dedupe key after direct add; narrow missed_call in `webrtcHandler`: set `acceptedAt` on accept; set in-memory `incomingOffered` only when `getUserSocketIds(calleeId)` is non-empty and `call:incoming` is emitted to at least one connected callee socket; record caller `call:end` before acceptance only when `incomingOffered`; no offline/no-socket cancel, reject, accept, disconnect, timeout, restart, or callee-end events. No friend_accepted/group invite/direct generic types.
- `GET /api/messages/:roomId/context` with participant/visibility/blocked checks and bounded context serialization.
- Cleanup calls for account/room/leave/removal; no content snapshots.

**Primary files:** new `server/src/models/Activity.ts`, `server/src/services/activity.ts`, `server/src/controllers/activityController.ts`, `server/src/routes/activity.ts`; existing `server/src/validations/index.ts`, `server/src/index.ts` (route mount), `server/src/services/room.ts`, `server/src/services/friendship.ts`, `server/src/socket/messageHandler.ts`, `server/src/socket/webrtcHandler.ts`, `server/src/services/message.ts`, `server/src/controllers/messageController.ts`, `server/src/routes/messages.ts`, `server/src/services/user.ts`; tests.

**Dependencies:** WS1 merged. Exit criteria: index/TTL/dedupe/hydration/auth/bounded-count-cap/expiry/pagination/read tests pass; five hooks create exactly one correctly authorized item on real events; missed-call online-offered vs offline/no-socket classification matches Section 5.3; failure isolation, safe structured log fields, duplicate-vs-failure, and retry-outcome tests pass; context endpoint 404s hidden/foreign/blocked and preserves latest/history endpoints; routes auth/validated.

#### WS3 - Client conversation controls, global notification bridge, reconciliation and row menu

**Outcome:** Server-backed conversation controls + notifications work across the authenticated app, not only Chat.

**Owned work:**

- Room API service/types normalization for preferences/state; `RoomsProvider` consumes conversation events, applies newer mutation/event revisions, reconciles full GET snapshots per Section 5.2.1 (including equal-revision derived counts with request sequence guards), serializes per-room optimistic mutations, rolls back to confirmed state, refetches on reconnect/online/focus/visibility, resets on auth user change, dedupes `conversation:message`, updates preview/time/unread/mention counts for non-active/self rules. No automatic background retry of failed mutations/reads.
- **Move `useNotifications` from `ChatPage` to single authenticated shell bridge** inside `RoomsProvider`/socket context; add `conversation:message` handling (generic toast/sound/browser fallback; skip self, muted room, mention recipients, active-visible room) and keep `mention:new`; title badge behavior remains existing local logic; no duplicate mounts/listeners. Do not add global notification preferences.
- Read sync: call `POST /rooms/:id/read` once per room activation, keep existing debounced `read_messages`, clear manual unread only from successful server response/event, no active-room mark-unread, handle concurrent cross-tab read/unread per preference commit order; partial/failed read does not fake success and is retried only by next activation/receipt/user action.
- Pinned/Recent/Archived comparator, archived view with unread hint, accessible row action menu, confirmations for leave/delete, toasts/status cues, leave/delete navigation and cleanup; preserve GroupInfo leave/delete server authority.
- Locale keys for conversation menu/nav/notifications in `chat.json`/`common.json` authored in all four supported locales (`en`, `es`, `pt-BR`, `fr`), with parity tests covering all four as explicit targets including `pt-BR`.

**Primary files:** `client/src/services/rooms.ts`, types, `client/src/providers/RoomsProvider.tsx`, `client/src/hooks/useNotifications.ts`, `client/src/pages/ChatPage.tsx` (remove hook mount/read changes), new shell notification bridge or `client/src/layouts/AppLayout.tsx` mount, `client/src/components/Sidebar/RoomList.tsx`, `Sidebar.tsx`, existing `ChatWindow` debounced `read_messages` receipt flow (preserved; no duplicate/relocation), new `client/src/features/chat/conversation/*`, four `chat.json`/`common.json`, tests/WS3 E2E.

**Dependencies:** WS1 merged; parallel with WS2. Exit criteria: controls persist/isolate/serialize/rollback; active read clears only after successful helper; partial/failed read stays truthful and refetch does not claim repair; snapshot reconciliation handles equal-revision counts and stale responses; archived doesn't auto-unarchive; mute suppresses toast/sound/browser while list/unread/Activity remain; notifications fire on non-Chat routes through one global bridge; revision races/out-of-order ignored; 390/768/1440/a11y/i18n pass.
#### WS4 - Activity client, navigation entries, deep links and hosting config

**Outcome:** Mounted Activity provider/route/UI, entry points, anchored message deep links, hosting config.

**Owned work:**

- `ActivityProvider` in authenticated shell: sole Activity socket subscriber and sole owner of global count/completeness; `loading`/`confirmed`/`reconciling`/`stale` state, initial bounded fetch with request sequence/auth generation/invalidation-epoch guards, `activity:new` as incremental item only (dedupe by `id`, coalesced GET reconciliation, no direct count increment), `activity:read`/POST read responses as monotonic read-state + invalidation (never directly confirmed count), single-flight GET reconciliation (one in flight + at most one pending follow-up) with safety-point epoch discard, reconnect/online/focus/visibility refetch, reset on auth change, exact vs `${count}+` badge and no badge/dot for loading/initial stale, reconciliation failure `stale` never `confirmed`; explicit Provider↔Page context contract (page subscribes once, never `socket.on`).
- Lazy authenticated `/activity` route with all/unread query, page/rows/filters/mark-all/load-more/live buffering/states, localized copy via `activity.json` in four locales; page owns visible list/cursor/filter/buffer only, list count snapshots via provider epoch token; read markers applied monotonically (`ids`/`through`), no page-side count writes.
- Activity utility entries per **D7 APPROVED**: desktop rail bell+badge, Chat header/sidebar bell+badge, own-Profile utility row below `lg`; no sixth bottom-nav cell; badges separate from conversation messages and friend requests and labeled distinctly.
- Chat deep links `/chat/:roomId?message=:messageId`: validate/clear query, latest-first, bounded context fetch/anchored mode, highlight/focus, older-only pagination (no forward pagination), Jump to latest, send returns latest, 404 fallback toast, push/back semantics.
- `/activity` SPA fallback/noindex in `client/netlify.toml` + `client/nginx.conf`, hosting guard tests and `verify-seo` private-route fixtures; no new public/prerender route.

**Primary files:** new `client/src/providers/ActivityProvider.tsx`, `client/src/pages/ActivityPage.tsx`, `client/src/features/activity/*`, `client/src/App.tsx`, `client/src/layouts/AppLayout.tsx`, `client/src/components/Navigation/AppRail.tsx`, `navigation.ts`, own-profile utility surface, `client/src/components/Sidebar/Sidebar.tsx` (Activity entry), `client/src/pages/ChatPage.tsx`, `client/src/components/Chat/ChatWindow.tsx`, `MessageList.tsx`, `client/netlify.toml`, `client/nginx.conf`, `client/scripts/verify-seo.mjs`, `client/src/__tests__/hostingConfig.test.ts`, four `activity.json` plus nav/profile strings, tests/E2E.

**Dependencies:** WS1+WS2+WS3 merged (Activity server/context + client room state/Chat changes); do not start before WS3 to avoid Chat/Sidebar conflicts.

**Exit criteria:** Activity page/badge all viewports/locales/themes with exact vs incomplete lower-bound badge semantics; Activity provider never confirms an unprovable/out-of-order read snapshot (single-flight coalesced GET, auth/sequence/epoch guards, monotonic read state, stale never confirmed, no artificial `+1`/`-1`) and concurrency/out-of-order tests pass; all target types deep-link; older message opens anchored/highlighted, 404 fallback clean, latest pagination unchanged; live insert/offline recovery; no sixth bottom-nav item; local hosting simulation/config tests pass; two-account E2E passes.

#### WS4 gate

At WS4 exit the product satisfies Option B and is shippable. If WS5 is not approved/capacity insufficient, apply 0.5-1 day honest shortcut/copy fallback (remove Sidebar listener/keycap; update Home/Features copy to message-search wording in four locales) and record Quick Switcher deferred. Do not start WS5 until gate green and approved.

#### WS5 - Global Quick Switcher, platform shortcut, message-search visibility fix and honest copy (gated, reduced scope)

**Outcome:** Global authenticated Quick Switcher for conversations/people/messages/commands, platform-correct shortcut, safe existing message search, truthful copy.

**Owned work:**

- Tested platform helper for Apple/non-Apple labels and both meta/ctrl fallback; no hardcoded keycap.
- Authenticated-shell Quick Switcher provider/modal using managed `Modal` + `hasOpenModal()`; remove Sidebar listener/keycap; visible trigger(s).
- Orchestration: 0/1-2 local rooms+commands only; >=3 chars 250 ms debounce, abort/sequence guard/cache, `/users/search?limit=5` (skip `@`), `/messages/search?limit=5`; per-provider loading/error/429; no `/rooms/public`, no new API.
- Accessible combobox/listbox dialog, grouped options, deterministic active option, keyboard/focus/return, 44 px/responsive bounds.
- Activation: local conversation push; commands (navigation + Mark all Activity read only); person explicit direct-room create/open; message anchored deep link. No group preview/deep link.
- Server WS5 fix in `searchMessagesGlobally`: exclude system messages, caller's `deletedFor`, blocked direct rooms; preserve participant scoping/ordering/projection; tests.
- Update Home/Features Smart search copy in four locales to conversations/people/messages/destinations + platform shortcut; add `switcher.json` in four locales; remove obsolete Sidebar shortcut keys.

**Primary files:** new `client/src/utils/platform.ts`, `client/src/features/switcher/*`, `client/src/lib/modalManager.ts` (read-only `hasOpenModal`), `client/src/components/Sidebar/Sidebar.tsx`, `client/src/components/Navigation/AppRail.tsx`, `client/src/layouts/AppLayout.tsx`, Chat header/sidebar trigger, `client/src/providers/ActivityProvider.tsx` consumed only for command, `server/src/services/message.ts` (search visibility fix) + server tests, four `switcher.json`/`home.json`/`features.json`, tests/E2E. No `DiscoverGroupsPage`/`useGroupParams` changes.

**Dependencies:** WS4 gate green; WS1/WS3 rooms state and WS4 message deep links/Activity command.

**Exit criteria:** shortcut opens every authenticated route, not over modal, returns focus; no requests under 3 chars; stale/abort/429 per Section 6.5/9; person/message/command activation works; visibility fix tests pass; full keyboard/a11y/390-768-1440 passes; no hardcoded `⌘K`; four-locale copy honest; all tests pass.

### 11.2 Dependency graph and integration gates

| Order | Workstream(s) | Starts when | Notes |
|---|---|---|---|
| 1 | WS1 | G0 approved (D1/D3 working defaults) | Freeze contracts/events; run early two-account smoke (non-active conversation:message, socket-leave, push mute). |
| 2 | WS2 + WS3 | WS1 merged | Server/client lanes separate; WS3 consumes WS1 APIs/events, WS2 owns server/file hooks; integration smoke after WS1 reduces late surprise. |
| 3 | WS4 | WS2+WS3 merged | Owns shell/navigation/Chat deep-link edits; do not start before WS3. |
| Gate | WS4 release gate | WS4 exit | Option B shippable; apply shortcut/copy fallback if WS5 not approved; decide D8/WS5. |
| 4 | WS5 | Gate green + D8/WS5 approval | Reduced scope, no Discover group preview; includes small server search fix before client uses endpoint. |

### 11.3 Shared-file conflict matrix and merge rules

| File/area | Workstreams | Rule |
|---|---|---|
| `shared/types.ts` | WS1, WS2 | WS1 base + freezes; WS2 appends Activity/context after WS1; WS3-WS5 import only. |
| `server/src/validations/index.ts` | WS1, WS2 | WS1 room schemas; WS2 Activity/context after WS1; split files only in one owner PR if needed. |
| `server/src/services/room.ts` | WS1, WS2 | WS1 preference/read/cleanup/socket-leave; WS2 group_added/cleanup calls after WS1; no rewrite of preference logic. |
| `server/src/socket/messageHandler.ts` | WS1, WS2 | WS1 conversation:message/push; WS2 activity hook calls after persistence; WS1 merges first. |
| `server/src/socket/shared.ts`, `readHandler.ts`, `utils/socket.ts` | WS1 | WS1 owns; WS2 uses exports for user-targeted emit; no fork. |
| `server/src/routes/rooms.ts`, `roomController.ts` | WS1 | WS1 only. |
| `server/src/index.ts` (route mount) | WS2 | WS2 mounts Activity router; WS1 uses existing rooms router. |
| `server/src/socket/webrtcHandler.ts`, `services/friendship.ts` | WS2 | WS2 only. |
| `server/src/services/message.ts` | WS2, WS5 | WS2 context query append; WS5 visibility filter in existing global search after WS2 merges; coordinate section by function, owner per function. |
| `client/src/providers/RoomsProvider.tsx` | WS3 | WS3 owns; WS4/WS5 consume selectors/actions only. |
| `client/src/hooks/useNotifications.ts`, global bridge/AppLayout mount | WS3 | WS3 moves mount from ChatPage to shell; WS4 adds ActivityProvider after WS3; WS5 adds QuickSwitcherProvider last. |
| `client/src/components/Sidebar/RoomList.tsx` | WS3 | WS3 only. |
| `client/src/components/Sidebar/Sidebar.tsx` | WS3, WS4, WS5 | Ordered: WS3 rows/archive/menu; WS4 Activity bell/entry; WS5 remove shortcut listener/keycap + trigger. |
| `client/src/pages/ChatPage.tsx`, `ChatWindow.tsx`, `MessageList.tsx` | WS3, WS4, WS5 | WS3 remove global notification mount/read sync; WS4 query/anchor/header entry after WS3; WS5 small trigger insertion if needed after WS4. |
| `client/src/App.tsx` | WS4 | WS4 `/activity` route; WS5 no route. |
| `client/src/layouts/AppLayout.tsx` | WS3, WS4, WS5 | WS3 notification bridge/activity shell provider base; WS4 ActivityProvider/entries; WS5 QuickSwitcherProvider last. |
| `client/src/components/Navigation/AppRail.tsx`, `navigation.ts` | WS4, WS5 | WS4 Activity utility; WS5 quick-switch trigger after WS4; preserve five primary `NAV_ITEMS`. |
| `client/src/lib/modalManager.ts` | WS5 | WS5 adds read-only `hasOpenModal()`; WS3/4 use existing primitives unchanged. |
| Locale JSON | WS3, WS4, WS5 | Separate namespaces; shared `common`/`chat` order 3->4->5; run parity each merge. |
| `client/netlify.toml`, `nginx.conf`, `hostingConfig.test.ts`, `scripts/verify-seo.mjs` | WS4 | WS4 only. |
| E2E helpers/specs | WS3, WS4, WS5 | New spec per WS; WS3 creates phase4 helpers module; later additive only. |
| `package.json` | None planned | No new dependency/script expected; if needed one owner reports justification first. |

**Merge discipline:** WS1 -> (WS2 || WS3) -> WS4 -> WS5. If a missing contract is discovered, amend WS1 in a focused follow-up rather than diverging contracts. Update the existing plan's wrong assumption: `server/src/index.ts` (not a nonexistent `server/src/app.ts`) is the route mount file; `AGENTS.md` recommends `app.ts` but current code mounts routes in `index.ts`.
---

## 12. Testing and Verification Strategy

Baseline recorded at Phase 3 completion (historical, not re-run during planning): 126 files / 873 tests green, lint/type/build green, Playwright 53/53. Phase 4 keeps existing tests and adds coverage below. No test result may be claimed unless actually executed. Automated tests use existing Vitest/RTL/supertest/Socket.IO/MongoMemoryServer/Playwright infrastructure; manual checks are explicitly labeled.

### 12.1 Automated server matrix

**WS1 conversation state/delivery**

- Preference ownership/isolation: two users toggle pin/mute/archive independently; GET only own preferences; non-member 403/404; unknown keys/empty PATCH/non-boolean/malformed IDs 400; duplicate unique index fails; revision increments atomically with each preference/read/unread/receipt preference update; clients ignore older mutation/socket revisions; server linearizes explicit commands by arrival (no `expectedRevision`).
- Idempotency/timestamps: repeated pin/mute/archive preserves original timestamp/result; explicit false clears; read/unread repeated calls idempotent in state; unread preserves `lastReadAt`/counts; read clears marker and advances only caller's `lastReadAt` monotonically (concurrent read/receipt keeps maximum, never backward).
- Consistency protocol/partial failure: targeted single-doc updates preserve unrelated fields under concurrent pin/mute/archive/read-marker writes; concurrent read vs unread serializes at preference doc (unread last => marker true + higher revision with advanced cursor; read preference last => marker false + highest revision; no older revision overwrites newer marker); inject failure after Room cursor phase before preference phase => error/no `conversation:updated`, cursor advanced but marker/revision unchanged; GET truthfully exposes partial state and does not repair it; idempotent read retry completes step 2, clears marker, increments revision, never moves cursor backward.
- Retry/stale/refetch: failed read/mutation is not auto-retried; reissued command is a new arrival and may overwrite same explicit field or clear a later unread by contract; delayed lower-revision response/event is ignored; full GET snapshot with equal revision updates derived unread/mention counts after a cursor-only partial read, lower-revision snapshot does not overwrite newer state and triggers refetch; request sequence discards stale GET responses.
- Realtime targeting: recipient with two sockets in no joined room receives `conversation:message`; sender other tab receives it (skips unread for self); third user does not; active joined room still gets full `message`; duplicate events dedupe by messageId; payload has sender summary/preview/mentionedUserIds; `conversation:updated` full state+revision only affected user's tabs; `conversation:removed` after leave/DM delete/removal.
- Removal/socket-leave: user leaves/is removed; their previously joined socket no longer receives room messages/room_updated; preference removed; remaining member still receives; direct delete keeps other user's copy/changes; room permanent delete removes prefs and sends removed events.
- Read integration: `read_messages` still sets `readBy`, `ReadLog`, and on helper success `lastReadAt`, emits `messages_read` to room and clears marker/emits `conversation:updated`; helper failure after receipts leaves receipts persisted, emits no success events, and is reconciled by refetch/retry; non-participant/wrong-room IDs ignored as before; system/deleted/deletedFor excluded from counts.
- Push mute: `triggerPushForRoom`/mention push skip muted recipients, keep unmuted; friend-request push unchanged; muted user still persists unread and receives mention:new/conversation:message for client mute/Activity.
- Existing suites: room/message/read/socket security regression pass.

**WS2 Activity/context**

- Index/schema checks: unique `(recipient,dedupeKey)` rejects duplicate; TTL index `expireAfterSeconds=7776000` exists; indexes support list/unread queries.
- Hooks/taxonomy:
  - Group mention creates one row per mentioned non-sender non-blocked member; direct mention creates none; self excluded; mention recipient blocked/removed omitted or hydrated out.
  - Reply creates `reply` for parent author unless self, blocked, or already mentioned in same reply; mentioned parent author gets only `mention`; other mentioned get `mention`; self-reply none.
  - Friend request creates `friend_request` only when `created=true`; retry/existing/accept/cancel create no additional row; `friend_accepted` creates no Activity.
  - Group add creates `group_added` once per added member with stable key; concurrent/duplicate add hook cannot duplicate; public self-join/already member none; re-add within TTL suppressed/reuses row as specified.
  - Call lifecycle narrow rule: with callee having at least one connected socket so `call:incoming` was emitted (`incomingOffered=true`), caller `call:end` before accept creates one `missed_call` for callee with callType; callee offline/no socket + caller `call:end` creates none; after `call:accept` none; callee reject before accept none; caller/callee disconnect grace none; server restart/unknown none; repeated end no-op; `acceptedAt` set on accept; callee `call:end` before accept none.
  - Write failure simulation: Activity failure leaves message/friendship/room source persisted; no `activity:new`; no false claim refetch heals failed write; bounded retry called. Logger assertions: retryable first failure emits `warn` `activity_write_retry` attempt 1; exhausted/non-retryable emits `error` `activity_write_failed` with type/source/sourceId/attempts/retryOutcome/errorName+errorCode; recovery emits `activity_write_recovered`; duplicate key 11000 logs deduped success (not error) and no duplicate `activity:new`; no message content/preview, names/emails, tokens/cookies/auth headers, request payloads, raw error/doc objects appear in captured log output.
- Hydration/authorization: deleted message, deletedFor recipient, removed room/membership, blocked direct room, deleted friendship omit from list, unread count and any `activity:new`; rows older than 90-day logical cutoff omitted even when TTL monitor has not deleted them; renamed actor/room resolves current data; content preview only after auth; no snapshot leak.
- Unread count: counts only authorized, non-expired unread rows (never raw); matches list predicates; exact result returns `unreadCountComplete:true`; seed >500 candidates (mix of authorized/unauthorized) and assert at most 500 hydrated + one lookahead scanned, response is lower bound with `unreadCountComplete:false`, never clamped 500 presented as exact; unauthorized/expired candidates skipped; zero-authorized incomplete returns 0 + false; list/unread-count/read response and `activity:read` socket event all carry completeness (`activity:new` stays item-only without count/completeness); new/unread updates recompute; inaccessible unread rows excluded from badge and mark-all response.
- Pagination/TTL semantics: stable descending `(createdAt,_id)` with ties; cursor roundtrip; malformed/tampered -> 400; omitted/expired rows skipped via bounded scan; unread filter; cursor works after TTL/logical expiry deletes cursor row; unreadCount not page count; injecting another user ID ignored/rejected.
- Read mutation: ids 1-50 unique valid; cannot mark other recipient rows; all captures now and doesn't mark later events; response unread lower-bound/complete contract; idempotent; `activity:read` own sockets only.
- Realtime: `activity:new` sent after creation+hydration only recipient; hydration failure suppresses and logs separately (not persistence failure); reconnect/list refetch recovers missed socket events only.
- Context endpoint: participant only; blocked/deletedFor/target hidden/foreign room/wrong target 404/403 as designed; returns <=25 older+target+<=25 newer ascending and hasMore flags; existing latest/history pagination unchanged; route ordering no shadowing.
- Cleanup/TTL: room/account/removal cleanup best effort; read-time auth still blocks if cleanup delayed.

**Server search fix (WS5)**

- `/api/messages/search` excludes system messages, caller's `deletedFor`, blocked direct rooms; still returns visible room matches with expected sender/room/createdAt projection/order; participant-only; existing Sidebar search behavior updated intentionally; query/limit validation unchanged.

### 12.2 Automated client matrix

**WS3**

- Comparator/sections: pinned/recent/archived ordering, archive preserves pin but renders ungrouped, unarchive restores, tie-break, missing preferences defaults, archived unread hint, no duplicates/lost rooms.
- RoomsProvider/revision/reconciliation: normalize preferences; optimistic mutation serialized per room; apply newer REST/socket mutation revisions and dedupe equal; gap/out-of-order triggers refetch; full GET snapshot applies at `snapshot.revision >= applied` including equal-revision derived unread counts after cursor-only partial, ignores lower snapshot and schedules refetch; request sequence ignores stale GET; failure rolls back to last confirmed; no auto-retry of failed read/mutation; reconnect/online/focus refetch; auth user change resets caches/in-flight; `conversation:message` updates preview/time/unread/mention counts per rules and dedupes; `conversation:removed` removes; `conversation:updated` full state.
- Global NotificationBridge: hook mounted once at shell (not ChatPage); on non-Chat route receives conversation:message toast/sound/browser fallback; skips self/active-visible/muted/mentioned generic; mention:new shows mention toast and checks mute; browser fallback only hidden/no push subscription; no duplicate listeners when navigating Chat<->Friends; existing sound/browser/title prefs still gate; Activity persists regardless.
- Read UX: open room calls POST read once per activation (deduped), existing read_messages still fires for visible unread; clears manual marker/count only on successful response/event; active room no Mark unread; failed/partial read doesn't fake permanent state, no automatic stale retry, next activation/receipt/user retry repairs; refetch alone reflects partial truth; concurrent cross-tab read/unread follows preference commit order/revision; no repeated POST on rerenders.
- Row menu/confirm: accessible names, DM/group/creator rules, disabled leave reason, confirm/cancel, focus return, failure rollback/toast, archived back, 44 px/no hover-only, active-room exclusion.
- Navigation: leave/delete active room replace fallback; existing Chat behavior preserved.

**WS4**

- ActivityProvider: initial count with completeness (initial failure stale/no badge); `activity:new` dedupe by id + coalesced GET reconciliation (no direct increment, incomplete never promoted to exact, duplicate no second refetch); list count epoch/token invalidation and accepted-token epoch advance; `activity:read`/POST responses as monotonic read-state (`ids`/`through`) + invalidation, never direct count confirmation; single-flight GET (one in-flight + at most one pending follow-up) with safety-point epoch discard; reconciliation failure stays stale/never confirmed; reconnect/online/focus/visibility refetch; auth generation reset; stale count request sequence guard; no duplicate requests; sole socket subscriber/no duplicate listeners; page subscription events during in-flight requests/filter changes/unmount. Badge exact when complete; incomplete `count+` when >0 with "at least N" accessible label; incomplete 0 renders no numeric badge/unread dot; loading/initial stale null renders no numeric/dot; stale retains last confirmed only with stale/retry semantics.
- Activity read concurrency/order: old `activity:read` after newer snapshot; old GET response after newer reconciliation ignored by sequence/epoch; old POST read response after newer snapshot only invalidates; reverse-order read events; two-tab concurrent mark-one reads; mark-all (`through`) vs mark-one (`ids`) interleaving; event during in-flight GET discards response and runs one follow-up; coalescing (one in flight + at most one pending); failure stale/never confirmed; logout/user switch ignores late responses/read markers; monotonic read state with `through` cutoff; no artificial increments/decrements; never presents unprovable snapshot as confirmed.
- ActivityPage: skeleton/error/retry/empty-all/empty-unread/paginated/end; filter query normalization; load more cursor; live prepend at top vs buffered New activity away with dedupe/merge during in-flight list/filter change; mark-one/mark-all optimistic row styling only, read-state via `ids`/`through`, provider-only count reconciliation, failure reconcile/announce; item click marks read best-effort and navigates even on failure; single link row/unread hidden text; no cross-marking; incomplete count never shown as exact in header/badge.
- Target matrix all five types; friend pending vs resolved; missed-call no call UI; unavailable target handling; no raw HTML.
- Chat deep links: valid query selects room/target; malformed cleared; target in latest highlights without context fetch; older fetches context/bounded anchored window; older-only pagination; no forward pagination control/indicator; Jump to latest; send exits anchored; 404 fallback toast; switching rooms clears query; Back returns source; no replace loops.
- Navigation: rail/chat/profile Activity entries per D7 approved, badges distinct from messages/friend requests, no sixth bottom-nav item; hosting config `/activity` fallback/noindex in both platforms; existing private/public assertions retained.
- Responsive/a11y: keyboard filters/mark-all/rows, focus return, semantic roles/labels, unread not color-only, French wrap.

**WS5**

- Platform helper/shortcut: Apple labels vs Ctrl; safe unknown/jsdom; meta+k and ctrl+k open; public/login excluded; not over open modal; focus input/return opener; Sidebar listener/keycap removed; shortcut works in inputs.
- Orchestration: 0-2 chars no remote; 3+ debounce 250ms; abort/stale ignore; cache; `@` skips people and shows hint; per-provider loading/error/429; limits 5; local groups/archived included; commands filtered; no `/rooms/public` call; partial failure doesn't hide other groups.
- Dialog semantics: combobox/listbox roles/IDs, valid aria-activedescendant, arrows/Home/End/Enter/Escape/Tab, pending disabled, live status, 44px/bounded/list scroll, focus trap/return, no nested interactive.
- Activation: conversation push; commands navigation + Mark all read only when unread > 0 or count incomplete (so incomplete-zero can still clear unseen unread); person explicit direct create handles 403/blocked/error without premature nav; message anchored deep link; no public-group result/action.
- Triggers/platform keycap; no hardcoded `⌘K`; marketing copy in four locales matches delivered features; no unsupported public-group/quick-command claims.
- Locale parity new `activity.json`/`switcher.json` + updated Home/Features; no raw keys.
### 12.3 Real two-account / multi-session Playwright E2E

Use real local `server/src/e2e/e2eServer.ts` (single shared `MongoMemoryServer`, fixed seeded accounts including Alice/Bob/Carol and E2E-only users; no reset between specs), two isolated browser contexts; never commit/supply credentials into repo or plan. Existing E2E login fixtures acceptable. WS4 Activity specs use baseline/delta snapshots for the tested recipient, existing-API cleanup and reserved/known-baseline accounts because other specs (e.g., mentions for Xena in `phase4-conversation.spec.ts`) leave Activity rows; `e2eServer.ts` is test infrastructure, not production code, and is not modified without a separate owner decision (justification + proposed change + impact). Include duplicate/concurrent/offline cases:

| ID | Scenario | Expected |
|---|---|---|
| E2E-CONV-1 | Non-active live delivery | B on `/friends`; A sends DM. B's list preview/time/unread update live without reload; no Activity for ordinary DM; duplicate events don't double count. Notifications: B on non-Chat route gets toast/sound/browser fallback through global bridge (mute/device gating tested separately). |
| E2E-CONV-2 | Pin/mute/archive + isolation/persistence | B pins/mutes/archives, reloads: persists in correct sections/cues; A's preferences unchanged. A sends message: B gets no toast/sound/browser (spy), unread/content still update, archived doesn't auto-unarchive; unarchive restores pin; archived entry unread hint appears. |
| E2E-CONV-3 | Unread/read across tabs/activation | B marks inactive room unread; indicator appears. Opens it: server read called, marker/badge clear, reload persists; active menu lacks Mark unread. B marks unread in tab 1 while tab 2 opens/reads same room: tab 1 reconciles read-wins via conversation:updated, no stale marker. |
| E2E-CONV-4 | Leave/delete + socket stop | B leaves group via menu/confirm; list removes; old URL recovers; A sees membership update. B's still-open socket no longer receives group messages. DM delete removes B's copy only; A remains; B sockets stop room events. |
| E2E-CONV-5 | Concurrent preference mutations | Rapid Pin/Unpin/Archive/Unarchive/restart or network failure yields final server-confirmed state and revision ordering; failed mutation rolls back with toast/focus retained. |
| E2E-ACT-1 | Live mention/reply + anchored deep link | A mentions B in group while B on /activity: B gets one mention item live; B's reply to older B message gets one reply item. Click marks read/navigates `/chat/:roomId?message=...`; older target loads via context/highlight; Back returns Activity. |
| E2E-ACT-2 | Multi-tab Activity read sync | B on `/activity` and `/chat` tabs; mark one/all read in tab1 updates tab2 read styling via activity:read and badge/count via authoritative GET reconciliation; concurrent tab reads converge without double decrement/false confirmation; A's counts unaffected. |
| E2E-ACT-3 | Friend request + narrow missed call | A requests B while B elsewhere: one friend_request, click `/friends?tab=incoming`; accepted target `/friends`. B has an open connected socket, A starts audio call, caller explicitly ends before B accepts: one missed_call audio item, click opens DM without call UI. Accepted-then-ended and callee-rejected calls create none. |
| E2E-ACT-7 | Offline failed-call classification | B has no connected browser/socket; A starts audio call and caller cancels/ends before any acceptance. No missed_call item/count appears when B later connects; no call UI/call history exists. |
| E2E-ACT-4 | Group add + cleanup | A adds B: B gets group_added; click opens group. B leaves/is removed; refetch drops item/count, old URL blocked/recovers. |
| E2E-ACT-5 | Offline/reconnect recovery | B offline; A sends mention+DM; B online: list/unread/Activity recover via refetch; no duplicate items; Activity write failure is not simulated here (server test). |
| E2E-ACT-6 | Two-user Activity isolation | A's Activity list/read/count never contains or mutates B's items; blocked DMActivity hidden after block. |
| E2E-CONV-6 | Existing chat/read receipt regression | Send/receive/reply/edit/delete/read receipts/rooms list still work on joined room; `read_messages` still updates readBy/log and emits messages_read; existing chat specs pass. |
| E2E-QS-1 | Global Quick Switcher | On non-Chat route press Control+K and Meta+K: opens focused. Empty shows recent local conversations/commands, no network. 3+ chars load people/messages (no public group); select message opens anchored deep link; select person creates/opens DM; select navigation/Mark all Activity read works; Esc closes/returns focus; doesn't stack over confirm dialog. |
| E2E-QS-2 | QS responsive/locale | 1440/768/390 in en+fr: no horizontal overflow, 44px rows, long labels accessible, platform keycap correct, localized strings, bottom nav inert behind modal. |
| E2E-SEARCH-1 | Search visibility + Sidebar regression | System/deleted-for-me/blocked DM message not returned in global search/Quick Switcher; visible matches still work in Sidebar and QS; unblocking/visibility restores appropriately. |
| E2E-A11Y-1 | Keyboard/reduced motion | Keyboard-only row menu/confirm/filters/mark-all/Activity row/QS combobox; focus visible/returned, no modal escape; reduced-motion highlight/scroll works without forced smooth scroll. |
| E2E-RESP-1 | Three viewports | Key conversation/Activity/QS flows at 1440x900, 768x1024, 390x844: no bottom-nav/rail overlap, archived accessible, dialogs/menus in viewport; extend existing touch-target/theme-contrast specs. |

### 12.4 Manual verification (not automated where noted)

- Visual review of light/dark themes for new surfaces at 1440/768/390 (token contrast is automated in theme spec where selectors exist).
- Real browser push delivery requires VAPID keys/dev push service and is not part of default CI; server push-filter behavior is automated with mocked dispatch; real push/subscription delivery is manual optional smoke.
- Real cross-device behavior (desktop+mobile same account) is represented by two Playwright contexts for one user; physical device/network switching and host Netlify/nginx runtime direct-load remain manual/deployment checks if tooling (nginx/Netlify/docker) is unavailable locally (Phase 3 caveat).
- Optional manual test accounts supplied by user may be used interactively only; credentials are not stored in repo/plan/logs.

### 12.5 Commands and pass criteria

Run from repo root (PowerShell-compatible):

```text
npm --prefix server run build
npm --prefix server test
npm --prefix client exec -- tsc -b client/tsconfig.json --pretty false   # explicit tsconfig path because npm exec keeps cwd at repo root in this environment
npm --prefix client run lint
npm --prefix client test
npm --prefix client run build
npm --prefix client run verify:seo                   # requires local dist server per script
npm --prefix client run test:e2e
```

- CI parity: `.github/workflows/ci.yml` runs build, coverage tests, lint, Playwright; keep tests within existing commands (no new dependency/script needed).
- `client` build includes tsc/Vite/prerender; explicit type check for diagnosis. If hosted Netlify/nginx/docker unavailable, report limitation and rely only on executed config guard/local static checks; never claim hosted verification.
- Existing full suites and new tests pass with no new skips/unhandled errors; targeted suites per WS, all required checks before dependent WS and release.
---

## 13. Risks and Mitigations

| ID | Risk | Mitigation and verification |
|---|---|---|
| R1 | User-targeted `conversation:message` fan-out adds cost; duplicate with room `message` on active tab could double count/notify. | Small payload; emit once per online participant socket via existing user-socket helper; skip unread/notify self; dedupe by messageId for list/notifications; active room still uses full `message` for timeline; test duplicate events/multi-tab/large room. Optimize later only if real load proves necessary. |
| R2 | Activity leaks stale/inaccessible data, overstates authorized/unexpired items, or silently misreports truncated count. | References only; read-time hydration/auth for every list/count/`activity:new`; shared predicates; 90-day logical cutoff; omit deleted/deletedFor/blocked/removed/expired; bounded 500-candidate count with explicit `unreadCountComplete` lower-bound contract and UI `count+` (no false dot on incomplete zero); tests authorization/expiry/cap/overflow display. |
| R3 | Activity inconsistency/duplication or opaque failures: no transactions, hook retries, concurrent processing, source coupling, sensitive logging risk. | Source first; awaited idempotent upsert + unique `(recipient,dedupeKey)` + one bounded retry; stable keys; duplicate 11000 = deduped success, not failure; only new row emits; Activity failure doesn't block source/emits nothing; refetch recovers missed socket events only; fixed Pino events/allowlisted fields track type/source/sourceId/attempt/outcome/error code with no content or secrets. Tests failure/concurrency/duplicate/retry/log privacy. |
| R4 | Read/unread regressions or inconsistent two-document state across `read_messages`, `POST /read`, manual unread, cross-tab, retries. | Section 5.2.1 explicit standalone protocol: Room cursor monotonic first, preference clear+revision single-doc second; partial failure truthful/no event/retry-only repair (refetch never repairs); targeted updates preserve unrelated fields; concurrent preference ops serialize; active-room UI hides mark unread; no automatic stale retry; full GET equal-revision count reconciliation; tests cursor/preference failure injection, concurrency, stale retry/response, refetch, cross-tab, existing receipts. |
| R5 | Notification gap: moving `useNotifications` global can duplicate listeners or expose non-Chat events incorrectly. | Single mount in authenticated shell inside RoomsProvider; remove ChatPage mount; unsubscribe on unmount; mute/device prefs gate; mention dedupe via `mentionedUserIds`; tests non-Chat route, Chat<->Friends navigation, mute, mention, multiple tabs. |
| R6 | Missed-call false positives/negatives due limited in-memory call architecture and no delivery acknowledgement. | Narrow rule to caller `call:end` before `acceptedAt` **and** `incomingOffered=true` (key `call:incoming` emitted to >=1 connected callee socket); add both in-memory flags; exclude offline/no-socket cancel, reject, disconnect, accept-then-end, restart, callee-end; no call history/ack/timeout; document offered != browser receipt; tests online/offline paths; owner decision D4 confirms limitation. |
| R7 | Global message search leak or Quick Switcher rate-limit/stale result issues. | WS5 fixes `/messages/search` to exclude system/deletedFor/blocked; debounce/abort/cache/limit 5/no requests <3; partial per-provider error/429; no `/rooms/public` calls; no new search endpoint; tests visibility and rate/abort/stale. |
| R8 | Quick Switcher overlay/combobox accessibility or focus bugs; shortcut stacking. | Reuse managed Modal/Dropdown; one shell shortcut; `hasOpenModal()` guard; valid aria-activedescendant; tests keyboard/focus/return/reduced motion/390-768-1440. |
| R9 | Anchored deep links regress latest pagination or loop on gone targets. | Additive context endpoint; anchored mode isolated; latest unchanged; 404 fallback latest+toast; validate query/clear stale; tests older/deleted/blocked/latest/Jump-to-latest/send/query clearing. |
| R10 | Socket real-time leak after leave/removal. | Shared server helper forces affected user's sockets out of room + `conversation:removed`; cleanup calls on leave/removal/delete/account; verify removed socket receives no further room events; tests all paths. |
| R11 | Shared-file merge conflicts/contract drift. | Freeze WS1; ownership/merge matrix; providers expose selectors; route mount is `server/src/index.ts` (correcting nonexistent `app.ts` assumption); sequential WS4/WS5 edits. |
| R12 | Notification/mute semantics create a second preference system or fail to stop push. | Room mute only in ConversationPreference; server filters room message/mention pushes; client checks mute for toast/sound/browser; device-local settings and auth email untouched; Activity unaffected; tests push mock/client mute. |
| R13 | Missing/inaccurate i18n, hardcoded shortcut, layout overflow in fr/pt-BR/es. | All four locales authored per PR; namespace parity/interpolation tests; no hardcoded `⌘K`; French long-label checks at 390/768; marketing copy only delivered capabilities. |
| R14 | Existing tests/selectors break due DM trash menu, Sidebar keycap/listener, global notification move, search behavior. | Update only intentionally affected tests; retain coverage; run full suites per stage; preserve existing behaviors except documented visibility/move corrections; reviewer checks selector diffs. |
| R15 | `/activity` hosted direct load/noindex failure. | Both Netlify+nginx fallback/noindex; config guard + `verify-seo` fixtures; local dist simulation where available; report hosted runtime limitation if tools absent. |
| R16 | Retention/privacy expectations differ; TTL not immediate; Activity best-effort can miss events; logs may leak sensitive data. | 90-day logical cutoff + TTL physical backstop; read-time auth primary; account/room cleanup best-effort; explicit best-effort Activity limitation; owner decisions D5/D9; no content snapshots/export; Activity logs use allowlisted IDs/type/outcome/error code only, tested for no content/token leakage. |
| R17 | Multi-tab/offline/session state stale or cross-user cache leaks; stale requests overwrite newer intent. | Revision-ordered client state; dedupe IDs; full GET sequence guards/equal-revision count reconciliation; refetch on reconnect/online/focus; reset on auth user change; ignore stale in-flight/lower revision; no auto retry; explicit server-arrival last-write semantics per field; server auth scoping; tests user switch/offline/two-tab/stale/retry. |
| R18 | Scope creep into excluded call/feed/notification/design-system/search infrastructure. | Explicit exclusions; WS4 gate; WS5 reduced scope; stop/report on critical dependency; no new dependencies/tokens/transactions. |
| R19 | Out-of-order `activity:read`/POST read responses or concurrent tabs/devices cause false count confirmation, artificial increment/decrement, or overwrite of newer state; contracts lack a monotonic read revision. | WS4 treats read payloads as monotonic read-state (`ids`/`through`) + invalidation only; confirms count only via eligible GET/list snapshot under auth-generation/request-sequence/unchanged safety-point epoch guards; single-flight GET (one in-flight + at most one pending); stale/never-confirmed on failure; no local `+1`/`-1`; auth reset ignores late responses; documented limitation and future revision as separate decision; concurrency/out-of-order/coalescing tests per WS4 Sections 3.2.2-3.2.3 and 5.1. |

---

## 14. Open Decisions and Owner Confirmations

Recommended working defaults let implementation start; only items marked Blocking need an explicit answer before that workstream. Changing a default requires recording contract/UI/test impact before coding.

| ID | Decision | Recommended default | Needed by | Impact if changed |
|---|---|---|---|---|
| D1 | **Scope/capacity:** Option A staged (WS1-WS4 committed, simplified WS5 gated) or Option B. | **Option A staged.** WS1-WS4 committed; WS5 only after WS4 gate if green/capacity approved. | Before WS1 kickoff (**Blocking** scheduling) | Option B removes Quick Switcher/search fix/marketing copy change, applies honest shortcut/copy fallback (~0.5-1 day), saves ~2-3 person-days, leaves UX-02 unresolved. Option A 17-23 person-days vs B 15-20. |
| D2 | **Activity taxonomy:** five directed types; mention group-only; reply distinct unless already mentioned; no direct generic, friend_accepted, group invites, reactions/system/admin. | **Approve five types/rules.** Label `group_added` "added you"; no friend_accepted/group invite because no flows; Activity not a second message feed. | Before WS2 contracts/hooks (**Blocking** WS2) | Adding types expands schema/copy/tests/hooks; adding ordinary messages turns inbox into feed; removing type reduces hooks/UI and docs. |
| D3 | **Mute/channel semantics:** room mute suppresses push/toast/sound/browser fallback, including mentions; keeps unread counts and Activity; no timed mute; device-local prefs remain; no new global notification prefs. | **Approve indefinite room mute across interruptive channels.** Activity always records; mention:new still emitted for Activity/client but muted client doesn't toast/sound; server push filtered. | Before WS1 push filter (**Blocking** WS1) and WS3 client | Timed mute needs fields/UI/expiry; "mentions override room mute" adds recipient-specific push/notification logic; must not alter unread/Activity. Friend pushes unaffected. |
| D4 | **Missed-call definition/limits:** only caller explicit `call:end` before accept **and** `call:incoming` emitted to at least one connected callee socket (`incomingOffered=true`); add accepted/offered in-memory flags; exclude offline/no-socket cancel, reject, callee-end, disconnect, no-timeout, accept-then-end, restart; no delivery ack/call history. | **Approve narrow observable-offer definition.** One missed_call per offered call for callee; click opens DM only. "Offered" means emitted to a connected socket, not proven browser receipt/visibility. | Before WS2 missed-call hook (**Blocking** WS2) | Logging offline/disconnect/timeout/declines or true delivery requires client ack, persistent call state/lifecycle and new models/UI out of scope; if crash/delivery coverage required, WS2 expands substantially. |
| D5 | **Activity retention/cleanup:** 90-day TTL; read-time auth primary; best-effort cleanup; no export/archive; no content snapshots. | **Approve 90 days/no export.** Activity is transient inbox; messages remain durable record. | Before WS2 production deploy (owner/privacy during WS2) | Different period changes TTL index; export needs storage/UI; immediate deletion needs purge job; snapshots create privacy risk. |
| D6 | **Archive/read consistency semantics:** archive hides active list until unarchive; no auto-unarchive; archive does not mark read or trigger read-on-open; archive/mute do not affect unread counts; unread preserves lastReadAt/counts; mark unread hidden when active in the current tab and available for eligible inactive/archived conversations; concurrent read/unread follows Section 5.2.1 (last successfully committed `ConversationPreference` write determines effective `markedUnreadAt` and revision; no initiating-tab precedence); partial two-doc failure is truthful/no event, no refetch repair, no automatic background retry; archived preserves pinned, unarchive restores. | **Approved by product owner (2026-12-30): semantics + standalone consistency boundary.** Archived view in-sidebar, archived entry shows unread hint, no new route; accept non-atomic cross-doc partial failure with documented retry. | Before WS3 (**Resolved** - approved 2026-12-30) | Auto-unarchive changes ordering/expectations; archive=read conflicts counts; active-room server presence/transactions/expectedRevision add new state/infra/conflict UX; archived route adds hosting/IA. |
| D7 | **Activity IA:** five primary bottom-nav destinations preserved; Activity via desktop rail utility, Chat header/sidebar bell, own-Profile utility below lg; separate Activity badges (distinct from conversation messages and friend requests). | **APPROVED (2027-01-01) - utility placement.** No sixth bottom-nav cell; bottom navigation keeps exactly the five primary destinations. Approval does not authorize implementation. | Resolved before WS4 navigation wiring (**APPROVED 2027-01-01**); WS4 plan revised accordingly (Stage 0 audit corrections applied 2027-01-02) and awaits Stage 0 re-review/approval before implementation. | Sixth bottom-nav cell pressures 390 touch/Phase 3 IA; moving to primary nav needs design/touch/contrast review and is out of approved scope. |
| D8 | **Quick Switcher scope:** local conversations (incl. groups/archived), people, messages, non-destructive navigation + Mark all Activity read commands; no public-group search or Discover preview deep link; no destructive commands; person creates DM only on explicit activation; if WS5 cut, honest copy fallback. | **Approve reduced scope.** Public group discovery remains in Discover; no `/discover/groups?group=` contract. | Before WS5 start / WS4 gate | Adding public groups reintroduces `/rooms/public` rate-limit/preview URL work; adding destructive/quick-create commands expands auth/confirmation/a11y risk; deferring WS5 supported by B. |
| D9 | **Activity reliability/observability level:** accept best-effort awaited Activity writes (no transactions/outbox; source authoritative; reconnect recovers only missed events; bounded authorized count with explicit completeness/lower-bound; existing Pino allowlisted structured failure/retry/duplicate logs, no monitoring provider) vs require guaranteed persistence/exact unbounded count. | **Accept best-effort derived Activity + bounded count completeness + Pino logging contract** for Phase 4; document limitation; no replica-set/outbox/monitoring scope. | Before WS2 implementation (**Blocking** WS2) | Guaranteed consistency requires replica set/transactions or durable outbox + reconciliation worker/monitoring; exact unbounded counts scan the full unread window; monitoring needs infrastructure; separate approved plan required. |
---

## 15. Effort, Sequencing and Release Gates

### 15.1 Effort estimate

Person-days include implementation, tests and PR review follow-up for one senior full-stack engineer familiar with the repo. Excludes stakeholder wait, external translation/legal review and optional hosted infra setup. No new dependency cost.

| Workstream | Estimate (person-days) | Complexity | Main uncertainty |
|---|---:|---|---|
| WS1 - contracts, preferences/read, revisions, user-targeted events, socket-leave, push mute | 4-5 | High | Multi-tab delivery + two-doc partial-failure protocol/read-receipt races + socket-leave correctness without breaking existing chat. |
| WS2 - Activity model/API/hydration/hooks, narrow missed call, context endpoint | 4-5 | High | Read-time auth/bounded count completeness, best-effort dedupe/failure/logging, observable-offer call edge cases. |
| WS3 - client conversation state, global notification bridge, menu/sections/confirmations | 4-5 | Medium-High | Moving notifications globally without duplicates/regressions; optimistic queue/revision ordering; responsive a11y. |
| WS4 - ActivityProvider/page/nav, anchored deep links, hosting config | 3-4 | Medium-High | Anchored history without regressing latest pagination; live buffering; mobile entry placement. |
| WS5 - reduced Quick Switcher, shortcut helper, message-search visibility fix, copy alignment | 2-3 | Medium | Combobox a11y/focus, debounce/abort/rate-limit with two endpoints, small search visibility regression. |
| Release/integration contingency | 0-1 | - | Full regression, two-account E2E stabilization, final diff review. |

- **Option A total:** 17-23 person-days (raw WS sum 17-22 plus up to 1 release contingency day).
- **Option B (WS1-WS4 plus honest shortcut/copy fallback, WS5 deferred):** 15-20 person-days (raw 15-19 plus 0.5-1 day fallback/contingency).
- **Calendar:** one engineer ~4-5 weeks Option A (~3.5-4 weeks Option B); two engineers can parallelize WS2/WS3 after WS1 and target ~3 weeks Option B/~3.5 weeks Option A with no contingency. Audit's 2-3 week window is realistic only for Option B with two engineers/no contingency; don't compress verification.
- **Cost drivers:** WS1/WS2 realtime/auth/reliability cannot be safely shortened; WS5 is the only clean cut line and is last.

### 15.2 Delivery sequence and objective gates

| Gate | When | Pass criteria | If not green |
|---|---|---|---|
| G0 - Start | Before WS1 branch | D1/D3 working defaults approved (others before named gates); clean baseline current HEAD `35df349` (app behavior `fba7b60`); baseline checks recorded; canonical plan reviewed; Section 5.2.1 contract outline frozen. | Resolve decisions/scope; don't parallel-code against unstable contract. |
| G1 - WS1 exit + early smoke | After WS1 PR | Contracts compile; preference/revision/read/unread/auth/index tests including partial-failure ordering/retry/refetch/concurrency/stale responses; multi-socket non-open-room delivery and socket-leave tests; push mute; existing suites; early two-account smoke (non-active message, leave stops events). | Fix before WS2/WS3; amend contract in focused WS1 follow-up. |
| G2 - WS2 exit | After WS2 PR | Activity indexes/TTL/logical-cutoff/dedupe/hydration/auth/bounded unread count+completeness/pagination/read/failure-isolation/log-privacy/retry tests; all five hooks + narrow observable-offer missed call; context endpoint auth; routes; cleanup. | WS4 cannot start; WS3 may continue (independent). |
| G3 - WS3 exit | After WS3 PR | Conversation controls/revision/snapshot-reconciliation/partial-read tests; global notification bridge on non-Chat route/no duplicates; mute; read/cross-tab; leave/delete; 390/768/1440/a11y; WS3 E2E. | WS4 cannot start; fix before shell/Chat integration. |
| G4 - WS4 release gate | After WS4 PR | Activity provider/page/nav/deep-link/hosting/count-completeness and read-concurrency/order tests + required repo checks; two-account E2E; existing suites green; Option B release note. Decide WS5 go/no-go (D8). | Don't start WS5. Fix WS4; if capacity cut, apply honest shortcut/copy fallback and ship B. |
| G5 - WS5 exit | After WS5 PR (if approved) | Quick Switcher helper/orchestration/dialog/activation tests; search visibility fix tests; no request <3 chars; modal-stack guard; no hardcoded keycap; four-locale honest copy; full checks/E2E green. | If not green at stop date, defer WS5; keep Option B + fallback; never ship partial/misleading shortcut. |
| G6 - Release verification | Before merge/deploy completion | Final diff against exclusions; all commands in 12.5 executed/reported; no secrets/credentials; hosting caveat honest; rollback notes. | Hold until resolved/documented accepted limitation. |

**Gate status as of 2027-01-02:** G0/G1 historical complete; G2 complete (WS2 implemented, 8 suites / 55 tests pass, server build passes); G3 complete (WS3 implemented, targeted client suites and WS3 E2E pass; see `PHASE-4-WS3-PLAN.md` Section 20); G4 remains pending - next workstream is WS4 (`docs/design/PHASE-4-WS4-PLAN.md`), whose plan was documentarily revised 2027-01-01 and received the Stage 0 audit documentary corrections on 2027-01-02 and awaits Stage 0 re-review/approval before any implementation authorization (Stage 0 audit executed client typecheck with explicit tsconfig and 3 client test files / 72 tests, both passed; lint/build/complete suites/E2E were not executed in that audit); D7 is **APPROVED (2027-01-01)** without authorizing implementation, D5 remains pending for deploy, and D8/WS5 go-no-go remains pending for G4; G5 remains gated; G6 remains pending until WS4 release verification/deploy documentation.

**Deployment/rollback:**

- Additive: new collections/indexes, endpoints, optional room field, events, `/activity`; no migration/backfill. Server WS1+WS2 can deploy before clients (old clients ignore unknown fields/events). Rollback keeps additive data/indexes; no destructive drop commands.
- Existing socket message/read-receipt protocol remains compatible; new client requires server endpoints. No feature-flag/analytics infra; WS4 gate is control point. WS5 fallback is small Sidebar shortcut/keycap + Home/Features copy hotfix passing locale/client tests.

---

## 16. Readiness Checklist

### 16.1 Pre-implementation (G0)

Historical pre-WS1 checklist retained for audit; baseline references (`35df349`/`fba7b60`) are superseded by the Implementation Status block above and the workstream reconciliations. Items below are not retroactively re-checked; executed workstream evidence is tracked in 16.2 and Section 17.

- [ ] Plan reviewed; Option A staged (or B) approved; D1-D9 defaults/answers recorded (D1/D3 before WS1; D2/D4/D9 before WS2; D6 approved by product owner 2026-12-30 before WS3; D7 **APPROVED 2027-01-01** before WS4 navigation wiring; D5 pending deploy; D8 pending before WS5/gate).
- [ ] Working tree clean at agreed baseline (current HEAD `35df349`; app behavior `fba7b60`); current commit and baseline checks recorded.
- [ ] Canonical handoff is tracked `docs/design/PHASE-4-PLAN.md`; ignored `.opencode/plan` copy is absent/not used as a synced duplicate.
- [ ] No new dependency, design token, analytics, search backend, notification provider, transaction/outbox/monitoring infrastructure approved without report.
- [ ] Shared contract outline (`ConversationPreferencesPayload`, `ConversationStatePayload` with `revision`, `ConversationMessageEvent`, `Activity*` incl. `unreadCountComplete`, `MessageContextPayload`, event names/payloads) reviewed/frozen.
- [ ] Section 5.2.1 standalone consistency protocol reviewed/frozen: cursor-first monotonic Room update, single-doc preference second, partial-failure truth/no event/retry-only repair, no auto retry, full GET equal-revision reconciliation; guaranteed vs best-effort boundary accepted.
- [ ] Activity count bound (500 candidates + lookahead, 90-day logical cutoff, shared auth predicates, lower-bound `unreadCountComplete=false` display contract), Activity read concurrency/ordering limitation (no server revision/watermark; read payloads only invalidate; GET-confirmed counts under auth/sequence/epoch guards; stronger revision is a separate future decision) and missed-call observable-offer condition reviewed.
- [ ] Activity Pino log allowlist/privacy contract reviewed: duplicate 11000 deduped vs actual failure, retry outcomes, type/source/sourceId/outcome/error identity, no content/secrets.
- [ ] Target MongoDB compatible with unique/TTL indexes; index creation path/test DB confirmed; no backfill; standalone limitation acknowledged (no transactions).
- [ ] Auth/authorization matrix reviewed: preferences own user; room participant; Activity recipient/read-time auth for five sources; blocked/deleted/member rules; search visibility fix; socket-leave on removal; error/status conventions.
- [ ] Shared-file ownership/merge order acknowledged; route mount file is `server/src/index.ts`; no parallel edits to owned files; `useNotifications` global move and search fix scheduled in correct WS.
- [ ] Four-locale owners ready; new namespaces/marketing copy scheduled; no hardcoded `⌘K`.
- [ ] Design primitives confirmed: `Modal`, `DropdownMenu`, `ConfirmDialog`, `ToastProvider`; only read-only `hasOpenModal()` added; no token changes.
- [ ] Hosting `/activity` config plan (Netlify+nginx fallback/noindex + guard/verify fixtures).
- [ ] Two-account E2E fixture strategy against seeded `e2eServer.ts` using baseline/delta/cleanup and no automatic fixture changes (any `e2eServer.ts` change requires separate owner approval); supplied manual credentials never written to repo/plan/logs.
- [ ] Scope exclusions Section 3 acknowledged (no in-call chat/dock/PiP/audio selection/visualizer/latency, no call history/persistent calls, no invite/friend-accepted Activity, no public groups in Quick Switcher, no new feed/social graph, no new notification provider/prefs, no transactions/outbox, no broad redesign/refactor/tokens).

### 16.2 Workstream exits (executed evidence)

- [x] **WS1:** implemented at `09b6657`; `conversationPreferences`/`conversationRealtime`/`conversationMembership`/`conversationSmoke` server suites pass (4 files / 21 tests re-run 2027-01-01); WS1 contracts consumed unchanged by WS2/WS3; original G1 review/early-smoke evidence is historical and not re-executed by this reconciliation beyond the recorded suites.
- [x] **WS2:** implemented at `a357c69`/`0cea5aa`; all 8 WS2 server suites pass (8 files / 55 tests on 2027-01-01) and server build passes; reconciliation and preserved limitations recorded in `PHASE-4-WS2-PLAN.md` Section K.
- [x] **WS3:** implemented through `2907bce`; targeted client suites (19 files / 300 tests), full client suite (138 files / 1092 tests), typecheck/lint pass and E2E 13/13 rerun (with transient `E2E-CONV-6` note) recorded in `PHASE-4-WS3-PLAN.md` Section 20; reconciliation and contract-deviation note (narrow `server/src/socket/shared.ts` mention sender `_id` + e2e seed, no shared-type/contract redesign) recorded there; G3 green subject to recorded E2E flake note.
- [ ] **WS4:** ActivityProvider/Page all states/filter/pagination/live-buffer/mark-read; exact vs incomplete count+ badge/accessible label; Activity read concurrency/order transitions (invalidation-only read payloads, single-flight GET, epoch/sequence/auth guards, stale never confirmed, no artificial +/-); five target deep links; anchored context/latest regression/Jump-to-latest/404/query clearing; nav entries/badges/no sixth bottom-nav; hosting config + local static/verify-seo; four locales; two-account E2E.
- [ ] **WS4 gate:** all required checks green or documented limitation; Option B release candidate approved; WS5 go/no-go + D8 recorded; fallback applied if deferred.
- [ ] **WS5 (if approved):** platform helper/shortcut/modal-stack/focus; orchestration 0-2/3+/abort/cache/no `/rooms/public`/partial errors; combobox a11y; activation conversation/command/person/message; server search visibility fix tests; no hardcoded keycap; marketing copy accurate four locales; responsive/locale E2E.

### 16.3 Final verification/release (G6)

- [ ] `npm --prefix server run build` and `npm --prefix server test` executed/passing.
- [ ] Client type check, lint, tests executed/passing.
- [ ] Client build and `verify:seo` executed with local setup/passing, or hosted limitation explicitly reported (never claimed as passed).
- [ ] Playwright E2E executed/passing incl Phase 4 two-account/multi-session/reconnect/concurrent/duplicate, 1440/768/390, locale, keyboard/reduced-motion, search visibility, existing regressions.
- [ ] Existing touch-target/contrast/navigation/hosting/i18n suites pass; no new skips/flaky retries hidden/failures waived without record.
- [ ] Manual smoke with two real accounts confirms non-active unread/notifications, mute, archive/pin/unread, Activity five types/deep links/read sync (offered-call cancel vs offline cancel), reconnect, socket-leave, Quick Switcher if shipped; supplied accounts interactive only.
- [ ] Final diff focused: exclusions respected, no secrets/credentials/JTWs in logs/files, no unrelated refactor, no new dependency/token/route except `/activity`, no sixth bottom-nav item, copy truthful.
- [ ] Rollback/ops note ready: additive collections/indexes remain; no destructive drops; server-before-client deploy order; TTL index verified after deploy.
- [ ] Single canonical tracked plan `docs/design/PHASE-4-PLAN.md` contains final approved Revision 3 content; no ignored `.opencode` mirror is presented as handoff; implementation report states changes/files/decisions/checks/limitations honestly.

---

## 17. Implementation Reconciliation (2027-01-01)

### 17.1 Current integrated state

- **WS1** (`09b6657`): implemented; `conversationPreferences`/`conversationRealtime`/`conversationMembership`/`conversationSmoke` server suites pass (**4 files / 21 tests**, re-run 2027-01-01); contracts frozen and consumed unchanged by WS2/WS3. G1 historical complete.
- **WS2** (`a357c69`, `0cea5aa`): implemented; all 8 Activity/message-context server suites pass (**8 files / 55 tests**, 2027-01-01); server build passes. Reconciled with preserved limitations in `PHASE-4-WS2-PLAN.md` Section K. G2 complete.
- **WS3** (`2ada6f7`..`2907bce`, HEAD `2907bce34733ed754a6e7c1395f2cfa5fb06f8ca`): implemented; targeted client suites pass (**19 files / 300 tests**); full client suite passes (**138 files / 1092 tests**, 2027-01-01); client `tsc -b` and `npm run lint` pass; WS3 E2E `phase4-conversation.spec.ts` rerun **13/13 passed** after one earlier transient `E2E-CONV-6` failure (isolated rerun and full rerun passed without source change; recorded as timing-sensitive flake). Reconciled in `PHASE-4-WS3-PLAN.md` Section 20. G3 complete with recorded caveat.
- **Deviation recorded:** WS3 included narrow integration fixes outside pure client-only scope (`server/src/socket/shared.ts` adds missing `sender._id` to `mention:new` to match the declared shared type; E2E seed users in `server/src/e2e/e2eServer.ts`; `modalManager` Escape guard for menus; `.gitignore` plan exception). No shared-type/contract redesign or new dependency/token/route.
- **WS4:** plan at `docs/design/PHASE-4-WS4-PLAN.md`, documentarily revised 2027-01-01 including Activity read concurrency/ordering correction (read payloads are read-state + invalidation; count confirmed only by eligible GET/list snapshots under auth/sequence/epoch guards; contract limitation documented) and 2027-01-02 with the Stage 0 audit corrections (verified typecheck command with explicit `client/tsconfig.json`; code baseline `2907bce` vs audited documentary HEAD `663afe3` with diff limited to `.gitignore`/docs; absent Activity/context type re-exports belong to Stage 1; Sidebar search migrated to canonical `?message=` URL with legacy hash cleanup and sequenced scroll/focus/reduced-motion; AuthProvider `appKey`/async SocketProvider single-listener tests; E2E baseline/delta isolation without automatic `e2eServer.ts` changes; expanded test matrix and D7 surface conditionals). Stage 0 audit executed typecheck (passed) and 3 client test files / 72 tests (passed); lint/build/complete suites/E2E were not executed in the audit. Not implemented. Next workstream (G4 pending); D7 **APPROVED (2027-01-01)** does not authorize implementation; Stage 0 re-review/approval pending before implementation authorization. D5 pending for deploy; D8 pending for G4.
- **WS5:** gated; not started; requires green G4, D8 approval and capacity. Fallback if deferred is a separate recorded change.

### 17.2 Preserved limitations

- No real push/OS notification delivery, physical-device/network switching, hosted deployment direct-load verification, or manual visual review is claimed as automated; automated theme/touch/E2E checks passed where recorded.
- Activity remains best-effort derived data with no transactions/outbox/workers; reconnect refetch recovers missed socket events only, never failed writes. `missed_call` requires an observable server-side offer to a connected callee socket (not proof of browser receipt). `unreadCountComplete: false` is a lower bound. Activity read/count payloads carry no per-user monotonic revision, global read-mutation sequence, or watermark; WS4 treats `activity:read`/POST read responses as read-state + invalidation and confirms count only via eligible GET/list snapshots, so immediate linearizable cross-device count is not guaranteed (residual lag until event/reconciliation/refetch; stronger ordering requires a separate future contract decision). TTL is a physical backstop behind the 90-day logical cutoff. No content/name snapshots, export, or archive. `group_added` Option A retains the dedupe row across leave/removal hidden by read-time authorization.
- Partial read failures remain truthful with no automatic stale retry; refetch does not repair failed read markers/writes.
- Client production build/`verify:seo`/hosted `/activity` verification remain pending/unexecuted for WS4 (WS4 owns `/activity` hosting config and its verification).

### 17.3 Risk and decision summary

**Confirmed facts (verified in repository at `2907bce`):**
1. WS1/WS2/WS3 code, shared contracts, Activity/context backend, shell providers/notification bridge, conversation sections/menus/read-on-open, hosting guards for existing private routes, and E2E infrastructure are integrated.
2. No Activity client service/provider/page/route/namespace exists; `/activity` is absent from `netlify.toml`, `nginx.conf`, `verify-seo.mjs`, and `hostingConfig.test.ts`; navigation has 5 primary destinations + Settings utility and no Activity entry; `ChatPage` does not read `?message=`.
3. Targeted WS1/WS2 server tests, server build, client typecheck/lint, targeted client suites and WS3 E2E rerun pass; one transient E2E-CONV-6 failure occurred without source change and is recorded.

**Risks requiring implementation safeguards (primarily WS4):**
- Incomplete Activity count rendered as exact or false unread indicator; duplicate/stale count requests; out-of-order `activity:read`/POST responses or concurrent tabs causing false confirmation/artificial +/-; read failure blocking navigation; deep links regressing latest pagination/read-on-open/receipts/virtualization scroll; replace loops or stale `?message=`; nested interactive/hover-only rows; live insertion duplication; mute/archive/read coupling regression; `/activity` hosting fallback/noindex missing on one platform or breaking real 404s; shared-file conflicts with WS5; locale/responsive gaps. Each has explicit safeguards/tests in `PHASE-4-WS4-PLAN.md` Sections 3, 4 and 7.2.
- E2E timing sensitivity (as seen in one `E2E-CONV-6` run) requires deterministic waits and isolated reruns to distinguish flake from regression before recording pass evidence.

**Owner approvals and decisions:**
- **D7 - APPROVED (2027-01-01):** Activity IA utility placement confirmed: desktop rail utility, Chat header/sidebar bell, own-Profile utility below `lg`; Activity badges separate from conversation messages and friend requests; bottom navigation keeps exactly the five primary destinations with no sixth cell. Approval is a plan decision only and does not authorize implementation.
- **D8 + WS5 go/no-go (at G4, still pending):** approve reduced Quick Switcher scope and WS5 start after green WS4 gate, or defer WS5 and apply the recorded honest shortcut/copy fallback as a separate change.
- **D5 (deploy-time, still pending; not a WS4 code blocker):** owner/privacy confirmation of 90-day Activity retention/TTL and best-effort/no-export policy before production deploy.

No other decisions are reopened: D1, D2, D3, D4, D6, D7, D9 remain approved/resolved as recorded.