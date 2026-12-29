# Phase 4 - Conversation Control, Activity Inbox & Global Quick Switcher

**Status:** Revision 2 - critically reviewed and refined (not implemented)
**Date:** 2026-12-29
**Source plan reviewed:** `docs/design/PHASE-4-PLAN.md` (moved from `.opencode/plan`; ignored by git per `.gitignore`)
**Revised plan path:** `C:\Users\caiqu\.opencode\plan\PHASE-4-PLAN.md`
**Scope:** Per-user conversation management, a persisted Activity Inbox with deep links, and a global Ctrl/Command+K Quick Switcher.
**Constraints:** Build on committed Phases 0-3 at `fba7b60`; preserve existing real-time, auth/authorization, i18n (`en`, `es`, `pt-BR`, `fr`), semantic tokens, light/dark contrast, WCAG 2.2 AA, 44 px targets and 1440/768/390 layouts. No new runtime dependency is required.

---

## Revision Log - Why the Original Plan Changed

Each correction below records the original issue, the revised decision, the reasoning, and the affected workstreams/tests. Correct content from the original plan is preserved; corrections are also reflected in the relevant sections below.

| # | Original issue found in code/plan review | Revised decision and reasoning | Affected workstreams / tests |
|---|---|---|---|
| R1 | Conversation state had no ordering token. REST responses and `conversation:*` socket events could arrive out of order and overwrite newer state. | Add a monotonic `revision` per `(userId, roomId)` to `ConversationPreference` and `ConversationStatePayload`; increment on every preference/read/unread/receipt state change; clients apply only newer revisions and refetch on gaps/reconnect. Drop the unused speculative second preference index. | WS1, WS3; revision/ordering/race tests |
| R2 | Read semantics were ambiguous: client `markRoomRead` is local-only, `read_messages` updates `readBy`/`lastReadAt`/`ReadLog` after 800 ms, and `POST /read` risked fighting it. Manual unread while a room is open across tabs was contradictory. | Preserve `read_messages` as the per-message receipt/read-log path and `Room.lastReadAt` as the unread-count cursor. Add shared read helper used by `POST /rooms/:id/read` and `read_messages`; both advance `lastReadAt` monotonically, clear `markedUnreadAt`, and emit `conversation:updated`. Server does not track which room is "open"; UI hides Mark unread for the active room in that tab, and read activity from any tab/device wins for that user. Cover cross-tab races explicitly. | WS1, WS3; read/unread/race and two-tab tests |
| R3 | Activity write reliability was overstated. The codebase uses standalone MongoDB (no replica set/transactions in production config, tests or E2E) and `messageHandler` currently fires push/mention work asynchronously. The plan claimed refetch recovered lost Activity writes. | Do not introduce transactions, replica-set requirements or an outbox in Phase 4. Record Activity as an awaited, idempotent, bounded-retry write after source persistence and before `activity:new`; on failure log without blocking the source operation and emit nothing. Refetch recovers missed socket events only, not failed writes; Activity is an explicitly best-effort derived inbox whose source of truth remains messages/friendships/rooms. Replace synthetic `group_added` event IDs with stable dedupe keys. | WS2; failure-isolation, dedupe/concurrency, reconnect-scope tests |
| R4 | Unread Activity count could differ from the authorized list because read-time authorization omitted inaccessible rows. TTL/cursor behavior was not explained. | Compute unread count over authorized unread items (same hydration/auth helper as list), never a raw count. TTL deletion naturally lowers counts; keyset cursor by `(createdAt, _id)` does not require the cursor row to still exist, so TTL does not break pagination. | WS2; authorization, TTL, pagination tests |
| R5 | Critical notification gap: `useNotifications` is mounted only in `ChatPage`; non-Chat routes/tabs never mounted it. `conversation:message` was planned only for list state, so users outside Chat would get no toast/sound/browser fallback, while normal `message` events only reach joined rooms. | Move the single `useNotifications` mount to the authenticated shell (`AppLayout`/NotificationBridge) inside `RoomsProvider`. `conversation:message` becomes the minimal user-targeted message hint used by both rooms state and notifications; include `sender` summary, `preview`, `createdAt`, `mentionedUserIds`. Generic notification skips when the recipient is mentioned; existing `mention:new` remains the mention-specific toast/sound/browser path. Mute and existing per-device notification settings gate both. | WS1, WS3; global notification bridge, mute, mention dedupe tests/E2E |
| R6 | Missed-call detection was assumed reliable. `webrtcHandler` has no accepted state or ring timeout; reject, caller cancel, disconnect and callee disconnect all converge on `call:end`/`ended`; state is in-memory only. | Narrow `missed_call` to a server-observable transition: caller explicitly emits `call:end` while the call is still unaccepted (`acceptedAt == null`). Add `acceptedAt` set by `call:accept`. Do not log caller/callee disconnect grace, callee reject, accepted-then-ended calls, or server restarts. Document the limitation; no call-history model. | WS2; call lifecycle/classification tests |
| R7 | Quick Switcher reused `/messages/search`, which does not exclude `deletedFor`, system messages, or blocked direct rooms, and added public group search plus a new `?group=` preview deep link on Discover Groups. | Add a targeted visibility fix to existing global message search (exclude `type:system`, `deletedFor: user`, and blocked DMs). Remove public group search and the Discover `?group=` preview deep link from Quick Switcher; local conversations already include groups and Discover retains group discovery. Quick Switcher uses only local rooms/commands, `/users/search`, `/messages/search`; no new search API or second search architecture. Update marketing copy accordingly. | WS5 (plus WS3 provider consumption); search visibility tests, QS tests/E2E, copy parity |
| R8 | Leaving/removal only updated membership and room broadcasts; user sockets that had joined the room were not forced out, so a removed/left user could keep receiving room events until reload. | Add a small server helper to make a target user's sockets leave a room when they leave, are removed, delete a DM, or are removed with room deletion. Emit `conversation:removed` to that user's sockets and ensure existing room broadcasts no longer reach them. | WS1, WS2 cleanup calls; socket removal/authorization tests |
| R9 | Taxonomy rationale for `reply`, friend acceptance and group invitations was thin. | Keep `reply` as distinct when parent author is not already mentioned (one Activity per recipient; mention wins). Keep mentions group-only to match existing `triggerMentionNotifications` behavior. Do not add `friend_accepted` or group-invitation types: acceptance is a transient confirmation already covered by `friend:accepted` event/push and Friends list; no group-invite acceptance flow exists. | WS2; taxonomy/hook tests, owner decision D2 |
| R10 | Workstream/testing gaps: heavy integration only at WS4; `useNotifications` move and global search fix were missing; some tests assumed public groups or transactions. | Add early two-account realtime smoke after WS1 and before WS4; include NotificationBridge move in WS3; include search visibility fix and copy alignment in WS5; remove public-group/Discover tests; split automated vs manual verification. | WS1-WS5; Section 12 matrix |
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

- `ConversationPreference` stays a separate per-user collection; `Room.lastReadAt` and read receipts are preserved. Add `revision` for deterministic multi-tab ordering, not a second notification preference system.
- Activity is a derived, recipient-owned, best-effort inbox (no transactions/outbox): source collections remain authoritative; read-time authorization is mandatory; unread count counts only authorized items; stable dedupe keys; 90-day TTL as backstop.
- Notification responsibilities are explicit: Activity (persisted, not interruptive), `conversation:message`/`mention:new` (in-app toast/sound/browser fallback, now global via shell bridge), Web Push (server filtered by room mute), existing per-device settings (localStorage, unchanged), email (auth only, untouched). Room mute suppresses interruptive channels, not unread counts or Activity.
- Missed call is narrowed to caller-explicit cancellation before acceptance; rejects, disconnects, no-timeout, and restarts do not create Activity.
- Quick Switcher scope is conversations (including groups), people, messages and non-destructive commands. Public group discovery stays in Discover; no new `/discover/groups?group=` contract.
- Global message search gets a small visibility correction before Quick Switcher uses it: exclude system messages, `deletedFor` for caller, and blocked direct rooms.
- Removing/leaving a room makes that user's sockets leave the Socket.IO room, closing a real-time access leak.

---

## 2. Verified Current State (2026-12-29)

Repository baseline is clean at commit `fba7b60` (the Phase 4 plan document in `docs/design` is ignored by `.gitignore`). Findings below come from current source code, not the audit alone.

| Area | Evidence in current code | Planning implication |
|---|---|---|
| Conversation model | `server/src/models/Room.ts` has `participants`, `admins`, `lastReadAt: Map<userId, Date>`, `lastMessageAt`, room-wide `pinnedMessages`. No per-user pin/mute/archive/unread state. | Keep `lastReadAt` as read cursor; separate `ConversationPreference` with revision; distinguish conversation pin from message pin. |
| Room list and unread | `server/src/services/room.ts#getRoomsWithMeta` aggregates unread/mention counts after each room's `lastReadAt`, excludes sender/system/deleted/deletedFor, hides blocked direct rooms, returns rooms sorted by `lastMessageAt`. `RoomsProvider` caches rooms/unread locally and `markRoomRead` is local-only. | Batch-load preferences in one query; return authoritative state; server-backed read/unread and reconciliation. |
| Existing read flow | `ChatWindow` waits 800 ms then emits `read_messages` for visible unread messages; `readHandler` sets `readBy`, `lastReadAt` and `ReadLog`, then emits `messages_read` to room. `ChatPage` clears local unread immediately on selection. Messages set sender's `lastReadAt` and `lastMessageAt` asynchronously. | Preserve `read_messages` receipts/logs; add shared monotonic read helper + `POST /read` for manual unread/open cases; don't claim read_messages can clear a manual-unread marker. |
| Membership actions | `leaveGroupRoom` handles creator succession/admin requirement; `removeMemberFromRoom`; `deleteRoomService` removes DM membership or deletes room/messages; account deletion removes user messages/DMs/rooms and groups membership. | Reuse endpoints; add preference/Activity cleanup and force user sockets out of room on leave/removal/delete. |
| Activity sources | Mentions emit `mention:new` + push only for groups; friendship emits `friend:request`/`friend:accepted`/`friend:removed` and push; `addMemberToRoom` updates Room + system message + `room_updated`; calls are in-memory in `webrtcHandler` with `call:incoming/accepted/rejected/ended`, no accepted state/ring timeout, 7 s disconnect grace. | Persist only selected directed events after source persistence. Narrow missed call; no invite model exists; no call history. |
| Realtime delivery gap | `connectionHandler` joins a room only when the client emits `join`; `useChatSocket` does that only for the open room. Ordinary `message` is emitted with `io.to(roomId)`, so non-open rooms/pages do not receive it. `mention:new`/friend events use user socket IDs (`utils/socket.ts#emitToUser`, onlineUsers map). | Add lightweight user-targeted `conversation:*`/`activity:*` events; do not rely on room joins for list/Activity. Keep active room join for full messages/typing/receipts. |
| Notification architecture | `useNotifications` is mounted only in `ChatPage`; listens to `message`/`mention:new`; sound/browser/title prefs are device-local localStorage (`utils/notificationPrefs.ts`). Web Push subscriptions are per user; `triggerPushForRoom`/`triggerMentionNotifications`/friend flows call `sendLocalizedPush` with no room mute filter. Email exists only for account verification/email change, not chat. | Move `useNotifications` to the authenticated shell so non-Chat pages receive global `conversation:message`/`mention:new`. Keep per-device settings and email untouched; add server push filter for muted rooms; no second notification preference system. |
| Search assets | Existing authenticated endpoints: `GET /api/messages/search?q=&limit=` (global message search), `GET /api/users/search?q=&limit=` (min 3, no `@`, `searchLimiter` + `searchUserLimiter` 30/min), `GET /api/rooms/public?q=&sort=&limit=` (public groups, not already member, `searchUserLimiter`), `GET /api/rooms`, `POST /api/rooms/direct`. `/messages/search` matches any participant room and does not exclude `deletedFor`, system messages or blocked DMs. | Quick Switcher uses local rooms/commands + `/users/search` + `/messages/search` only. Add targeted visibility filters to `/messages/search`. Remove public-group search/preview deep link from Quick Switcher. No unified search endpoint. |
| Shortcut and copy | `Sidebar.tsx` has its own document keydown listener for meta/ctrl+k that only focuses sidebar message search; hard-coded `⌘K`; only works when Chat mounted. Marketing `home.json`/`features.json` promise "Smart search" and "quick commands". | Remove Sidebar listener/keycap; add single authenticated-shell Quick Switcher and platform helper; update copy in all four locales to delivered behavior. |
| Navigation and IA | `navigation.ts` has five primary destinations + Settings utility; `AppRail` renders nav and utility Settings/Logout; below `lg` own Profile has Settings link (`ProfileSidebar`); `AppLayout` mounts `RoomsProvider`/`FriendsProvider`/BottomNav. | Preserve five primary destinations; add Activity utility entry (rail, Chat header/sidebar, own-Profile utility) and global providers; no sixth bottom-nav item. |
| Primitives | `Modal` + `useModalDialog` register with `modalManager` (focus trap, inert background, Escape stack, focus return, scroll lock). `DropdownMenu`, `Dialog`, `ConfirmDialog`, `ToastProvider` exist. `modalManager` has no `hasOpenModal()` check yet. | Reuse managed primitives; add only read-only `hasOpenModal()` guard for Quick Switcher. Do not redesign primitives/tokens. |
| Message history/deep links | `ChatWindow` accepts `highlightMessageId`; `MessageList` scrolls only if target is in loaded latest page. `ChatPage` passes ephemeral highlight state; no URL query. `getRoomMessages` supports `before`/`beforeId` pagination only. | Add `/chat/:roomId?message=:messageId` + `GET /api/messages/:roomId/context`; keep latest pagination untouched outside anchored mode. |
| Hosting/SEO | Phase 3 added explicit SPA fallback/noindex for private routes in `netlify.toml` and `nginx.conf`, with `hostingConfig.test.ts` and `verify-seo.mjs` private-route fixtures. | Add `/activity` to both configs and guard/verify fixtures; no public/prerender route. |
| Tests/infra | Vitest/RTL/supertest/Socket.IO tests, Playwright two-context E2E with `e2eServer.ts` (MongoMemoryServer, seeded Alice/Bob/Carol). MongoDB is standalone (no replica set/transactions). Phase 3 baseline recorded 126 files / 873 tests and Playwright 53/53. | Extend existing infrastructure; no transaction tests; add early two-account smoke and automated vs manual matrix. |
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
| `revision` | Number (integer, default 0) | Monotonic per `(userId, roomId)` state revision. Incremented on every preference, read, unread, or read-receipt state change that emits `ConversationStatePayload`. |
| `createdAt`, `updatedAt` | Date | Mongoose timestamps. |

**Indexes:**

- Unique `{ userId: 1, roomId: 1 }` - ownership boundary, idempotent upserts, batch lookup by `roomId: { $in: roomIds }`. No second speculative index: the server does not sort preferences and the client sorts merged room data.
- Upsert mutations must atomically `$inc: { revision: 1 }` alongside field changes (`findOneAndUpdate` with upsert and defaults); duplicate-key race on first creation is retried once. Read/unread and `read_messages` upsert to increment revision even if all preference booleans remain false.

**Ownership and cleanup:**

- Every query includes `userId = req.user._id`; a member can never read or mutate another member's preference.
- No TTL: preferences last while membership lasts. Delete preferences when a user leaves a group, is removed, deletes a DM, is removed by account deletion, or when a room is permanently deleted. Rejoining starts clean.
- Leaving/removal/DM/room deletion must also call the socket-leave helper so that user's sockets stop receiving room events immediately (R8).
- `Room.lastReadAt` remains the read cursor; `getRoomsWithMeta` computes actual message unread/mention counts unchanged. Effective unread UI = `unreadCount > 0 || mentionUnreadCount > 0 || preferences.markedUnread`.

### 5.2 Read and unread state transitions

- **Authoritative sources:** `Room.lastReadAt` determines message unread/mention counts; `Message.readBy` + `ReadLog` remain per-message read receipts; `ConversationPreference.markedUnreadAt` only adds a manual-unread marker. No data backfill.
- **Shared read helper:** both `read_messages` (after updating `readBy`/`ReadLog`) and `POST /rooms/:id/read` call one service helper that clears `markedUnreadAt`, advances `Room.lastReadAt.<userId>` monotonically (never moves backward), increments preference `revision`, and returns/emits authoritative `ConversationStatePayload`.
- **`read_messages`:** keeps marking message IDs read, respects room participant and message-in-room constraints, records `ReadLog`, emits `messages_read` to room, and emits `conversation:updated` to that user's sockets. This is the receipt path for visible messages.
- **`POST /rooms/:id/read`:** used on room activation (deduped once per activation) and when there is manual unread/no unread message to trigger `read_messages`; it advances `lastReadAt` and clears the marker, but does not write per-message `readBy`/`ReadLog`.
- **Mark unread:** `POST /rooms/:id/unread` sets `markedUnreadAt` if null, preserves `lastReadAt` and actual counts, increments revision, emits `conversation:updated`. The active-room UI hides this action. The server does not track open rooms across tabs/devices; if another tab/device performs a read action or visible receipt, that read clears the marker (read wins). This is the only consistent cross-device rule; no server-side active-room presence is added.
- **Ordering:** clients track the highest applied `revision` per room. REST mutation responses and `conversation:updated` use full state; older/equal revisions are ignored after applying once. A revision gap or reconnect/focus triggers `GET /api/rooms` refetch. `conversation:message` is a delta ordered by message `createdAt`/`_id` and deduped by `messageId`; it never overwrites preference state.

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
| `friend_request` | Friendship request actually created (`created === true` in `createFriendRequest`) | Request recipient | `friend_request:<friendshipId>` |
| `group_added` | `addMemberToRoom` succeeds for a newly added member (not public self-join) | Added member | `group_added:<roomId>:<userId>` (stable across retries/concurrency; one visible item per room/member while row exists; re-add inside TTL does not create a duplicate) |
| `missed_call` | Caller explicitly emits `call:end` while call is unaccepted (`acceptedAt == null`) | Callee | `missed_call:<callId>` |

**Taxonomy rationale:**

- `mention` only applies to group rooms, matching current `triggerMentionNotifications` which returns early for direct rooms.
- `reply` is distinct from `mention`: being replied to is meaningful without an `@` token and has its own copy/target. If the reply also mentions the parent author, only `mention` is created for that recipient; one item per recipient per message.
- `friend_request` is persisted; `friend_accepted` is not (existing `friend:accepted` event/push plus Friends list covers the transient confirmation). `group_added` is labelled "added you" because no group-invite acceptance flow exists.
- No direct-message/generic message/reaction/edit/delete/pin/admin/system/self-join Activity; those remain conversation unread/presence or transient room events.

**Indexes:**

- Unique `{ recipient: 1, dedupeKey: 1 }` - idempotent retries/duplicate hook protection.
- `{ recipient: 1, createdAt: -1, _id: -1 }` - keyset pagination.
- `{ recipient: 1, readAt: 1, createdAt: -1 }` - unread candidates/count.
- `{ createdAt: 1 }` with TTL `expireAfterSeconds: 90 * 24 * 60 * 60` - retention (Mongo TTL monitor is asynchronous; exact expiry is not guaranteed; read-time auth is primary, TTL is backstop).

**Consistency/reliability (no transactions/outbox):**

- Current MongoDB deployment/tests are standalone; transactions are unavailable without infrastructure change. Do not add replica set or outbox. Source write happens first (Message/Friendship/Room/system event), then Activity is recorded with awaited idempotent upsert (create; duplicate key 11000 => fetch existing/treated as success) with at most one bounded retry on transient error. Emit `activity:new` only when a new row was created/upserted; log failures without secrets and never block the source operation's success/ack.
- Activity is best-effort derived history. Reconnect/list refetch recovers **missed socket events**, not a failed Activity write. This limitation is explicit; source collections remain authoritative. Tests simulate Activity write failure and assert message still succeeds, no `activity:new`, and no false refetch claim.
- Duplicate hook calls/concurrent requests rely on unique `(recipient, dedupeKey)`; `group_added` uses stable room/member key rather than a per-request random event ID. Missed-call callId is unique in-memory for its lifecycle; `call:end` removes the call so repeated end is a no-op.

**Read-time authorization and hydration:**

- Store references only, never message content or name snapshots. On list/unread-count/`activity:new` hydration, batch-resolve current sources and omit invalid rows:
  - mention/reply: message exists, `deleted !== true`, `deletedFor` excludes recipient, room exists and contains recipient, direct room not blocked between participants; preview from current message truncated to 140 chars only after passing.
  - friend_request: friendship exists with matching requester/recipient; if pending and recipient is current recipient target `/friends?tab=incoming`, otherwise `/friends`; block hides it.
  - group_added: room exists, is group, contains recipient.
  - missed_call: room exists, is direct, contains recipient, direct room not blocked.
- Unread count is computed over **authorized unread items** using the same helper/batch scan, never a raw count of all `readAt: null` rows. When a room is removed/left, items immediately disappear from list and count even before cleanup/TTL. If row becomes accessible again (rejoin), still-valid unread rows may reappear; acceptable and auth-correct.
- Cursor pagination over raw descending rows scans up to three batches to fill a page; unauthorized rows are skipped, cursor is after last scanned row, and TTL deletion does not break cursor semantics because keyset queries only compare `(createdAt, _id)`.
- Best-effort cleanup on account deletion (recipient-owned and actor-owned), room permanent deletion, and group/DM removal (`recipient/actor` + room where appropriate). TTL remains backstop.

### 5.4 Existing collections and shared types

- `Room`, `Message`, `Friendship`, `User`, `PushSubscription`: no required schema migration. Active call state adds `acceptedAt` in memory only. Optional read helper may update existing lastReadAt map key safely; no data migration.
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

interface ActivityPagePayload {
  items: ActivityItemPayload[];
  nextCursor: string | null;
  unreadCount: number;             // authorized unread total, not page count
}
```

Server responses carry structured enums/references, never localized prose. Direct-room display names resolve from `otherUser`; group names/avatars from current Room. No Activity content snapshots.

### 6.2 Conversation state and management endpoints

| Method and path | Request | Success | Rules and effects |
|---|---|---|---|
| `GET /api/rooms` (existing) | None | `Room[]` including `preferences` and existing counts | Batch preference lookup (`userId`, `roomId $in`) no N+1; include archived rooms; base order unchanged; client groups/sorts. |
| `PATCH /api/rooms/:id/preferences` | Strict body with at least one of `pinned?`, `muted?`, `archived?` booleans; no unknown keys | `200 ConversationStatePayload` | ObjectId/participant check. Explicit values (not toggle). Set timestamp only on false->true; false clears. Upsert + `$inc revision`. No effect on others/system message. Emits `conversation:updated` to all caller sockets. |
| `POST /api/rooms/:id/read` | Empty body | `200 ConversationStatePayload` | Participant only. Shared read helper advances `lastReadAt` monotonically, clears `markedUnreadAt`, increments revision. Does not write per-message `readBy`/`ReadLog`. Idempotent. Emits `conversation:updated`. |
| `POST /api/rooms/:id/unread` | Empty body | `200 ConversationStatePayload` | Participant only. Sets `markedUnreadAt` if null; preserves `lastReadAt`/counts; increments revision. Idempotent. Emits `conversation:updated`. UI hides on active room; server allows (read wins across tabs). |
| `POST /api/rooms/:id/leave` (existing) | Empty body | Existing updated room response | Existing group creator-successor/admin rules unchanged. Remove caller preference, make caller sockets leave room, emit `conversation:removed { roomId, reason: "left" }`; keep system message/room broadcast for remaining members. |
| `DELETE /api/rooms/:id` (existing) | None | Existing response | DM local delete/group delete unchanged. Remove caller prefs; make caller sockets leave room; emit `conversation:removed` reason `"deleted"`; all room prefs removed on permanent room deletion. |
| Existing member removal / account deletion / room deletion paths | Existing | Existing | Remove affected prefs + Activity best-effort cleanup; force affected user's sockets out of room on removal; existing room events for remaining members only. |

**Status codes/errors:** `400 VALIDATION_ERROR` for malformed IDs/body, empty PATCH, unknown keys; `401 UNAUTHORIZED`; `404 NOT_FOUND` missing room; `403 FORBIDDEN` non-member; `409 CONFLICT` only where existing leave/delete rules require. Error envelope `{ success: false, error: { code, message, details? } }`. UI maps codes to localized messages; never displays raw internals.

**Read/receipt integration:** `read_messages` validates participant, updates `readBy`, records `ReadLog`, calls shared read helper (monotonic `lastReadAt`, clear marker, `$inc revision`), emits existing `messages_read` to room plus `conversation:updated` to user sockets. `POST /read` and `read_messages` cannot move `lastReadAt` backward; serialize per user/room or use server-side monotonic update. Existing `Room.lastMessageAt`/sender `lastReadAt` async updates remain; sender-excluded unread aggregation prevents self-count.

### 6.3 Activity endpoints

| Method and path | Request | Success | Rules |
|---|---|---|---|
| `GET /api/activity` | `limit` int 1-30 default 20; optional opaque base64url cursor `createdAt|_id`; `filter` `all` default or `unread` | `200 ActivityPagePayload` | Recipient only; no user ID accepted. Sort `createdAt desc, _id desc`; `unread` adds `readAt: null`. Malformed cursor -> 400. Hydrate/filter per Section 5.3; unreadCount authorized total; bounded scan fill. |
| `GET /api/activity/unread-count` | None | `200 { unreadCount: number }` | Authorized unread total via same helper; drives shell badge/refetch. |
| `POST /api/activity/read` | Strict discriminated union: `{ ids: string[] }` (1-50 unique valid ObjectIds) or `{ all: true }`; no other keys | `200 { unreadCount: number; ids?: string[]; through?: string }` | Update only `{ recipient: req.user._id, readAt: null }`. `ids` returns actually updated owned IDs. `all` captures server now, sets `createdAt <= now`; returns `through = now`. Receipt unchanged for events after now. Idempotent; authoritative authorized unread count recomputed after update. Emits `activity:read` to all own sockets. |

Hydration details: mention/reply target message; friend_request target friends incoming only while pending and recipient still current recipient (else `/friends`); group_added target room; missed_call target DM room + callType only (no call modal). Omit rows whose actor/room/source is gone/inaccessible; never leak per-user deletion details. Empty/expired page may return empty items with cursor semantics as scanned.

### 6.4 Message-context deep-link endpoint

`GET /api/messages/:roomId/context?messageId=<ObjectId>` (new, declare before `/:roomId` patterns)

- Auth + current participant of `:roomId`; direct room blocked between participants -> 404/403 consistent with room visibility; validate both IDs.
- Target belongs to room, `deleted !== true`, `deletedFor` excludes caller, type not system -> else `404 NOT_FOUND` (do not reveal per-user deletion details).
- Returns ascending `MessageContextPayload`: up to 25 older + target + up to 25 newer, populated sender/parent/reactions/attachments using existing serializers; `hasMoreOlder`, `hasMoreNewer`.
- Client: latest page first; if target missing, call context and enter anchored history mode; older pagination uses existing `before`/`beforeId`; "Jump to latest" returns normal latest mode and clears `?message=`; send success exits anchored mode. Context 404 -> open room latest + localized "Message no longer available" toast. Existing latest pagination behavior unchanged.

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
| `conversation:updated` | `ConversationStatePayload` (full state + revision) | After preference/read/unread/receipt persistence. Sent to all sockets of affected user. Clients ignore revisions <= last applied; gap/refetch on reconnect. |
| `conversation:message` | `ConversationMessageEvent` | After regular text/reply persistence (not system) to all connected participants' sockets, including sender's other tabs. Includes sender summary/preview/mentions. Drives list preview/unread and global notification bridge. Client dedupes by `messageId`; skips unread if self; active-room `message` remains source for message list. |
| `conversation:removed` | `{ roomId, reason: "left" | "removed" | "deleted" }` | After leave/removal/DM delete to affected user's sockets (after forcing sockets out of room). Removes room/counts locally in all tabs. |
| `activity:new` | Hydrated `ActivityItemPayload` | Only after Activity row creation/upsert and successful authorization/hydration; recipient sockets only. Client prepends/dedupes by id. Failure suppresses emit; list refetch recovers missed events only. |
| `activity:read` | `{ ids?: string[]; through?: string; unreadCount: number }` | After Activity read state persists; all own sockets update/read styling and adopt authoritative unread count. |
| Existing `message`, `thread_reply`, `mention:new`, `messages_read`, `friend:*`, `call:*`, `room_updated`, `room_deleted` | Unchanged | Active-room full message/typing/receipts continue. `mention:new` remains mention-specific notification signal; `message`/`conversation:message` may both reach a joined tab and must be deduped by `messageId` for list/notifications. |

**Source-of-truth table (important transitions):**

| State | Authoritative source | Optimistic/client behavior | Recovery |
|---|---|---|---|
| Pin/mute/archive/mark-unread | REST mutation + DB preference (with revision) | Send explicit value; apply response/revision; rollback to last confirmed on failure; serialize per room | Refetch `/api/rooms` on gap/reconnect/focus |
| Conversation unread/mention counts | DB aggregation from `Message` vs `Room.lastReadAt` | Active room read clears via server response/event; non-active increments from `conversation:message` deduped | Refetch `/api/rooms` on reconnect/visibility |
| Per-message read receipts | `read_messages` DB + `messages_read` room event | Existing receipt UI unchanged | Existing latest-load/reconnect merge |
| Activity item/read state | Activity DB + REST list/read endpoints | Optimistic read styling best-effort; navigate even if read call fails | Refetch list/count on reconnect/focus/gap |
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
- **Reconnect/refetch:** providers subscribe once, dedupe IDs, refetch authoritative `/rooms`, `/activity` and unread counts on reconnect/online/visibility regain, reset on auth user change; ignore in-flight responses after user/filter change. Socket events are hints/current-state payloads, not a durable queue; no reliance on connection-state recovery. Refetch recovers missed events, not failed Activity writes.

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
| Mark as unread | Inactive rooms (active/archived) where `!markedUnread` | `POST /rooms/:id/unread`; shows dot/count styling; toast. Hidden on active room in that tab. |
| Archive/Unarchive | DM/group | `PATCH preferences { archived }`; moves to/from archived; no leave/delete; no auto-unarchive. |
| Leave group | Groups incl. archived | Managed confirmation explaining access/history loss; existing `POST /rooms/:id/leave`. Disabled with inline reason "Promote an admin before leaving" when mirroring server rule; server authoritative. |
| Delete chat | Direct rooms | Managed `ConfirmDialog` naming other user; existing `DELETE /rooms/:id`; removes locally for caller only. |

No separate "mark read" menu item is required: opening/read receipt/server read clears unread; group deletion remains in group settings.

**Flow/reconciliation:**

- Optimistic update using exact booleans; per-room promise queue serializes rapid actions; apply REST response and socket `conversation:updated` only if `revision` is newer than last applied. Roll back to last server-confirmed state (not stale optimistic snapshot) on failure; error toast; keep focus on row/trigger.
- Success toasts concise localized action+room name; no toast for ordinary opening unless explicit action. Toasts use existing polite `ToastProvider`.
- After leave/delete success: if room active, replace-navigate to next active room or `/chat`; remove counts/preferences; existing ChatPage stale-URL recovery remains.
- **Read on open:** `ChatPage`/`ChatWindow` stop relying on local `markRoomRead` alone. On room activation call `POST /rooms/:id/read` once (deduped), and keep existing debounced `read_messages` for visible unread message receipts/logs. Both use shared server helper, clear `markedUnreadAt`, update revision/state. If read call/receipt fails, UI does not fake permanent read; next refetch/reconnect corrects. If user marks unread in tab A while tab B has room active, tab B's read wins by design; `conversation:updated` reconciles both.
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

Entry points preserve five primary destinations:

- **Desktop >=1024:** Activity utility link (bell + authorized unread badge) in `AppRail` utility area beside Settings, not in `NAV_ITEMS`; active state on `/activity`.
- **Mobile/tablet <1024:** no sixth bottom-nav cell. 44 px bell link + unread badge in Chat header actions and Chat sidebar header; also an Activity utility row in own-Profile below `lg` beside Settings.
- Quick Switcher "Go to Activity" command and direct URL. Activity badge is separate from Chat unread badge; labels distinguish "unread activity" vs conversation unread; counts not merged. Opening one item does not mark others read.

### 8.2 Page structure and states

- Header: `h1` Activity, short explanation that only directed events appear; segmented All/Unread as real links/controls; Mark all read button visible, disabled when unreadCount=0/pending, reason conveyed. 390: full-width segmented controls, no horizontal tab strip.
- Single-column list max ~760 px centered on wide screens; normal page padding; bottom-nav height handled by shell. Reverse chronological; rows: actor avatar, decorative type icon, localized sentence, room/context label, optional 2-line preview, timestamp, unread dot with visually hidden "Unread" text. Whole row is one link; no nested buttons.
- Copy composed client-side: mention "[Actor] mentioned you in [Room]"; reply "[Actor] replied to your message in [Room]"; friend request "[Actor] sent you a friend request"; group added "[Actor] added you to [Room]"; missed call "Missed audio/video call from [Actor]" with room context. Preview only when returned; no fake content. Time localized with exact date/time available to assistive tech.
- States: skeleton; initial error+retry; empty All (link to Chats); empty Unread (caught up + link All); paginated end; per-item errors via toast; Load more 44 px button appends without focus loss. No mandatory infinite scroll or virtualization for bounded pages.
- Live insertion: at top prepend deduped `activity:new`, polite announcement; away from top buffer and show "New activity" button; activate prepends/scrolls/focuses. Badge updates immediately regardless. Changing filter resets items/cursor and loads first page preserving filter focus. On reconnect/online refetch count and first page at top; otherwise count + New activity affordance; ignore stale in-flight responses after filter/user change.
- Read behavior: activating item optimistically marks local read/badge, best-effort `POST /activity/read { ids:[id] }`, navigates in same gesture; read failure shows localized toast but does not block navigation; reconcile via refetch. Mark all captures returned through/count, updates matching items, reconciles from response/socket; failure restores/refetches and announces. Conversation read never changes Activity read; Activity read never changes conversation unread.
- Provider: `ActivityProvider` mounted in authenticated shell inside auth/socket providers; initial count fetch, shared list/count state or page hook, `activity:new`/`activity:read` subscriptions, refetch on reconnect/focus/visibility, reset on auth change. Avoid duplicate count requests per screen.

### 8.3 Deep-link target matrix

| Event target | Navigation | Fallback/rules |
|---|---|---|
| mention/reply | Push `/chat/:roomId?message=:messageId` | Load latest; if target missing call context endpoint and enter anchored mode; context 404 opens room latest + localized "Message no longer available" toast. |
| friend_request | Push `/friends?tab=incoming` while pending; otherwise `/friends` | Server target reflects current friendship; client normalizes existing tabs. |
| group_added | Push `/chat/:roomId` | If membership removed, server omits item; navigation race uses existing Chat recovery. |
| missed_call | Push `/chat/:roomId` | Opens DM only; never reopens call UI. |

**Chat query handling:** ChatPage reads `message` search param; invalid ObjectId removed with replace; matching room passes target to ChatWindow; non-active URL selects room first. From Activity/Quick Switcher use push navigation so Back returns to source. Selecting another room inside Chat uses existing replace and clears stale `message`; Jump to latest clears query with replace. Anchored mode loads context window, highlights/focuses existing highlight style, older pagination uses existing API; Jump to latest reloads latest; send success exits anchored mode to latest. No `navigate(-1)` fallback or replace loops. Existing latest pagination outside anchored mode unchanged.

### 8.4 Responsive, i18n and accessibility

- 1440 rail utility + centered list; 768 full-width padded content with bottom nav; 390 single column, 44 px controls, long French labels wrap.
- All sentences/statuses in `activity.json` for `en`, `es`, `pt-BR`, `fr`; timestamps locale-formatted; no server-localized prose. Parity/interpolation tests in all four locales.
- One `h1`; semantic list; real links; filter labeled/real links or proper tab semantics; visible focus; polite live region; unread/mute/pin states not color-only; contrast from existing semantic tokens in both themes; 44 px targets; reduced motion honored.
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
| Command | Label + optional icon/shortcut | Close/execute: navigate push to `/activity`, `/chat`, `/discover`, `/friends`, `/profile`, `/settings`, `/settings/notifications`; or "Mark all activity read" (only when unread > 0) using Activity mutation + toast. No destructive command. |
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
- Locale parity tests (keys/interpolation) extended to new namespaces; Playwright French long-label checks at 390/768.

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
- `ConversationPreference` model/service with unique `(userId,roomId)`, atomic revision increment, batch load, ownership-scoped mutations; no speculative index.
- `GET /api/rooms` attaches preferences; implement `PATCH /rooms/:id/preferences`, `POST /read`, `POST /unread` with Zod/auth/participant validation, monotonically advancing shared read helper, explicit idempotent values; clear manual unread/emit `conversation:updated`.
- Extend existing `read_messages` to use shared helper, clear manual unread, emit `conversation:updated` without breaking `readBy`/`ReadLog`/`messages_read`.
- Preference cleanup + socket-leave helper on leave/removal/DM delete/room deletion/account deletion; emit `conversation:removed`; ensure removed user stops receiving room broadcasts without disturbing remaining members.
- `conversation:updated`, `conversation:message` (regular/reply messages; sender summary/preview/mentionedUserIds; deduped by messageId), `conversation:removed` via existing user-socket targeting (`emitToUser`/onlineUsers); no room-join requirement for list state. Keep full room `message` unchanged.
- Server mute filter before every room message/mention push; keep Activity out of WS1. Do not change email/auth flows or device-local notification prefs.

**Primary files:** `shared/types.ts`, new `server/src/models/ConversationPreference.ts`, new `server/src/services/conversationPreference.ts`, existing `server/src/services/room.ts`, `server/src/controllers/roomController.ts`, `server/src/routes/rooms.ts`, `server/src/validations/index.ts`, `server/src/socket/shared.ts`, `readHandler.ts`, `messageHandler.ts`, `connectionHandler.ts` (only if socket-leave/helper requires), `server/src/utils/socket.ts`, `server/src/services/pushNotification.ts`, plus new server tests.

**Dependencies:** None. Exit criteria: contracts compile; unique index/revision/idempotency/auth/read semantics tests pass; multi-socket user-targeted delivery reaches non-open rooms/tabs and never other users; socket-leave stops delivery after leave/removal; push mute verified; existing room/message/read tests pass; contract summary + early two-account smoke (manual/automated) completed.

#### WS2 - Activity persistence, hooks, server API and message-context endpoint

**Outcome:** Recipient-owned Activity API/events with read-time auth + context endpoint.

**Owned work:**

- `Activity` model/indexes/TTL and service: awaited idempotent upsert with bounded retry, hydration/auth, authorized unread count, keyset pagination with bounded scan, mark-read ids/all, cleanup helpers; failure logs without blocking source.
- Activity routes/controllers/validators (`GET /activity`, `GET /activity/unread-count`, `POST /activity/read`) + app mount; emit `activity:new`/`activity:read` only to recipient sockets after persistence/hydration.
- Source hooks: group mention after message/reply persistence (recipient rules match existing mention helper, block filtering); reply parent author unless already mentioned/self/blocked; friend_request only when created; group_added stable dedupe key after direct add; narrow missed_call (`caller call:end` with `acceptedAt == null`, set `acceptedAt` in `call:accept`; no disconnect/reject/accept-then-end/restart events). No friend_accepted/group invite/direct generic types.
- `GET /api/messages/:roomId/context` with participant/visibility/blocked checks and bounded context serialization.
- Cleanup calls for account/room/leave/removal; no content snapshots.

**Primary files:** new `server/src/models/Activity.ts`, `server/src/services/activity.ts`, `server/src/controllers/activityController.ts`, `server/src/routes/activity.ts`; existing `server/src/validations/index.ts`, `server/src/index.ts` (route mount), `server/src/services/room.ts`, `server/src/services/friendship.ts`, `server/src/socket/messageHandler.ts`, `server/src/socket/webrtcHandler.ts`, `server/src/services/message.ts`, `server/src/controllers/messageController.ts`, `server/src/routes/messages.ts`, `server/src/services/user.ts`; tests.

**Dependencies:** WS1 merged. Exit criteria: index/TTL/dedupe/hydration/auth/unread-count/pagination/read tests pass; five hooks create exactly one correctly authorized item on real events; missed-call classification matches Section 5.3; failure isolation passes; context endpoint 404s hidden/foreign/blocked and preserves latest/history endpoints; routes auth/validated.

#### WS3 - Client conversation controls, global notification bridge, reconciliation and row menu

**Outcome:** Server-backed conversation controls + notifications work across the authenticated app, not only Chat.

**Owned work:**

- Room API service/types normalization for preferences/state; `RoomsProvider` consumes conversation events, applies revision ordering, serializes per-room optimistic mutations, reconciles/rolls back, refetches on reconnect/online/focus/visibility, resets on auth user change, dedupes `conversation:message`, updates preview/time/unread/mention counts for non-active/self rules.
- **Move `useNotifications` from `ChatPage` to single authenticated shell bridge** inside `RoomsProvider`/socket context; add `conversation:message` handling (generic toast/sound/browser fallback; skip self, muted room, mention recipients, active-visible room) and keep `mention:new`; title badge behavior remains existing local logic; no duplicate mounts/listeners. Do not add global notification preferences.
- Read sync: call `POST /rooms/:id/read` once per room activation, keep existing debounced `read_messages`, clear manual unread via server responses/events, no active-room mark-unread, handle cross-tab read wins.
- Pinned/Recent/Archived comparator, archived view with unread hint, accessible row action menu, confirmations for leave/delete, toasts/status cues, leave/delete navigation and cleanup; preserve GroupInfo leave/delete server authority.
- Four-locale keys for conversation menu/nav/notifications in `chat.json`/`common.json`.

**Primary files:** `client/src/services/rooms.ts`, types, `client/src/providers/RoomsProvider.tsx`, `client/src/hooks/useNotifications.ts`, `client/src/pages/ChatPage.tsx` (remove hook mount/read changes), new shell notification bridge or `client/src/layouts/AppLayout.tsx` mount, `client/src/components/Sidebar/RoomList.tsx`, `Sidebar.tsx`, Chat read-receipt hook/component, new `client/src/features/chat/conversation/*`, four `chat.json`/`common.json`, tests/WS3 E2E.

**Dependencies:** WS1 merged; parallel with WS2. Exit criteria: controls persist/isolate/serialize/rollback; active read clears; archived doesn't auto-unarchive; mute suppresses toast/sound/browser while list/unread/Activity remain; notifications fire on non-Chat routes through one global bridge; revision races/out-of-order ignored; 390/768/1440/a11y/i18n pass.
#### WS4 - Activity client, navigation entries, deep links and hosting config

**Outcome:** Mounted Activity provider/route/UI, entry points, anchored message deep links, hosting config.

**Owned work:**

- `ActivityProvider` in authenticated shell (count/shared state, initial fetch, `activity:new`/`activity:read`, reconnect/focus refetch, reset on auth change).
- Lazy authenticated `/activity` route with all/unread query, page/rows/filters/mark-all/load-more/live buffering/states, localized copy via `activity.json` in four locales.
- Activity utility entries: desktop rail bell+badge, Chat header/sidebar bell+badge, own-Profile utility row below `lg`; no sixth bottom-nav cell; badges labeled distinctly.
- Chat deep links `/chat/:roomId?message=:messageId`: validate/clear query, latest-first, context fetch/anchored mode, highlight/focus, Jump to latest, send returns latest, 404 fallback toast, push/back semantics.
- `/activity` SPA fallback/noindex in `client/netlify.toml` + `client/nginx.conf`, hosting guard tests and `verify-seo` private-route fixtures; no new public/prerender route.

**Primary files:** new `client/src/providers/ActivityProvider.tsx`, `client/src/pages/ActivityPage.tsx`, `client/src/features/activity/*`, `client/src/App.tsx`, `client/src/layouts/AppLayout.tsx`, `client/src/components/Navigation/AppRail.tsx`, `navigation.ts`, own-profile utility surface, `client/src/components/Sidebar/Sidebar.tsx` (Activity entry), `client/src/pages/ChatPage.tsx`, `client/src/components/Chat/ChatWindow.tsx`, `MessageList.tsx`, `client/netlify.toml`, `client/nginx.conf`, `client/scripts/verify-seo.mjs`, `client/src/__tests__/hostingConfig.test.ts`, four `activity.json` plus nav/profile strings, tests/E2E.

**Dependencies:** WS1+WS2+WS3 merged (Activity server/context + client room state/Chat changes); do not start before WS3 to avoid Chat/Sidebar conflicts.

**Exit criteria:** Activity page/badge all viewports/locales/themes; all target types deep-link; older message opens anchored/highlighted, 404 fallback clean, latest pagination unchanged; live insert/offline recovery; no sixth bottom-nav item; local hosting simulation/config tests pass; two-account E2E passes.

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

- Preference ownership/isolation: two users toggle pin/mute/archive independently; GET only own preferences; non-member 403/404; unknown keys/empty PATCH/non-boolean/malformed IDs 400; duplicate unique index fails; revision increments on every mutation/read/unread/receipt; out-of-order older revision doc not applied by server (server returns latest).
- Idempotency/timestamps: repeated pin/mute/archive preserves original timestamp/result; explicit false clears; read/unread repeated calls idempotent; unread preserves `lastReadAt`/counts; read clears marker and advances only caller's `lastReadAt` monotonically (concurrent read vs receipt does not move backward).
- Realtime targeting: recipient with two sockets in no joined room receives `conversation:message`; sender other tab receives it (skips unread for self); third user does not; active joined room still gets full `message`; duplicate events dedupe by messageId; payload has sender summary/preview/mentionedUserIds; `conversation:updated` full state+revision only affected user's tabs; `conversation:removed` after leave/DM delete/removal.
- Removal/socket-leave: user leaves/is removed; their previously joined socket no longer receives room messages/room_updated; preference removed; remaining member still receives; direct delete keeps other user's copy/changes; room permanent delete removes prefs and sends removed events.
- Read integration: `read_messages` still sets `readBy`, `lastReadAt`, `ReadLog`, emits `messages_read` to room and now clears marker/emits `conversation:updated`; non-participant/wrong-room IDs ignored as before; system/deleted/deletedFor excluded from counts.
- Push mute: `triggerPushForRoom`/mention push skip muted recipients, keep unmuted; friend-request push unchanged; muted user still persists unread and receives mention:new/conversation:message for client mute/Activity.
- Existing suites: room/message/read/socket security regression pass.

**WS2 Activity/context**

- Index/schema checks: unique `(recipient,dedupeKey)` rejects duplicate; TTL index `expireAfterSeconds=7776000` exists; indexes support list/unread queries.
- Hooks/taxonomy:
  - Group mention creates one row per mentioned non-sender non-blocked member; direct mention creates none; self excluded; mention recipient blocked/removed omitted or hydrated out.
  - Reply creates `reply` for parent author unless self, blocked, or already mentioned in same reply; mentioned parent author gets only `mention`; other mentioned get `mention`; self-reply none.
  - Friend request creates `friend_request` only when `created=true`; retry/existing/accept/cancel create no additional row; `friend_accepted` creates no Activity.
  - Group add creates `group_added` once per added member with stable key; concurrent/duplicate add hook cannot duplicate; public self-join/already member none; re-add within TTL suppressed/reuses row as specified.
  - Call lifecycle narrow rule: caller `call:end` before accept creates one `missed_call` for callee with callType; after `call:accept` none; callee reject before accept none; caller/callee disconnect grace none; server restart/unknown none; repeated end no-op; `acceptedAt` set on accept.
  - Write failure simulation: Activity failure leaves message/friendship/room source persisted; no `activity:new`; failure logged safely; bounded retry called; no false claim refetch heals failed write.
- Hydration/authorization: deleted message, deletedFor recipient, removed room/membership, blocked direct room, deleted friendship omit from list, unread count and any `activity:new`; renamed actor/room resolves current data; content preview only after auth; no snapshot leak.
- Unread count: counts only authorized unread rows (not raw); matches list predicates; new/unread updates recompute; inaccessible unread rows excluded from badge and mark-all response.
- Pagination/TTL semantics: stable descending `(createdAt,_id)` with ties; cursor roundtrip; malformed/tampered -> 400; omitted rows skipped via bounded scan; unread filter; cursor works after TTL deletes cursor row; unreadCount total not page; injecting another user ID ignored/rejected.
- Read mutation: ids 1-50 unique valid; cannot mark other recipient rows; all captures now and doesn't mark later events; response unread authoritative; idempotent; `activity:read` own sockets only.
- Realtime: `activity:new` sent after creation+hydration only recipient; hydration failure suppresses; reconnect/list refetch recovers missed events.
- Context endpoint: participant only; blocked/deletedFor/target hidden/foreign room/wrong target 404/403 as designed; returns <=25 older+target+<=25 newer ascending and hasMore flags; existing latest/history pagination unchanged; route ordering no shadowing.
- Cleanup/TTL: room/account/removal cleanup best effort; read-time auth still blocks if cleanup delayed.

**Server search fix (WS5)**

- `/api/messages/search` excludes system messages, caller's `deletedFor`, blocked direct rooms; still returns visible room matches with expected sender/room/createdAt projection/order; participant-only; existing Sidebar search behavior updated intentionally; query/limit validation unchanged.

### 12.2 Automated client matrix

**WS3**

- Comparator/sections: pinned/recent/archived ordering, archive preserves pin but renders ungrouped, unarchive restores, tie-break, missing preferences defaults, archived unread hint, no duplicates/lost rooms.
- RoomsProvider/revision: normalize preferences; optimistic mutation serialized per room; apply REST/socket only newer revision; equal revision dedupe; gap/out-of-order triggers refetch; failure rolls back to last confirmed; reconnect/online/focus refetch; auth user change resets caches/in-flight; `conversation:message` updates preview/time/unread/mention counts per rules and dedupes; `conversation:removed` removes; `conversation:updated` full state.
- Global NotificationBridge: hook mounted once at shell (not ChatPage); on non-Chat route receives conversation:message toast/sound/browser fallback; skips self/active-visible/muted/mentioned generic; mention:new shows mention toast and checks mute; browser fallback only hidden/no push subscription; no duplicate listeners when navigating Chat<->Friends; existing sound/browser/title prefs still gate; Activity persists regardless.
- Read UX: open room calls POST read once per activation (deduped), existing read_messages still fires for visible unread; clears manual marker/count; active room no Mark unread; failed read doesn't fake permanent state; cross-tab read wins; no repeated POST on rerenders.
- Row menu/confirm: accessible names, DM/group/creator rules, disabled leave reason, confirm/cancel, focus return, failure rollback/toast, archived back, 44 px/no hover-only, active-room exclusion.
- Navigation: leave/delete active room replace fallback; existing Chat behavior preserved.

**WS4**

- ActivityProvider: initial count, activity:new increments once per id, activity:read authoritative count, reconnect/focus refetch, auth user reset, no duplicate requests.
- ActivityPage: skeleton/error/retry/empty-all/empty-unread/paginated/end; filter query normalization; load more cursor; live prepend at top vs buffered New activity away; mark-one/mark-all optimistic/reconcile/failure; item click marks read best-effort and navigates even on failure; single link row/unread hidden text; no cross-marking.
- Target matrix all five types; friend pending vs resolved; missed-call no call UI; unavailable target handling; no raw HTML.
- Chat deep links: valid query selects room/target; malformed cleared; target in latest highlights without context fetch; older fetches context/anchored; older pagination; Jump to latest; send exits anchored; 404 fallback toast; switching rooms clears query; Back returns source; no replace loops.
- Navigation: rail/chat/profile Activity entries, badges distinct, no sixth bottom-nav item; hosting config `/activity` fallback/noindex in both platforms; existing private/public assertions retained.
- Responsive/a11y: keyboard filters/mark-all/rows, focus return, semantic roles/labels, unread not color-only, French wrap.

**WS5**

- Platform helper/shortcut: Apple labels vs Ctrl; safe unknown/jsdom; meta+k and ctrl+k open; public/login excluded; not over open modal; focus input/return opener; Sidebar listener/keycap removed; shortcut works in inputs.
- Orchestration: 0-2 chars no remote; 3+ debounce 250ms; abort/stale ignore; cache; `@` skips people and shows hint; per-provider loading/error/429; limits 5; local groups/archived included; commands filtered; no `/rooms/public` call; partial failure doesn't hide other groups.
- Dialog semantics: combobox/listbox roles/IDs, valid aria-activedescendant, arrows/Home/End/Enter/Escape/Tab, pending disabled, live status, 44px/bounded/list scroll, focus trap/return, no nested interactive.
- Activation: conversation push; commands navigation + Mark all read only when unread>0; person explicit direct create handles 403/blocked/error without premature nav; message anchored deep link; no public-group result/action.
- Triggers/platform keycap; no hardcoded `⌘K`; marketing copy in four locales matches delivered features; no unsupported public-group/quick-command claims.
- Locale parity new `activity.json`/`switcher.json` + updated Home/Features; no raw keys.
### 12.3 Real two-account / multi-session Playwright E2E

Use real local `e2eServer.ts` (MongoMemoryServer, seeded Alice/Bob/Carol), two isolated browser contexts; never commit/supply credentials into repo or plan. Existing E2E login fixtures acceptable. Include duplicate/concurrent/offline cases:

| ID | Scenario | Expected |
|---|---|---|
| E2E-CONV-1 | Non-active live delivery | B on `/friends`; A sends DM. B's list preview/time/unread update live without reload; no Activity for ordinary DM; duplicate events don't double count. Notifications: B on non-Chat route gets toast/sound/browser fallback through global bridge (mute/device gating tested separately). |
| E2E-CONV-2 | Pin/mute/archive + isolation/persistence | B pins/mutes/archives, reloads: persists in correct sections/cues; A's preferences unchanged. A sends message: B gets no toast/sound/browser (spy), unread/content still update, archived doesn't auto-unarchive; unarchive restores pin; archived entry unread hint appears. |
| E2E-CONV-3 | Unread/read across tabs/activation | B marks inactive room unread; indicator appears. Opens it: server read called, marker/badge clear, reload persists; active menu lacks Mark unread. B marks unread in tab 1 while tab 2 opens/reads same room: tab 1 reconciles read-wins via conversation:updated, no stale marker. |
| E2E-CONV-4 | Leave/delete + socket stop | B leaves group via menu/confirm; list removes; old URL recovers; A sees membership update. B's still-open socket no longer receives group messages. DM delete removes B's copy only; A remains; B sockets stop room events. |
| E2E-CONV-5 | Concurrent preference mutations | Rapid Pin/Unpin/Archive/Unarchive/restart or network failure yields final server-confirmed state and revision ordering; failed mutation rolls back with toast/focus retained. |
| E2E-ACT-1 | Live mention/reply + anchored deep link | A mentions B in group while B on /activity: B gets one mention item live; B's reply to older B message gets one reply item. Click marks read/navigates `/chat/:roomId?message=...`; older target loads via context/highlight; Back returns Activity. |
| E2E-ACT-2 | Multi-tab Activity read sync | B on `/activity` and `/chat` tabs; mark one/all read in tab1 updates tab2 badge/read styling via activity:read; A's counts unaffected. |
| E2E-ACT-3 | Friend request + narrow missed call | A requests B while B elsewhere: one friend_request, click `/friends?tab=incoming`; accepted target `/friends`. A starts audio call to B and caller explicitly ends before B accepts: one missed_call audio item, click opens DM without call UI. Accepted-then-ended and callee-rejected calls create none. |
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
npm --prefix client exec -- tsc -b --pretty false   # or from client/: npx tsc -b --pretty false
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
| R2 | Activity leaks stale/inaccessible data or unread count overstates authorized items. | References only; read-time hydration/auth for every list/count/`activity:new`; authorized unread count; omit deleted/deletedFor/blocked/removed; tests for each condition and cleanup timing. |
| R3 | Activity inconsistency/duplication: no transactions, hook retries, concurrent processing, message failure coupling. | Source first; awaited idempotent upsert + unique `(recipient,dedupeKey)` + bounded retry; stable keys (`group_added` room/member, callId); duplicate key treated as existing/only new emits; Activity failure doesn't block source and emits nothing; refetch recovers missed socket events only. Tests failure/concurrency/duplicate. |
| R4 | Read/unread regressions across `read_messages`, `POST /read`, manual unread, cross-tab. | Shared monotonic read helper; `lastReadAt` cursor + receipts/read logs preserved; `markedUnreadAt` independent; revision ordering; active-room UI hides mark unread; read wins if another tab/device reads; tests concurrency/race/cross-tab/existing receipt suite. |
| R5 | Notification gap: moving `useNotifications` global can duplicate listeners or expose non-Chat events incorrectly. | Single mount in authenticated shell inside RoomsProvider; remove ChatPage mount; unsubscribe on unmount; mute/device prefs gate; mention dedupe via `mentionedUserIds`; tests non-Chat route, Chat<->Friends navigation, mute, mention, multiple tabs. |
| R6 | Missed-call false positives/negatives due limited in-memory call architecture. | Narrow rule to explicit caller `call:end` before `acceptedAt`; add accepted state; exclude reject/disconnect/accept-then-end/restart; no call history; tests each terminal path; owner decision D4 confirms limitation. |
| R7 | Global message search leak or Quick Switcher rate-limit/stale result issues. | WS5 fixes `/messages/search` to exclude system/deletedFor/blocked; debounce/abort/cache/limit 5/no requests <3; partial per-provider error/429; no `/rooms/public` calls; no new search endpoint; tests visibility and rate/abort/stale. |
| R8 | Quick Switcher overlay/combobox accessibility or focus bugs; shortcut stacking. | Reuse managed Modal/Dropdown; one shell shortcut; `hasOpenModal()` guard; valid aria-activedescendant; tests keyboard/focus/return/reduced motion/390-768-1440. |
| R9 | Anchored deep links regress latest pagination or loop on gone targets. | Additive context endpoint; anchored mode isolated; latest unchanged; 404 fallback latest+toast; validate query/clear stale; tests older/deleted/blocked/latest/Jump-to-latest/send/query clearing. |
| R10 | Socket real-time leak after leave/removal. | Shared server helper forces affected user's sockets out of room + `conversation:removed`; cleanup calls on leave/removal/delete/account; verify removed socket receives no further room events; tests all paths. |
| R11 | Shared-file merge conflicts/contract drift. | Freeze WS1; ownership/merge matrix; providers expose selectors; route mount is `server/src/index.ts` (correcting nonexistent `app.ts` assumption); sequential WS4/WS5 edits. |
| R12 | Notification/mute semantics create a second preference system or fail to stop push. | Room mute only in ConversationPreference; server filters room message/mention pushes; client checks mute for toast/sound/browser; device-local settings and auth email untouched; Activity unaffected; tests push mock/client mute. |
| R13 | Missing/inaccurate i18n, hardcoded shortcut, layout overflow in fr/pt-BR/es. | All four locales authored per PR; namespace parity/interpolation tests; no hardcoded `⌘K`; French long-label checks at 390/768; marketing copy only delivered capabilities. |
| R14 | Existing tests/selectors break due DM trash menu, Sidebar keycap/listener, global notification move, search behavior. | Update only intentionally affected tests; retain coverage; run full suites per stage; preserve existing behaviors except documented visibility/move corrections; reviewer checks selector diffs. |
| R15 | `/activity` hosted direct load/noindex failure. | Both Netlify+nginx fallback/noindex; config guard + `verify-seo` fixtures; local dist simulation where available; report hosted runtime limitation if tools absent. |
| R16 | Retention/privacy expectations differ; TTL not immediate; Activity best-effort can miss events. | 90-day TTL backstop + read-time auth primary; account/room cleanup best-effort; explicit best-effort Activity limitation; owner decisions D5/D9; no content snapshots or export in phase. |
| R17 | Multi-tab/offline/session state stale or cross-user cache leaks. | Revision-ordered state; dedupe IDs; refetch on reconnect/online/focus; reset on auth user change; ignore stale in-flight; server auth scoping; tests user switch/offline/two-tab. |
| R18 | Scope creep into excluded call/feed/notification/design-system/search infrastructure. | Explicit exclusions; WS4 gate; WS5 reduced scope; stop/report on critical dependency; no new dependencies/tokens/transactions. |

---

## 14. Open Decisions and Owner Confirmations

Recommended working defaults let implementation start; only items marked Blocking need an explicit answer before that workstream. Changing a default requires recording contract/UI/test impact before coding.

| ID | Decision | Recommended default | Needed by | Impact if changed |
|---|---|---|---|---|
| D1 | **Scope/capacity:** Option A staged (WS1-WS4 committed, simplified WS5 gated) or Option B. | **Option A staged.** WS1-WS4 committed; WS5 only after WS4 gate if green/capacity approved. | Before WS1 kickoff (**Blocking** scheduling) | Option B removes Quick Switcher/search fix/marketing copy change, applies honest shortcut/copy fallback (~0.5-1 day), saves ~2-3 person-days, leaves UX-02 unresolved. Option A 17-23 person-days vs B 15-20. |
| D2 | **Activity taxonomy:** five directed types; mention group-only; reply distinct unless already mentioned; no direct generic, friend_accepted, group invites, reactions/system/admin. | **Approve five types/rules.** Label `group_added` "added you"; no friend_accepted/group invite because no flows; Activity not a second message feed. | Before WS2 contracts/hooks (**Blocking** WS2) | Adding types expands schema/copy/tests/hooks; adding ordinary messages turns inbox into feed; removing type reduces hooks/UI and docs. |
| D3 | **Mute/channel semantics:** room mute suppresses push/toast/sound/browser fallback, including mentions; keeps unread counts and Activity; no timed mute; device-local prefs remain; no new global notification prefs. | **Approve indefinite room mute across interruptive channels.** Activity always records; mention:new still emitted for Activity/client but muted client doesn't toast/sound; server push filtered. | Before WS1 push filter (**Blocking** WS1) and WS3 client | Timed mute needs fields/UI/expiry; "mentions override room mute" adds recipient-specific push/notification logic; must not alter unread/Activity. Friend pushes unaffected. |
| D4 | **Missed-call definition/limits:** only caller explicit `call:end` before accept; add `acceptedAt`; exclude reject/disconnect/no-timeout/accept-then-end/restart; no call history. | **Approve narrow definition.** One missed_call per call for callee; click opens DM only. | Before WS2 missed-call hook (**Blocking** WS2) | Logging disconnects/timeouts/declines or full call history requires persistent call state/lifecycle and new models/UI out of scope; if crash coverage required, WS2 expands substantially. |
| D5 | **Activity retention/cleanup:** 90-day TTL; read-time auth primary; best-effort cleanup; no export/archive; no content snapshots. | **Approve 90 days/no export.** Activity is transient inbox; messages remain durable record. | Before WS2 production deploy (owner/privacy during WS2) | Different period changes TTL index; export needs storage/UI; immediate deletion needs purge job; snapshots create privacy risk. |
| D6 | **Archive/read semantics:** archive hides active list until unarchive; no auto-unarchive; archive/mute doesn't mark read; unread preserves lastReadAt/counts; mark unread hidden on active room, read from any tab/device wins; archived preserves pinned, unarchive restores. | **Approve semantics.** Archived view in-sidebar, archived entry shows unread hint, no new route. | Before WS3 (**Blocking** WS3) | Auto-unarchive changes ordering/expectations; archive=read conflicts counts; active-room server presence would add new state/scope; archived route adds hosting/IA. |
| D7 | **Activity IA:** five primary bottom-nav destinations preserved; Activity via desktop rail utility, Chat header/sidebar bell, own-Profile utility below lg; separate badges. | **Approve utility placement.** No sixth bottom-nav cell. | Before WS4 nav wiring (**Blocking** WS4) | Sixth bottom-nav cell pressures 390 touch/Phase 3 IA; moving to primary nav needs design/touch/contrast review. |
| D8 | **Quick Switcher scope:** local conversations (incl. groups/archived), people, messages, non-destructive navigation + Mark all Activity read commands; no public-group search or Discover preview deep link; no destructive commands; person creates DM only on explicit activation; if WS5 cut, honest copy fallback. | **Approve reduced scope.** Public group discovery remains in Discover; no `/discover/groups?group=` contract. | Before WS5 start / WS4 gate | Adding public groups reintroduces `/rooms/public` rate-limit/preview URL work; adding destructive/quick-create commands expands auth/confirmation/a11y risk; deferring WS5 supported by B. |
| D9 | **Activity reliability level:** accept best-effort awaited Activity writes (no transactions/outbox; source remains authoritative; reconnect recovers only missed events) vs require guaranteed Activity persistence. | **Accept best-effort derived Activity** for Phase 4; document limitation; no replica-set/outbox scope. | Before WS2 implementation (**Blocking** WS2) | Guaranteed consistency requires replica set/transactions or durable outbox + reconciliation worker/monitoring, increasing scope/infrastructure/ops substantially; would need separate approved plan. |
---

## 15. Effort, Sequencing and Release Gates

### 15.1 Effort estimate

Person-days include implementation, tests and PR review follow-up for one senior full-stack engineer familiar with the repo. Excludes stakeholder wait, external translation/legal review and optional hosted infra setup. No new dependency cost.

| Workstream | Estimate (person-days) | Complexity | Main uncertainty |
|---|---:|---|---|
| WS1 - contracts, preferences/read, revisions, user-targeted events, socket-leave, push mute | 4-5 | High | Multi-tab delivery + read/receipt race + socket-leave correctness without breaking existing chat. |
| WS2 - Activity model/API/hydration/hooks, narrow missed call, context endpoint | 4-5 | High | Read-time auth/unread count, best-effort dedupe/failure, call lifecycle edge cases. |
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
| G0 - Start | Before WS1 branch | D1/D3 working defaults approved (others before named gates); clean baseline `fba7b60`; baseline checks recorded; contract outline reviewed. | Resolve decisions/scope; don't parallel-code against unstable contract. |
| G1 - WS1 exit + early smoke | After WS1 PR | Contracts compile; preference/revision/read/unread/auth/index tests; multi-socket non-open-room delivery and socket-leave tests; push mute; existing suites; early two-account smoke (non-active message, leave stops events). | Fix before WS2/WS3; amend contract in focused WS1 follow-up. |
| G2 - WS2 exit | After WS2 PR | Activity indexes/TTL/dedupe/hydration/auth/unread-count/pagination/read/failure-isolation tests; all five hooks + narrow missed call; context endpoint auth; routes; cleanup. | WS4 cannot start; WS3 may continue (independent). |
| G3 - WS3 exit | After WS3 PR | Conversation controls/revision/reconciliation tests; global notification bridge on non-Chat route/no duplicates; mute; read/cross-tab; leave/delete; 390/768/1440/a11y; WS3 E2E. | WS4 cannot start; fix before shell/Chat integration. |
| G4 - WS4 release gate | After WS4 PR | Activity provider/page/nav/deep-link/hosting tests + required repo checks; two-account E2E; existing suites green; Option B release note. Decide WS5 go/no-go (D8). | Don't start WS5. Fix WS4; if capacity cut, apply honest shortcut/copy fallback and ship B. |
| G5 - WS5 exit | After WS5 PR (if approved) | Quick Switcher helper/orchestration/dialog/activation tests; search visibility fix tests; no request <3 chars; modal-stack guard; no hardcoded keycap; four-locale honest copy; full checks/E2E green. | If not green at stop date, defer WS5; keep Option B + fallback; never ship partial/misleading shortcut. |
| G6 - Release verification | Before merge/deploy completion | Final diff against exclusions; all commands in 12.5 executed/reported; no secrets/credentials; hosting caveat honest; rollback notes. | Hold until resolved/documented accepted limitation. |

**Deployment/rollback:**

- Additive: new collections/indexes, endpoints, optional room field, events, `/activity`; no migration/backfill. Server WS1+WS2 can deploy before clients (old clients ignore unknown fields/events). Rollback keeps additive data/indexes; no destructive drop commands.
- Existing socket message/read-receipt protocol remains compatible; new client requires server endpoints. No feature-flag/analytics infra; WS4 gate is control point. WS5 fallback is small Sidebar shortcut/keycap + Home/Features copy hotfix passing locale/client tests.

---

## 16. Readiness Checklist

### 16.1 Pre-implementation (G0)

- [ ] Plan reviewed; Option A staged (or B) approved; D1-D9 defaults/answers recorded (D1/D3 before WS1; D2/D4/D9 before WS2; D6 before WS3; D7 before WS4; D5 deploy; D8 before WS5/gate).
- [ ] Working tree clean at agreed baseline; current commit and baseline checks recorded.
- [ ] No new dependency, design token, analytics, search backend, notification provider, transaction/outbox infrastructure approved without report.
- [ ] Shared contract outline (`ConversationPreferencesPayload`, `ConversationStatePayload` with `revision`, `ConversationMessageEvent`, `Activity*`, `MessageContextPayload`, event names/payloads) reviewed/frozen.
- [ ] Target MongoDB compatible with unique/TTL indexes; index creation path/test DB confirmed; no backfill; standalone limitation acknowledged (no transactions).
- [ ] Auth/authorization matrix reviewed: preferences own user; room participant; Activity recipient/read-time auth for five sources; blocked/deleted/member rules; search visibility fix; socket-leave on removal; error/status conventions.
- [ ] Shared-file ownership/merge order acknowledged; route mount file is `server/src/index.ts`; no parallel edits to owned files; `useNotifications` global move and search fix scheduled in correct WS.
- [ ] Four-locale owners ready; new namespaces/marketing copy scheduled; no hardcoded `⌘K`.
- [ ] Design primitives confirmed: `Modal`, `DropdownMenu`, `ConfirmDialog`, `ToastProvider`; only read-only `hasOpenModal()` added; no token changes.
- [ ] Hosting `/activity` config plan (Netlify+nginx fallback/noindex + guard/verify fixtures).
- [ ] Two-account E2E fixture strategy against seeded `e2eServer.ts`; supplied manual credentials never written to repo/plan/logs.
- [ ] Scope exclusions Section 3 acknowledged (no in-call chat/dock/PiP/audio selection/visualizer/latency, no call history/persistent calls, no invite/friend-accepted Activity, no public groups in Quick Switcher, no new feed/social graph, no new notification provider/prefs, no transactions/outbox, no broad redesign/refactor/tokens).

### 16.2 Workstream exits (executed evidence)

- [ ] **WS1:** preference/revision/read/unread/auth/validation/unique-index tests; multi-tab/non-open-room delivery; socket-leave after leave/removal/DM/room delete; push mute; shared read helper preserves readBy/ReadLog; existing suites; contract freeze; early smoke.
- [ ] **WS2:** Activity indexes/TTL; record/dedupe/hydration/auth/authorized unread count/pagination/TTL cursor/read/count tests; five hooks incl narrow missed call + failure isolation + stable group key; context endpoint participant/blocked/deleted; cleanup; route auth/validation.
- [ ] **WS3:** comparator/sections/archived hint; provider optimistic/serialized/revision/rollback/reconnect/reset/dedupe; global NotificationBridge non-Chat/mention/mute/no duplicates; read on activation/cross-tab; row menu/confirm/keyboard/focus/touch; leave/delete navigation; four-locale keys.
- [ ] **WS4:** ActivityProvider/Page all states/filter/pagination/live-buffer/mark-read; five target deep links; anchored context/latest regression/Jump-to-latest/404/query clearing; nav entries/badges/no sixth bottom-nav; hosting config + local static/verify-seo; four locales; two-account E2E.
- [ ] **WS4 gate:** all required checks green or documented limitation; Option B release candidate approved; WS5 go/no-go + D8 recorded; fallback applied if deferred.
- [ ] **WS5 (if approved):** platform helper/shortcut/modal-stack/focus; orchestration 0-2/3+/abort/cache/no `/rooms/public`/partial errors; combobox a11y; activation conversation/command/person/message; server search visibility fix tests; no hardcoded keycap; marketing copy accurate four locales; responsive/locale E2E.

### 16.3 Final verification/release (G6)

- [ ] `npm --prefix server run build` and `npm --prefix server test` executed/passing.
- [ ] Client type check, lint, tests executed/passing.
- [ ] Client build and `verify:seo` executed with local setup/passing, or hosted limitation explicitly reported (never claimed as passed).
- [ ] Playwright E2E executed/passing incl Phase 4 two-account/multi-session/reconnect/concurrent/duplicate, 1440/768/390, locale, keyboard/reduced-motion, search visibility, existing regressions.
- [ ] Existing touch-target/contrast/navigation/hosting/i18n suites pass; no new skips/flaky retries hidden/failures waived without record.
- [ ] Manual smoke with two real accounts confirms non-active unread/notifications, mute, archive/pin/unread, Activity five types/deep links/read sync, reconnect, socket-leave, Quick Switcher if shipped; supplied accounts interactive only.
- [ ] Final diff focused: exclusions respected, no secrets/credentials/JTWs in logs/files, no unrelated refactor, no new dependency/token/route except `/activity`, no sixth bottom-nav item, copy truthful.
- [ ] Rollback/ops note ready: additive collections/indexes remain; no destructive drops; server-before-client deploy order; TTL index verified after deploy.
- [ ] Plan document in `docs/design` (ignored by git) and revised `.opencode/plan/PHASE-4-PLAN.md` kept consistent for implementation handoff; implementation report states changes/files/decisions/checks/limitations honestly.