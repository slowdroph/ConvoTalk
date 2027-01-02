# Phase 4 WS2 - Activity System Backend Implementation Plan

**Status:** Implemented and reconciled (2027-01-01) - WS2 committed at `a357c69` with hidden-message context correction at `0cea5aa`; planning approvals retained below as historical record
**Date:** 2026-12-29
**Parent specification:** `docs/design/PHASE-4-PLAN.md` (Revision 3, canonical)
**Baseline:** committed WS1 at `09b665774e9eb322fc2f215110d584c8b5e22d19`; WS1 contracts are frozen and must not be redesigned
**Implementation reconciliation:** See Section K for verified integration status, executed tests and preserved limitations.
**Scope:** WS2 backend only - Activity persistence, hooks, HTTP API, realtime events, cleanup, observability, and `GET /api/messages/:roomId/context`
**Owner decision:** `group_added` **Option A approved** - preserve the original Activity record across leave/removal as the dedupe record, exclude `group_added` from leave/removal cleanup, and rely on read-time authorization to hide it while membership is absent (Section D.9.1).

---

## A. Scope, Working Defaults and Exclusions

### A.1 Objective

Implement the server-side Activity Inbox for directed events, with read-time authorization, bounded truthful unread counts, keyset pagination, recipient-scoped read mutations, best-effort idempotent writes, safe observability, cleanup, and the message-context lookup required by anchored message deep links.

WS2 depends on the WS1 baseline already committed. WS2 extends WS1 without changing WS1 payloads, preference/read behavior, socket delivery semantics, or push-mute behavior. The source collections (`Message`, `Friendship`, `Room`, `User`) remain authoritative; Activity is derived, recipient-owned, best-effort history.

### A.2 Approved working defaults from the parent plan

- **D2 taxonomy:** exactly five types: `mention`, `reply`, `friend_request`, `group_added`, `missed_call`. Mentions are group-only. Reply is distinct unless the parent author is already mentioned in that reply (mention wins; one item per recipient per event). No `friend_accepted`, group invitation, direct generic message, reaction, system, admin, or self-join Activity.
- **D4 missed-call definition:** only a caller `call:end` while `acceptedAt == null` and `incomingOffered === true`. `incomingOffered` is set only when `call:incoming` was emitted to at least one currently connected callee socket. Offered does not prove browser receipt or visibility. No delivery ack, ring timeout, persistent call state, or call history.
- **D5 retention/cleanup:** 90-day logical cutoff plus TTL physical backstop; read-time authorization is primary; cleanup is best-effort; no content/name snapshots, export, or archive.
- **D9 reliability/observability:** no MongoDB transactions, replica-set requirement, or outbox. Activity writes are awaited, idempotent, bounded-retry writes with failure isolation. Existing Pino logging only, with fixed write events and allowlisted fields. Reconnect/list refetch recovers missed socket events only, never a failed Activity write.

These defaults are not reopened as blocking decisions unless repository inspection reveals a direct conflict. No such conflict was found for WS2.

### A.3 In scope

1. New `Activity` model, TypeScript interface, indexes, unique dedupe boundary, and 90-day TTL backstop.
2. Activity service with:
   - idempotent awaited write pipeline, duplicate-key handling, at most one bounded retry, failure isolation, and allowlisted Pino events;
   - batched read-time authorization/hydration shared by list, unread count, read responses, and `activity:new`;
   - bounded authorization-aware unread count with 500-candidate cap, one key-only lookahead, 90-day logical cutoff, and truthful `unreadCountComplete`;
   - keyset pagination with opaque cursor and bounded page-fill scanning;
   - recipient-scoped mark-read by IDs and mark-all-read;
   - best-effort cleanup helpers.
3. Activity HTTP routes/controllers/validators and route mount:
   - `GET /api/activity`
   - `GET /api/activity/unread-count`
   - `POST /api/activity/read`
4. Realtime delivery of `activity:new` and `activity:read` only to the recipient's sockets via existing user-targeted socket utilities.
5. Five source hooks:
   - group mention after message/reply persistence;
   - reply parent author after reply persistence;
   - friend request only when a new friendship row is created;
   - direct group member add after `addMemberToRoom` succeeds;
   - narrow missed-call classification in `webrtcHandler`.
6. Cleanup integration for account deletion, room permanent deletion, group removal/leave, local DM delete, and best-effort friendship cleanup.
7. `GET /api/messages/:roomId/context?messageId=<ObjectId>` with participant, blocked-DM, target visibility, and bounded ascending context serialization.
8. WS2 server tests, including index/TTL, dedupe/concurrency, authorization, count truncation, pagination, read mutations, logging privacy, failure isolation, all hooks, narrow call lifecycle, cleanup, context endpoint, and route auth/validation.

### A.4 Explicit exclusions

- No WS3 row menus, conversation controls, global notification bridge, or client UI.
- No WS4 Activity page, Activity provider, navigation entries, badges, deep-link client/history UI, localized copy, or hosting/SEO config.
- No WS5 Quick Switcher, global message-search visibility fix, or marketing copy.
- No new Activity types, call history, persistent WebRTC call state, ring timeout, delivery acknowledgement, or call UI.
- No notification redesign or new notification provider/preferences; existing `mention:new`, push, and friend events continue unchanged (Activity is additive and non-interruptive).
- No MongoDB transactions, replica-set setup, outbox, workers, or denormalized unread counters.
- No content/name snapshots in Activity, no export/archive, no new runtime dependencies, no new design tokens.
- No changes to existing latest-message pagination or existing message/read-receipt contracts beyond additive context lookup.
- No redesign/rewrite of unrelated services or WS1 preference/read/realtime code.

### A.5 Non-negotiable contracts

- **Best-effort boundary:** source operation persists first; Activity write failure never fails or rolls back the source operation and emits no `activity:new`; refetch recovers only missed socket events, not failed writes.
- **Authorization:** list/count/read/new never expose a message, room, friendship, or actor the recipient cannot currently access.
- **Count truthfulness:** unread count is computed over authorized unread candidates within the 90-day logical cutoff. Exhausted scan yields exact count with `unreadCountComplete: true`; capped scan yields a lower bound with `unreadCountComplete: false`. An incomplete zero is not exact. Mark-all-read remains available so users can clear unseen unread items even when the bounded count is incomplete.
- **Missed call narrowness:** offline/no-socket caller cancel creates no Activity. Reject, accept-then-end, disconnect, timeout (not implemented), restart, unknown call, and callee-end create none.
- **Logging privacy:** Activity write logs use only the fixed event names and allowlisted fields; no message content/preview, names/emails, tokens/cookies/auth headers, request/socket payloads, raw Mongo documents, or raw error objects/stacks.

---

## B. Verified Repository Baseline and Architecture Findings

Findings below were verified directly in the current repository at baseline `09b6657`. Paths and symbols are real; proposed new symbols are identified as planned.

| Area | Verified evidence | WS2 implication |
|---|---|---|
| Shared contracts | `shared/types.ts` already contains WS1 `ConversationPreferencesPayload`, `ConversationStatePayload`, `ConversationMessageEvent`, and `RoomPayload.preferences`, plus existing `MessagePayload`, `ParentMessagePayload`, `PublicUserPayload`, `SenderPayload`, `ApiErrorShape`. No `Activity*` or `MessageContextPayload` types exist yet. | Append WS2 types after the WS1 block without editing WS1 payloads. Reuse `PublicUserPayload` and `MessagePayload` shapes. |
| Server domain types | `server/src/types/index.ts` has `IUser`, `IRoom`, `IMessage`, `IFriendship`, `IConversationPreference`, etc.; no `IActivity`. | Add `IActivity` only. |
| Message model | `server/src/models/Message.ts` fields: `sender`, `room`, `content`, `type` (`text`/`system`), `deleted`, `deletedFor`, `mentions`, `parentMessage`, `createdAt`; indexes include `{ room, createdAt, _id }`, `{ room, mentions, createdAt }`, `{ parentMessage, createdAt }`. | Hydration must check message existence, `deleted !== true`, `deletedFor` exclusion, non-system for targets, room membership, and direct-block visibility. Existing message queries/population patterns are reusable. |
| Room model | `server/src/models/Room.ts` fields: `type` (`group`/`direct`), `visibility`, `participants`, `admins`, `name`, `avatar`, `createdBy`; indexes include `{ participants, lastMessageAt }`. | Hydration and cleanup use current room membership/type/name/avatar; direct display resolves the other participant. Room deletion/removal paths already exist in `server/src/services/room.ts`. |
| Friendship model | `server/src/models/Friendship.ts` stores `userLow`, `userHigh`, `requester`, `recipient`, `status` (`pending`/`accepted`), unique `{ userLow, userHigh }`, and recipient/requester status indexes. | `friend_request` Activity stores only `friendship` reference; hydration resolves pending/incoming vs accepted and block visibility. |
| User/block helpers | `server/src/models/User.ts` has `blockedUsers`; `server/src/utils/blocked.ts` exposes `areUsersBlocked` and `getBlockedUserIds`; `server/src/socket/shared.ts#isBlockedBetween` checks either direction. | Source hooks and hydration need batch-friendly block checks; avoid per-row N+1. Match existing mention block-filter direction while applying direct-room/friend block visibility per parent spec. |
| Message persistence hooks | `server/src/socket/messageHandler.ts`: regular `message` path persists `Message.create` at ~lines 194-201 and reply `Message.create` at ~398-406 after computing persisted `mentions` via `extractMentionsFromContent`; parent reply document is loaded before persistence (~376-382). Existing `message`/`thread_reply` emits, `emitConversationMessageHints`, push, and `triggerMentionNotifications` happen after persistence; ack occurs after those calls (with catches). | Add Activity writes after source persistence and before ack, failure-isolated so existing emits/ack are preserved. Mention uses persisted `message.mentions`; reply uses persisted parent sender. Do not alter WS1 conversation hint/push behavior. |
| Mention logic | `server/src/socket/shared.ts#extractMentionsFromContent` extracts unique named mentions; `triggerMentionNotifications` returns early for direct rooms, excludes sender, and excludes mentioned users whose `blockedUsers` contains the sender. | Activity mention recipients must match these semantics: group only, non-sender, not a mentioned user who blocked the sender. Implement an Activity-side recipient helper (do not modify WS1-owned `shared.ts`); hydration applies current-access predicates. |
| Friendship service | `server/src/services/friendship.ts#sendFriendRequest` returns `{ friendship, created }`; only the `created` branch emits `friend:request` and friend-request push. Actual function name is `sendFriendRequest` (not `createFriendRequest`). `acceptFriendRequest`, removal/block helpers operate on the same model. | Hook belongs in the `created` branch after row creation, dedupe `friend_request:<friendshipId>`. Existing friend events/push remain unchanged. No Activity on acceptance or existing-request conflict. |
| Room membership service | `server/src/services/room.ts`: `joinPublicRoom` has no group-add hook; `addMemberToRoom` checks group/admin/target/not-already-member, performs `findByIdAndUpdate` `$addToSet`, emits system message and `broadcastRoomUpdated`; `removeMemberFromRoom`, `leaveGroupRoom`, `deleteRoomService`, `cleanupParticipantAccess`, `cleanupPermanentRoomPreferences` are existing cleanup paths. | Hook only successful direct add in `addMemberToRoom` with stable key `group_added:<roomId>:<userId>`; no Activity for public self-join, group creation, or already-member error. Add cleanup calls without rewriting WS1 preference/socket-leave logic. |
| WebRTC/lifecycle | `server/src/socket/webrtcHandler.ts` defines in-memory `ActiveCall` with only `callId`, `callerId`, `calleeId`, `roomId`, `callType`; `calls` Map and 7s disconnect timers exist. `call:initiate` emits `call:incoming` to `getUserSocketIds(calleeId)`; `call:accept`, `call:reject`, `call:end`, signal handlers, and disconnect grace exist. | Extend in-memory `ActiveCall` with `acceptedAt: Date | null` and `incomingOffered: boolean`; set `acceptedAt` on accept; set `incomingOffered` only when at least one callee socket was actually emitted to; classify caller end before accept only when offered. No schema change. |
| Socket delivery utilities | `server/src/utils/socket.ts` exports `emitToUser`, `emitConversationState`, `leaveRoomForUser`, `removeUserFromRoomRealtime`, `emitForceLogout`; `server/src/socket/onlineUsers.ts` owns user-to-socket IDs. | Reuse `emitToUser` for `activity:new`/`activity:read`; no room broadcast. |
| Errors/validation | `server/src/utils/errors.ts` has `AppError`, `ValidationError`, `NotFoundError`, `ForbiddenError`, `sendError`, `handleError` with `{ success:false, error:{ code, message, details? } }`. `server/src/middleware/validate.ts` validates `{ body, params, query }` with Zod and returns `400 VALIDATION_ERROR`. `server/src/validations/index.ts` has `objectId`, `messagesQuerySchema`, room schemas. | Add strict Activity/context schemas and use existing `auth`, `validate`, and `handleError`. Identity always comes from `req.user`; never accept recipient/user IDs from request input. |
| Route mounting | `server/src/index.ts` mounts `/api/messages`, `/api/rooms`, etc., and applies global `generalLimiter`; `server/src/routes/messages.ts` has `/:roomId/export`, `/:roomId/thread/:messageId`, `/:messageId/read-details`, then `/:roomId`. | Mount `/api/activity` in `server/src/index.ts`. Declare `GET /:roomId/context` before `GET /:roomId` in `server/src/routes/messages.ts`; validate both IDs. |
| Message service/controller | `server/src/services/message.ts` exports `POPULATE_SENDER`, `POPULATE_PARENT`, `getRoomMessages`, `getThreadReplies`, `getMessageReadDetails`, etc.; `getRoomMessages` participant-checks, excludes `deletedFor`, sorts descending by `createdAt/_id`, and returns `{ messages, hasMore }`; `server/src/controllers/messageController.ts` uses `handleError`. | Append `getMessageContext` using existing population shapes; do not change `getRoomMessages` or latest pagination. Add controller and query validation for context. |
| Logger | `server/src/config/logger.ts` exports `logger` and `childLogger(Record<string, unknown>)` backed by Pino; dev uses `pino-pretty`, production structured logs. Existing tests mock `../config/logger` (`error`, `warn`, `info`). | Use existing Pino only; fixed event names as log messages; allowlisted fields only. Ensure logger mocks/tests can capture events and assert no sensitive content. |
| Mongo/index setup | `server/src/config/db.ts` uses `mongoose.connect` with default index behavior; `server/src/__tests__/db.ts` calls `model.init()` for all registered models when connecting test DB. Standalone `MongoMemoryServer` is used (no replica set/transactions). | Activity indexes (unique, list, unread, TTL) are declared on schema; tests verify actual indexes. No transactions/outbox. |
| Existing test infrastructure | Vitest + Supertest + Socket.IO client + MongoMemoryServer; patterns in `server/src/__tests__/conversationPreferences.test.ts`, `conversationRealtime.test.ts`, `conversationMembership.test.ts`, `webrtc.test.ts`, `routeAuth.test.ts`, `socketUtils.test.ts`, `db.ts`. Logger mocks already used in `errorHandler.test.ts`/`routeAuth.test.ts`. | Reuse existing setup/helpers; add focused WS2 suites. No new test dependencies or scripts expected. |

### B.1 Baseline integrity observations

- Committed WS1 provides the preference/read/revision contracts, `conversation:*` events, `emitToUser`/socket-leave helpers, and existing mention/push paths. WS2 must consume these as-is.
- WS1 has no `Activity` model/service/routes/types and no message-context endpoint; these are genuinely new WS2 surfaces.
- Existing `sendFriendRequest` name and `{ friendship, created }` return shape are verified; any plan referencing `createFriendRequest` would be wrong.
- `server/src/socket/shared.ts`, `server/src/utils/socket.ts`, `server/src/socket/readHandler.ts`, `server/src/routes/rooms.ts`, and `server/src/controllers/roomController.ts` are WS1-owned in the parent plan. WS2 should only call their exports or make narrowly additive edits where the parent matrix explicitly permits WS2 (`messageHandler.ts`, `room.ts`, `services/friendship.ts`, `webrtcHandler.ts`). Avoid forking socket helpers.
- `Message.create` paths in `messageHandler.ts` currently trigger existing notifications with `.catch(() => {})` after persistence. Activity recording must be awaited and failure-isolated without changing those existing notification behaviors or ack semantics on source failure.

---

## C. Data Model, Indexes and Retention

### C.1 New `Activity` collection

File: `server/src/models/Activity.ts` (new). Interface: `IActivity` added to `server/src/types/index.ts`. Shared payloads: append to `shared/types.ts` after WS1 contracts; do not alter existing types.

| Field | Schema type | Rules | Purpose |
|---|---|---|---|
| `recipient` | `ObjectId`, ref `User`, required | Derived only from source/hook target user, never request body/query. | Ownership boundary; every list/count/read/cleanup query scopes by recipient. |
| `actor` | `ObjectId`, ref `User`, required | User who caused event (message sender, requester, adder/admin, caller). | Hydrated from current `User` public fields; never store name/avatar snapshot. |
| `type` | String enum required: `mention`, `reply`, `friend_request`, `group_added`, `missed_call` | Fixed taxonomy D2. No other values. | Hydration/target rules and log `activityType`. |
| `room` | `ObjectId`, ref `Room`, default `null` | Required for `mention`, `reply`, `group_added`, `missed_call`; `null` for `friend_request`. | Room access/membership check and display resolution. |
| `message` | `ObjectId`, ref `Message`, default `null` | Required for `mention`, `reply`; `null` otherwise. | Message existence/content preview source after authorization. |
| `friendship` | `ObjectId`, ref `Friendship`, default `null` | Required for `friend_request`; `null` otherwise. | Pending/incoming vs accepted target resolution. |
| `callType` | String enum `audio`/`video` or `null`, default `null` | Set only for `missed_call`; absent otherwise. | Missed-call display metadata; no call state/history. |
| `dedupeKey` | String required, `maxlength: 160` | Stable source identity, unique per recipient. | Idempotent hook/retry/concurrency boundary. |
| `readAt` | Date, default `null` | Non-null means read; only recipient-scoped read mutations change it. | Read state and unread index. |
| `createdAt` | Date (Mongoose timestamps) | Event time and TTL basis. | Sort/cursor, 90-day logical cutoff, TTL. |
| `updatedAt` | Date (Mongoose timestamps) | Mongoose maintenance; read changes also update timestamp. | Audit/debug only; not an API field. |

Model validation must enforce the required enum/maxlength/nullable reference shape. Type-specific reference invariants (for example `message` present for `mention`/`reply`, `friendship` present for `friend_request`, `callType` present for `missed_call`) are enforced by the write service input and covered by tests; the schema should reject mismatched/unknown enums and oversized dedupe keys even if called directly.

No content, preview, user names, avatars, room names, mentions list, or other mutable display snapshots are stored. Activity rows are immutable except `readAt` (and `updatedAt`).

### C.2 Dedupe key contract

| Type | Source identity | Key | Recipient(s) |
|---|---|---|---|
| `mention` | Persisted group message or reply with mentions | `mention:<messageId>` | Each eligible mentioned group member (group-only; exclude sender and recipients matching existing mention block filter) |
| `reply` | Persisted reply whose parent has an author | `reply:<messageId>` | Parent author, unless self, blocked, or already included as a mention recipient for that reply |
| `friend_request` | Newly created `Friendship` row | `friend_request:<friendshipId>` | Request recipient |
| `group_added` | Successful direct add in `addMemberToRoom` | `group_added:<roomId>:<userId>` | Added member (`userId` is the recipient) |
| `missed_call` | Offered unaccepted call ended by caller | `missed_call:<callId>` | Callee |

All keys stay under 160 characters using ObjectId strings/UUID call IDs. `messageId` and `friendshipId` are unique source IDs; `group_added` deliberately uses a stable room/member key instead of a random event/request ID so duplicate/concurrent add hooks cannot duplicate within the row lifetime. Re-adding a member within 90 days while the prior row exists is treated as deduped; after physical TTL deletion, a later re-add may create a new row. The owner approved **Option A** in Section D.9.1: preserve the `group_added` row across leave/removal as the dedupe record and exclude `group_added` from leave/removal cleanup.

One recipient can legitimately have both `mention:<messageId>` and `reply:<messageId>`? Per D2/§5.3, if the parent author is also mentioned in the reply, mention wins and only `mention` is created for that recipient; other mentioned users get `mention`; the parent author who is not mentioned gets `reply`. One item per recipient per message/reply event.

### C.3 Required indexes

Declare all four on `Activity` schema:

| Index | Options | Supports |
|---|---|---|
| `{ recipient: 1, dedupeKey: 1 }` | unique | Idempotent insert boundary; duplicate key `11000` means already recorded/deduped. |
| `{ recipient: 1, createdAt: -1, _id: -1 }` | standard | Descending keyset pagination by `(createdAt, _id)` and 90-day cutoff. |
| `{ recipient: 1, readAt: 1, createdAt: -1, _id: -1 }` (WS2 proposed refinement; canonical lists `{ recipient: 1, readAt: 1, createdAt: -1 }`) | standard | Unread candidate scan/count within cutoff and `readAt: null` filters, ordered deterministically by `(createdAt, _id)`. |
| `{ createdAt: 1 }` | `expireAfterSeconds: 7776000` (90 * 24 * 60 * 60) | TTL physical deletion backstop only. |

**Unread index ordering evaluation:** Canonical §5.3 lists `{ recipient: 1, readAt: 1, createdAt: -1 }`. Unread candidate queries use equality filters on `recipient` and `readAt: null`, a `createdAt >= cutoff` range, and deterministic sort `{ createdAt: -1, _id: -1 }` (with cursor where applicable). The three-field index supports prefix equality and the `createdAt` range, but lacks the `_id` tie-breaker required by the requested sort; MongoDB cannot guarantee a fully index-supported sort for `(createdAt, -1; _id, -1)` from that index and may need a blocking sort when timestamps tie or for deterministic batch ordering. Adding `_id: -1` produces `{ recipient: 1, readAt: 1, createdAt: -1, _id: -1 }`, matching the list index's `(createdAt, _id)` suffix and supporting the count scan's deterministic batched ordering and keyset predicates without a blocking sort. This is an index implementation refinement, not a parent-level API/semantic contract change; canonical `docs/design/PHASE-4-PLAN.md` remains unchanged. Record the proposed four-field index in WS2 and **require `explain()` verification during implementation** (for the unread count query and deterministic ascending/descending cursor variants) confirming index use and no unexpected blocking sort before treating it as final.

Index deployment follows existing Mongoose schema index behavior (`server/src/config/db.ts`; test setup calls `model.init()` in `server/src/__tests__/db.ts`). Do not add a migration/backfill or new index infrastructure. Verify indexes in tests via `Activity.collection.indexes()` / `indexInformation()` including unique flag and TTL `expireAfterSeconds === 7776000`, and include `explain()` assertions/evidence for the proposed unread index during implementation.

### C.4 Retention and logical cutoff

- **Logical cutoff:** every list/page scan, unread count, and count recomputation applies `createdAt >= now - 90 days` (computed per request from server time), even if the TTL monitor has not deleted expired documents.
- **TTL backstop:** MongoDB TTL deletion is asynchronous (typically ~60s monitor cadence) and must never be relied on for authorization, correctness, or immediate disappearance. Tests explicitly insert rows older than 90 days and verify they are excluded without waiting for TTL deletion.
- **Cursor independence:** keyset cursor is a value predicate on `(createdAt, _id)`, not a lookup of the cursor row. A cursor referencing an expired/TTL-deleted row still works; combining it with the cutoff can yield an empty page, which is valid.
- **Physical cleanup:** TTL eventually removes all Activity rows including unread rows. Read-time auth and logical cutoff are primary; cleanup helpers reduce orphaned rows earlier.
- **Reappearance rule:** if a reference becomes inaccessible then accessible again before expiry (for example unblocking), still-retained unread rows may legitimately reappear; no cached counters or extra denormalized state should prevent this.

---

## D. Service Architecture, Reliability and Source Hooks

### D.1 Planned files and responsibilities

| File | Status | Responsibility |
|---|---|---|
| `server/src/models/Activity.ts` | New | Mongoose schema, indexes/TTL, model export. |
| `server/src/types/index.ts` | Edit | Add `IActivity`; no changes to existing interfaces. |
| `shared/types.ts` | Edit (append) | Add Activity and context shared payload types after frozen WS1 types. |
| `server/src/services/activity.ts` | New | Constants (types/source labels/legacy TTL), write pipeline, logging helpers, shared authorization/hydration, unread count, list pagination, read mutations, cleanup helpers, `emitActivityNew`/`emitActivityRead` helpers. |
| `server/src/controllers/activityController.ts` | New | HTTP handlers for list, unread count, read; `handleError`; no business logic beyond request mapping. |
| `server/src/routes/activity.ts` | New | Auth + validation routes. |
| `server/src/validations/index.ts` | Edit (append) | Strict Activity query/body schemas and message-context validation. |
| `server/src/index.ts` | Edit | Import/mount Activity router at `/api/activity`. |
| `server/src/socket/messageHandler.ts` | Edit (additive) | Mention/reply Activity hooks after persisted `Message.create`; preserve WS1 hints/push/notifications/ack. |
| `server/src/services/friendship.ts` | Edit (additive) | `friend_request` hook in `sendFriendRequest` `created` branch; cleanup when friendship removed/deleted. |
| `server/src/services/room.ts` | Edit (additive) | `group_added` hook after successful `addMemberToRoom`; cleanup calls in existing removal/leave/delete paths. |
| `server/src/socket/webrtcHandler.ts` | Edit | Add `acceptedAt`/`incomingOffered` in memory, classify narrow caller `call:end`, call Activity write failure-isolated. |
| `server/src/services/message.ts` | Edit (append) | Add `getMessageContext`; do not alter existing queries/pagination. |
| `server/src/controllers/messageController.ts` | Edit (append) | Add `getMessageContext` controller using `handleError`. |
| `server/src/routes/messages.ts` | Edit (additive) | Declare `GET /:roomId/context` before `GET /:roomId`. |
| `server/src/services/user.ts` | Edit (additive) | Cleanup hook in `deleteAccount` (recipient- and actor-owned Activity); optional cleanup on block/unfriend integration only where existing friendship deletion occurs. |
| `server/src/__tests__/*.test.ts` | New tests | WS2 matrix in Section H. |

No changes to WS1-owned `server/src/socket/shared.ts`, `server/src/utils/socket.ts`, `server/src/socket/readHandler.ts`, `server/src/routes/rooms.ts`, or `server/src/controllers/roomController.ts` except consuming existing exports. `server/src/services/room.ts` and `messageHandler.ts` are shared by WS1/WS2 per parent matrix; WS2 additions go after existing WS1 logic without rewriting it.

### D.2 Write pipeline (best-effort, idempotent, bounded)

Planned service API: `recordActivity(input)` accepts validated internal input `{ recipient, actor, type, room?, message?, friendship?, callType?, dedupeKey, source, sourceId }` and returns a result distinguishing `created`, `deduped`, or `failed`, including the created document for emission. It never throws expected write failures to callers; source hooks still guard unexpected rejection so source success/ack cannot be broken.

Flow for each event:

1. **Source persisted first.** Activity is requested only after the authoritative write/transition succeeds:
   - message/reply: after `Message.create` resolves;
   - friend request: after `Friendship` creation resolves in the `created` branch;
   - group add: after `Room` update resolves for a genuinely new direct member;
   - missed call: after the caller's in-memory `call:end` transition is validated and the call is removed/ended.
2. **Validate/build input** (type/ref invariants, dedupe key <=160). Invalid internal input is a programming/data issue: log safe failure identity, do not create a row, do not throw to source flow.
3. **Attempt insert** with Mongoose create/upsert semantics relying on unique `(recipient, dedupeKey)`:
   - If Mongo duplicate key `11000` (check `code === 11000`, regardless of which unique index as long as Activity recipient/dedupe boundary): treat as deduped success. Log `activity_write_duplicate` at info/debug with outcome `deduped`; return `deduped`; emit nothing.
   - If insert succeeds: row is new. Return `created` with document; hook may call `emitActivityNew` after hydration.
   - If error is classified retryable/transient (for example recognized Mongo/network transient error names/codes): perform **at most one immediate bounded retry** (maxAttempts = 2; no unbounded backoff/timers). Log `activity_write_retry` at warn for the first failure with attempt `1`, maxAttempts `2`, safe error identity before retrying.
     - Retry succeeds with new row: log `activity_write_recovered` at info with attempts `2`, retryOutcome `succeeded`; return `created`.
     - Retry hits duplicate `11000`: log `activity_write_duplicate` with outcome `deduped` (deduped success, never failure); return `deduped`; emit nothing.
     - Retry fails: log `activity_write_failed` at error with attempts `2`, retryOutcome `failed`, safe error identity; return `failed`.
   - If error is non-retryable (including schema/validation or unknown classified non-transient): do not retry; log `activity_write_failed` at error with attempts `1`, retryOutcome `non_retryable`, safe error identity; return `failed`.
4. **Failure isolation:** the source hook awaits the bounded call, catches any unexpected rejection, and proceeds with existing source notifications and success/ack. A failed Activity write never rolls back source state, never emits `activity:new`, and is never presented as recoverable by refetch.
5. **Emission after creation:** only for `created` results, call `emitActivityNew(io, createdDocument)` which runs the same two-stage authorization/hydration helper (Stage A before any content load, then Stage B only if authorized); if authorized, emit `activity:new` with `ActivityItemPayload` to recipient sockets via `emitToUser`. Hydration/emit failures after a successful write are logged separately as a safe emit/hydration diagnostic (for example fixed message `activity_emit_failed` with `activityType`, `source`, `sourceId`, `outcome`, safe `errorName`/`errorCode`, no content); they are not logged as write failures and do not alter the persisted row. If the row fails authorization/hydration, emit nothing.

Concurrency: two hooks/requests inserting the same `(recipient, dedupeKey)` race on the unique index; one creates, the other receives `11000` and treats it as deduped. Only the created path can emit; no duplicate `activity:new` for the same row. The write is awaited so tests can observe the row after source ack, but failure cannot change source success.

### D.3 Activity observability contract

Use `childLogger({ component: "activity" })` or equivalent fixed Pino context from `server/src/config/logger.ts`. No new provider, transport, or monitoring infrastructure.

Fixed write event names (Pino message strings; no dynamic event text):

| Event | Level | When | Allowlisted fields (plus fixed event/framework fields) |
|---|---|---|---|
| `activity_write_duplicate` | info/debug | Duplicate-key `11000` at initial or retry attempt; deduped success | `activityType`, `source`, `sourceId`, `attempt` or `attempts`, `outcome: "deduped"`, safe `errorName`/`errorCode` if useful |
| `activity_write_retry` | warn | First transient failure about to retry | `activityType`, `source`, `sourceId`, `attempt: 1`, `maxAttempts: 2`, safe `errorName`/`errorCode` |
| `activity_write_recovered` | info | Retry succeeded with new row | `activityType`, `source`, `sourceId`, `attempts: 2`, `retryOutcome: "succeeded"` |
| `activity_write_failed` | error | Final failure (retry exhausted or non-retryable) | `activityType`, `source`, `sourceId`, `attempts` (`2` or `1`), `maxAttempts: 2`, `retryOutcome: "failed"` or `"non_retryable"`, `outcome: "failed"`, safe `errorName`/`errorCode` |

Allowlist definitions:

- `activityType`: one of the five enums.
- `source`: one of `mention_message`, `reply_message`, `friend_request`, `group_added`, `missed_call`.
- `sourceId`: message ID for mention/reply, friendship ID for friend_request, room ID for group_added, callId for missed_call.
- `attempt`/`attempts`/`maxAttempts`: positive integer counters; `maxAttempts` always `2`.
- `retryOutcome`: `succeeded`, `failed`, or `non_retryable` (only in recovered/failed contexts; duplicate uses `outcome: "deduped"`).
- `outcome`: fixed `deduped` / `failed` where applicable.
- `errorName`: sanitized `error.name` string only (e.g. `MongoServerError`, `ValidationError`).
- `errorCode`: numeric or string Mongo/application error code only if primitive; never an object.

Forbidden in logs: message content or preview; mentions; names/emails/avatars; tokens/JWT/cookies/auth headers; request/query/body/socket payloads; raw Mongo documents; raw Error objects; stack traces; connection strings/credentials. Retry classification/logging helpers derive only allowlisted primitives and discard the raw error object after extraction. Cleanup/emit diagnostics may use safe IDs/error identity but must follow the same privacy rule and must not be confused with write outcome events.

Tests capture logger calls and assert exact event strings/fields and absence of sentinel sensitive content, user names/emails, tokens, raw docs, and `stack`/raw error objects.

### D.4 Shared authorization and hydration

One shared Activity authorization/hydration module/section in `server/src/services/activity.ts` must be used by:
- `GET /api/activity` page hydration;
- `GET /api/activity/unread-count` candidate authorization;
- `POST /api/activity/read` count recomputation;
- `emitActivityNew` single-row hydration;
- any count recomputation used in read responses/events.

Algorithm for a batch of candidate Activity rows belonging to `recipientId`, split into two explicit stages:

**Stage A — Authorization and reference resolution**

1. **Reference projection:** query only fields needed (`_id`, `recipient`, `actor`, `type`, `room`, `message`, `friendship`, `callType`, `createdAt`, `readAt`). Batch-load current references by unique IDs using `$in`; no per-row queries.
2. **Room load:** `Room.find({_id: {$in: roomIds}}).select("type name avatar participants").lean()`. Map by ID.
3. **Message metadata load (only mention/reply):** `Message.find({_id: {$in: messageIds}}).select("_id room sender type deleted deletedFor createdAt").lean()`. Map by ID. **Do not select `Message.content` or any preview-bearing field in Stage A.** Metadata eligibility requires existence, `room` matches Activity room, `type !== "system"`, `deleted !== true`, and `deletedFor` does not include recipient ID.
4. **Friendship load (only friend_request):** `Friendship.find({_id: {$in: friendshipIds}}).select("requester recipient status").lean()`. Map by ID. Eligibility requires existence and matching source relationship (requester/recipient corresponds to actor/recipient as stored; at minimum recipient is current user and actor is requester); block hides it; pending vs accepted determines target.
5. **User load:** batch-load actors and direct-room other participants needed for display with existing safe public select (`PublicUserPayload` fields, `SENDER_USER_SELECT`/similar constants as appropriate), and batch-load block state in batches: recipient's `blockedUsers` plus users whose `blockedUsers` contains recipient. Do not expose blocked lists.
6. **Apply per-type predicates (Section G) before any content load:**
   - mention/reply: eligible message metadata + Room exists and `participants` contains recipient; if Room type `direct`, not blocked between recipient and other participant. For group rooms, membership is required; block does not hide general group membership (mention source already applied mention block filter).
   - friend_request: Friendship exists, actor/requester relation valid, recipient is current user; if either side blocks the other, omit; pending requires `friendship.recipient` equals recipient for incoming tab classification (if pending but recipient is requester somehow, target friendship tab null/normal handling; in practice Activity recipient is the request recipient); accepted remains visible with `/friends`; missing friendship omitted.
   - group_added: Room exists, `type === "group"`, `participants` contains recipient.
   - missed_call: Room exists, `type === "direct"`, `participants` contains recipient, not blocked between participants; `callType` required.
   - required actor User exists; if referenced actor is gone, omit row (read-time authorization/no stale actor leak). The frozen `ActivityItemPayload.actor` type remains `PublicUserPayload | null` for contract compatibility, but current five sources do not deliberately emit a null actor when actor is missing.
7. Produce the authorized candidate set. **Omit unauthorized candidates** here; never leak why (deleted, `deletedFor`, removed, blocked) in API responses or logs (no per-user deletion details). Unauthorized rows do not count toward unread count and never reach Stage B.

**Stage B — Authorized content hydration**

1. Collect message IDs only from authorized `mention`/`reply` candidates that passed all Stage A predicates. If that set is empty, skip the message-content query entirely.
2. **Content fetch:** `Message.find({_id: {$in: authorizedMessageIds}}).select("_id content").lean()` (or equivalent projection returning only `_id` and `content`). Content is never selected for unauthorized candidates. If an authorized id is gone, omit that row rather than inventing a preview.
3. Build `preview` only for `mention`/`reply`, from the authorized document content, truncated to 140 chars (same ellipsis pattern convention as existing helpers, e.g. >140 => first 137 + `...`; attachment-only empty content yields empty preview; no snapshot).
4. Build final items:
   - `actor` from current public user fields;
   - `room`: for non-null room, `{ id, type, name, avatar }`; for direct rooms include `otherUser` (current public payload of the other participant) and for display name/avatar use current room/other-user data per contract; group uses current `Room.name`/`Room.avatar`;
   - `callType` only for `missed_call`;
   - `target`: `mention`/`reply` => `{kind:"message", roomId, messageId}`; `group_added`/`missed_call` => `{kind:"room", roomId}`; `friend_request` => pending incoming for recipient `{kind:"friends", tab:"incoming"}`, otherwise (accepted or resolved) `{kind:"friends", tab:null}`; missing source omitted;
   - preserved `id`, `type`, `createdAt` ISO, `readAt` ISO or `null`.

**Application by caller:**

- **List hydration (`GET /api/activity`):** Stage A for the candidate batches, then Stage B only for authorized message IDs; skip unauthorized rows before page fill/cursor logic.
- **Unread-count hydration:** Stage A only (authorization/count requires no message content, so no Stage B content query is made).
- **`activity:new` hydration:** Stage A for the newly created row, then Stage B only if it passed; emit nothing if unauthorized.
- **Read response/count recomputation:** Stage A only via the same unread-count helper.

All reference and content loads are batched `$in` queries; no N+1 queries, and `Message.content` is never projected, fetched, or logged for candidates that failed or never passed authorization.

Authorization is read-time and current-state based, not cached; no cross-user view or shared cache. The same resolver drives single-item `activity:new`, so list/count/new agree on visibility.

### D.5 Bounded unread count algorithm

`getUnreadCount(recipientId, now = new Date())` returns `{ unreadCount, unreadCountComplete }` using the unread index and shared authorization.

- Cutoff: `cutoff = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000)`.
- Base candidate filter: `{ recipient, readAt: null, createdAt: { $gte: cutoff } }`, projection only `_id`, `type`, `actor`, `room`, `message`, `friendship`, `callType`, `createdAt` (and `readAt` if convenient), sorted in batches by the deterministic `{ createdAt: -1, _id: -1 }` order supported by the proposed unread index `{ recipient: 1, readAt: 1, createdAt: -1, _id: -1 }` (Section C.3; verify with `explain()`).
- Fetch batches of 100 candidates. Hydrate/authorize candidates using the shared predicate logic. Batch reference lookups by `$in` per batch; memory O(batch). Count authorized unread candidates.
- Hard cap: at most **500 candidate documents** are hydrated/authorized per count request. Use at most one key-only lookahead (`_id` query/extra row) to determine whether any additional candidate exists beyond the first 500. Stop as soon as all candidates are exhausted or 500 candidates have been processed.
- Completeness:
  - If the query exhausts at or before 500 candidates and no additional lookahead candidate exists: return exact authorized count (`unreadCount`) and `unreadCountComplete: true`.
  - If a 501st candidate exists (lookahead key present) after 500 processed: return the number of authorized unread candidates found among the 500 processed (guaranteed lower bound) and `unreadCountComplete: false`. Do not hydrate/authorize the 501st for count; its existence alone sets incomplete. Do not clamp a larger count to 500 and call it exact.
  - The 500 cap counts candidate documents processed, including candidates later found unauthorized/expired? Expired candidates are excluded by the query cutoff (not projected); unauthorized candidates within the 500 still consume the candidate budget, so truncation truthfully reflects scan bound. Lower bound counts only authorized items found.
- Never return a raw count of all `readAt: null` rows. An empty incomplete zero is possible and must retain `unreadCountComplete: false` so clients do not render it as exact and can still offer mark-all-read. Mark-all-read remains available regardless of completeness.
- Recompute after read mutations using the same helper; no counters/caching/workers/second source of truth.

### D.6 Keyset pagination (`GET /api/activity`)

- Inputs: `limit` integer 1-30 default 20; `filter` `all` default or `unread`; optional opaque `cursor`. Reject malformed values with `400 VALIDATION_ERROR` (controller/validation).
- Cursor encoding: base64url of `${createdAt.toISOString()}|${objectIdHex}`. Validation: strict base64url characters, decode UTF-8, exactly one separator, valid ISO timestamp/date, 24-hex ObjectId. Invalid/corrupt cursor -> `400`; cursor never overrides recipient scope or cutoff.
- Query scope: `{ recipient: req.user._id, createdAt: { $gte: cutoff } }`; if `filter === "unread"` add `readAt: null`; if cursor present add descending keyset predicate `(createdAt < cursor.createdAt) || (createdAt === cursor.createdAt && _id < cursor._id)`. Sort `{ createdAt: -1, _id: -1 }`.
- Batch/page-fill: fetch raw candidate rows in batches sized to `limit` (projection limited to references/fields in D.5). Batch-process each raw row through the shared authorization; append authorized items in raw order until `limit` items are collected. Skip unauthorized/expired rows. Scan **at most three batches** for page fill (maximum candidate scan bounded to 3 * limit raw rows). Track the last scanned raw row.
- Cursor output:
  - Set `nextCursor` after the last scanned row using the same encoding when the page filled before raw exhaustion, or when the three-batch scan cap was reached with a full batch/likely remaining rows. A conservative non-null cursor from a full batch is acceptable; an empty follow-up page is valid cursor semantics.
  - Set `nextCursor = null` when raw scan is exhausted and no more rows exist.
  - Cursor is based on the last scanned raw row, not an array index or hydrated item index; unauthorized rows between returned items are skipped correctly, and a deleted/expired cursor row still works because the predicate is value-based.
- Include fresh bounded `unreadCount`/`unreadCountComplete` from D.5 on every page response (independent of `filter`). Do not mutate read state on GET. `items` is hydrated `ActivityItemPayload[]` in descending `createdAt/_id` order; empty pages are allowed with cursor semantics.
- List hydration must not leak unauthorized rows; all rows belong to recipient due query scope.

### D.7 Read mutations and socket event helper

- `POST /api/activity/read` with strict union:
  - `{ ids: string[] }`: 1-50 unique valid ObjectIds; reject empty, >50, duplicates/invalid IDs, extra keys with `400`.
  - `{ all: true }`: no other keys; reject false/other types/extra keys with `400`.
- IDs path: recipient-scoped update on `{ _id: {$in: ids}, recipient: req.user._id, readAt: null }`, setting `readAt: serverNow` (server timestamp only). Use per-ID conditional updates or equivalent so the response can return **actually updated owned IDs** (IDs that transitioned from unread to read in this request); IDs belonging to other users, nonexistent, invalid/unowned, or already-read are not returned and never modified. Bound work to 50 IDs. Never trust request IDs as ownership; filter includes recipient.
- All path: capture `through = new Date()` server now; update `{ recipient: req.user._id, readAt: null, createdAt: {$lte: through} }` with `$set: { readAt: through }`. Return `through` as ISO string. New events created after `through` remain unread; duplicate/idempotent call returns updated count with no error. (Whether `through` or server now is used for readAt, return the same captured timestamp contract; use server time consistently.)
- After update (or idempotent no-op), recompute bounded unread count with D.5; response is `200` with `ActivityUnreadCountPayload & { ids?: string[]; through?: string }` (`ids` present for IDs request, `through` present for all request; `unreadCount` and `unreadCountComplete` always present).
- Emit `activity:read` to all and only recipient sockets (via `emitToUser`) after persistence/count recomputation with `{ ids? , through?, unreadCount, unreadCountComplete }` matching the response. Idempotent requests still recompute/emit current state so multi-tab sync converges; no event on validation/auth errors.
- If count recomputation fails after update? Treat response/emit failure safely: update is persisted; error path should not report a false exact count. Prefer compute count inside try; if read update succeeded but count fails, return existing error handling behavior without fabricated count/event, or log safe failure. Plan chooses: update and count are separate operations; a count failure returns error envelope/no event (read state remains committed; retry/refetch count recovers) and logs safe diagnostics without content. Tests cover normal/idempotent paths; partial count failure behavior is explicit and never returns unverified exact counts.

### D.8 Source hooks (all five)

All hooks compute Activity input from the persisted source ID/state, call the awaited failure-isolated write, and (only when newly created) hydrate+emit `activity:new` to the recipient sockets via `emitToUser`. No hook stores message content or payload snapshots. Existing source event ordering/emissions remain intact.

| Hook | Exact integration point | Input and filter rules | Dedupe key | Emission |
|---|---|---|---|---|
| Group mention | `server/src/socket/messageHandler.ts` after `Message.create` resolves in both regular `message` and reply paths (use persisted `message._id`, `roomId`, `userId`, `message.mentions`, and persisted message type) | Activity recipient helper: room must be group (direct returns none); mentioned IDs come from persisted `message.mentions` (do not parse content again); exclude sender; exclude mentioned users whose `blockedUsers` contains sender, matching `triggerMentionNotifications` block filter. Create one row per eligible recipient with actor=sender, room, message. Runs for replies too; reply parent author mentioned receives mention not reply. | `mention:<messageId>` per recipient | Hydrate each created row; emit `activity:new` to each recipient only if current auth allows. |
| Reply | Same `messageHandler.ts` reply path after `Message.create`; use persisted parent author ID (`parent.sender`) and persisted reply ID/mentions | Parent must exist with an author; recipient = parent author. Skip if parent author is sender, if parent author is in the eligible mention recipients for this reply (mention wins), or if blocked between sender and parent author (use existing block helper semantics for reply; exclude blocked relationships). Create `reply` with actor=sender, room, message. Does not require `@` mention. | `reply:<messageId>` | Hydrate/emit as above; only parent author; dedupe ensures at most one. |
| Friend request | `server/src/services/friendship.ts#sendFriendRequest` only in branch where a new friendship row was created (`created` non-null, including upsert-created and race-resolved newly created path), after row persisted | Recipient = target/request recipient; actor = myId/requester; friendship = created._id; room/message/callType null. Existing request (`created` false), conflict, accept, cancel, removal, block create no Activity; `acceptFriendRequest` creates none. Do not suppress existing `friend:request` socket/push on Activity failure. | `friend_request:<friendshipId>` | Use `getSocketIO()` if available; hydrate/emit after creation; if no IO just persist. |
| Group added | `server/src/services/room.ts#addMemberToRoom` after successful `Room.findByIdAndUpdate` (and existing source updates) for the newly added member; not for `joinPublicRoom`, group creation, already-member error, or failed admin validation | Recipient = newly added `newMemberId`; actor = adding admin `myId`; room = roomId; room must be group and contains recipient. Stable dedupe even if re-added later while row exists; Option A approved (D.9.1): preserve the row across leave/removal so re-add inside retention reuses it without duplicate item or `activity:new`. | `group_added:<roomId>:<userId>` (`userId` = recipient) | Use `getSocketIO()` if available; hydrate/emit to added member; existing room broadcasts unchanged. |
| Missed call | `server/src/socket/webrtcHandler.ts` in caller `call:end` branch, before/while removing call; only when `userId === call.callerId`, `call.acceptedAt === null`, and `call.incomingOffered === true` | Recipient = `call.calleeId`; actor = caller; room = `call.roomId`; callType = `call.callType`; no message/friendship. `incomingOffered` set true at initiation only when `getUserSocketIds(calleeId)` is non-empty and `call:incoming` was emitted to at least one currently connected callee socket (set after/inside successful emit loop using actual socket IDs). Set `acceptedAt` on `call:accept` (server Date) and leave `incomingOffered` as recorded. No offline/no-socket cancel, reject, accept-then-end, disconnect grace, restart, unknown call, or callee-end Activity. Repeated end is no-op after call removal. | `missed_call:<callId>` | Call already transitioned/removed and existing `call:ended` emitted; awaited failure-isolated Activity write then hydrate/emit using `io` if still applicable; Activity failure does not fail end/ack or resurrect call. |

Hook placement details:

- **messageHandler:** preserve existing `message`/`thread_reply` emits, `emitConversationMessageHints`, push, `triggerMentionNotifications`, quota handling, and client-message-id duplicate behavior. Run Activity write(s) after `Message.create` and source persistence, before ack, with all failures caught/isolated; do not change quota refund semantics for Activity failure. For reply, compute mention recipients and reply recipient together so mention-wins logic is deterministic.
- **friendship:** preserve existing `friend:request` emit and push; add Activity write in `created` path after source exists (with safe isolation). Existing `acceptFriendRequest`/removal paths unchanged except optional best-effort cleanup when a friendship is deleted.
- **room:** preserve `emitSystemMessage`/`broadcastRoomUpdated` and return `updated`; add awaited failure-isolated `group_added` write after successful update. Existing admin/membership validation errors return before hook.
- **webrtc:** extend only in-memory interface/state and hooks. Initialization sets `acceptedAt: null`, `incomingOffered: false`; emit loop sets `incomingOffered = true` only if at least one callee socket was actually emitted to. Accept sets `acceptedAt = new Date()` when accepting a valid call before emitting `call:accepted`; reject/remove/disconnect clear call as today and create no Activity. Caller `call:end` captures `shouldRecordMissed` before removal; remove call/timers and emit existing `call:ended`; then best-effort record missed call if condition true; ack success regardless of Activity outcome.

### D.9 Cleanup integration (best-effort)

Add safe cleanup helpers in `activity.ts`, each wrapped/caught so cleanup failure never fails the source operation; TTL and read-time auth remain backstops. No cleanup retries/outbox required; log only safe operation/error identity if logging is added, never content/secrets.

| Trigger | Existing path | Cleanup scope |
|---|---|---|
| Account deletion | `server/src/services/user.ts#deleteAccount` (after removals/deletions, before/after final user delete without failing account deletion) | Delete Activity where `recipient === userId` OR `actor === userId` (recipient-owned and actor-owned). Also cleanup friend_request/friendship-related rows naturally via friendship cleanup. |
| Permanent room deletion | `server/src/services/room.ts`: group branch of `deleteRoomService`; direct last-participant room deletion in `deleteRoomService` | Delete Activity where `room === roomId` for all recipients (room permanently gone). Call best-effort alongside `cleanupPermanentRoomPreferences`. |
| Group member removed | `room.ts#removeMemberFromRoom` / `cleanupParticipantAccess(roomId, removeId, "removed")` | Option A approved (D.9.1): delete Activity where `recipient === removeId` AND `room === roomId` AND `type !== "group_added"`. Preserve the `group_added` dedupe record; read-time authorization hides it immediately. Do not delete other members' still-valid Activity. Preserve WS1 preference/socket-leave behavior. |
| Group member leaves | `room.ts#leaveGroupRoom` / `cleanupParticipantAccess(roomId, myId, "left")` | Option A approved (D.9.1): delete Activity where `recipient === myId` AND `room === roomId` AND `type !== "group_added"`. Preserve the `group_added` dedupe record; read-time authorization hides it immediately. |
| Local DM delete (other participant remains) | `room.ts#deleteRoomService` direct branch when caller leaves but room remains | Delete Activity where `recipient === myId` AND `room === roomId`; other user's copy/Activity remains. If room becomes permanent, permanent room cleanup applies. |
| Friendship removed | Existing `removeFriendshipForBlock`/`deleteFriendshipsForUser`/unfriend paths in `server/src/services/friendship.ts` (where the Friendship doc is actually deleted) | Best-effort delete Activity where `friendship === friendshipId` (or source pair if IDs available) since hydration would omit missing friendship anyway; do not delete on `acceptFriendRequest` (accepted row remains visible targeting `/friends`). |

Read-time auth ensures removed/blocked/deleted references disappear immediately even if cleanup fails or has not run. Cleanup must not remove other users' still-authorized rows.

### D.9.1 Owner-approved Option A: preserve `group_added` dedupe row across leave/removal

**Approved decision:** The owner explicitly approved **Option A** for `group_added`. Do not reopen the decision; implementation follows the lifecycle below. No tombstone collection or additional infrastructure is introduced.

**Conflict resolved:** Canonical §5.3 defines `group_added` with stable key `group_added:<roomId>:<userId>` and expects no duplicate on re-add inside retention. Deleting the row on leave/removal would remove the unique dedupe record and allow a later re-add to create a new row and emit a second `activity:new`. Option A preserves the row as the dedupe record and relies on read-time authorization to hide it while membership is absent.

**Required behavior (Option A):**
- Preserve the original `group_added` Activity record when its recipient leaves or is removed from a group.
- Exclude `type: "group_added"` from leave/removal cleanup while that cleanup still removes other room-scoped Activity types for the departing recipient.
- Read-time authorization hides `group_added` from list, unread count, and `activity:new` whenever the recipient is not a current room participant, immediately and regardless of cleanup/TTL timing.
- Rejoining within the original 90-day retention period does not create another Activity and does not emit another `activity:new`; the existing row becomes visible again after membership is restored, with original `createdAt` and `readAt` preserved (a previously read row stays read).
- The stable dedupe key remains effective for the full row lifetime; duplicate/concurrent add hooks still collapse on the unique `(recipient, dedupeKey)` index. Re-adding after physical TTL deletion may create a new row, consistent with 90-day retention.
- Permanent room deletion, account deletion, and TTL expiration still remove the `group_added` row normally (no rejoin is possible after permanent room/account deletion; TTL is the retention backstop).
- Existing `group_added` cleanup assertions must cover: initial add creates one item; leave hides without deleting; removal hides without deleting; rejoin within retention reuses the original record with no duplicate item and no second `activity:new`; original timestamps and read state remain unchanged; the original item can become visible again; permanent room deletion removes it; account deletion removes it; expiry/inserted-old-row exclusion works.

**Rejected alternative (for record only):** Option B would delete `group_added` on leave/removal and treat re-add as a new event, requiring a canonical revision to the no-duplicate-on-rejoin expectation. It is not approved and must not be implemented.

---

## E. REST API Contracts and Message Context

### E.1 Shared payload types (append-only to `shared/types.ts`)

Add after WS1 contracts without modifying WS1 types:

```ts
type ActivityType =
  | "mention"
  | "reply"
  | "friend_request"
  | "group_added"
  | "missed_call";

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
  room: {
    id: string;
    type: "group" | "direct";
    name: string;
    avatar: string;
    otherUser?: PublicUserPayload | null;
  } | null;
  preview?: string;
  callType?: "audio" | "video";
  target: ActivityTargetPayload;
}

interface ActivityUnreadCountPayload {
  unreadCount: number; // exact when complete; guaranteed lower bound when false
  unreadCountComplete: boolean;
}

interface ActivityPagePayload extends ActivityUnreadCountPayload {
  items: ActivityItemPayload[];
  nextCursor: string | null;
}

interface MessageContextPayload {
  messages: MessagePayload[]; // ascending createdAt/_id, includes target
  hasMoreOlder: boolean;
  hasMoreNewer: boolean;
}
```

Notes:

- Server responses use structured enums/references only; no localized prose.
- `ActivityItemPayload.preview` is current message content truncated server-side to 140 chars only after authorization; it is omitted for non-message Activity types. No Activity content/name snapshots are stored.
- Direct room display uses `otherUser` from current room participants; group uses current `Room.name`/`Room.avatar`; direct `room.name`/`avatar` may mirror current room/other-user data per existing conventions while `otherUser` supplies the direct counterpart.
- `MessageContextPayload.messages` contains up to 25 older + target + up to 25 newer messages in ascending order, using the existing `MessagePayload` shape (populated sender/parent, attachments, reactions, timestamps, etc.). Target ID is known from the request; no separate response envelope is invented.
- Internal service input/result types stay in `server/src/services/activity.ts` and are not added to shared API types.

### E.2 Activity routes and controllers

New router `server/src/routes/activity.ts`; mount in `server/src/index.ts` with `app.use("/api/activity", activityRoutes)` (no new global middleware/dependency; global `generalLimiter`, auth, and existing error handling apply). Controllers in `server/src/controllers/activityController.ts`; all handlers derive user from `req.user!._id`, call service methods, and use `handleError(error, res, "Failed to ...")` so errors keep `{ success:false, error:{ code, message, details? } }` shape. No success wrapper is added to match existing APIs.

Validation in `server/src/validations/index.ts` (append-only; use existing `objectId` and `validate` middleware shape `{ params, query, body }`):

- `activityListQuerySchema`: validate `query` strictly (`limit` coerced integer 1-30 default 20, optional `cursor` string bounded, `filter` enum `all|unread` default `all`); reject unknown query keys/invalid values with `400`.
- `activityReadBodySchema`: strict discriminated union of `{ ids: string[] }` (1-50 unique valid ObjectIds; reject duplicates via refine) and `{ all: true }`; reject any extra keys, empty arrays, >50, non-true `all`, mixed shapes.
- Context `messageContextSchema`: validate `params.roomId` and `query.messageId` as ObjectIds and reject unexpected query keys; route uses `auth` + `validate` before controller.

| Method/path | Auth/validation | Success response | Behavior |
|---|---|---|---|
| `GET /api/activity` | `auth`; `activityListQuerySchema` (`limit`, `filter`, optional `cursor`) | `200 ActivityPagePayload` | Recipient from `req.user._id`; keyset scan with 90-day cutoff; `filter=unread` adds `readAt:null`; hydrates/filters via shared resolver; max 3 page-fill batches; returns `items`, `nextCursor`, and fresh bounded `unreadCount`/`unreadCountComplete`. Malformed cursor/limit/filter -> `400 VALIDATION_ERROR`. No mutation on GET. |
| `GET /api/activity/unread-count` | `auth`; no user-supplied identity | `200 ActivityUnreadCountPayload` | Calls bounded authorization-aware unread count helper; returns exact count/`true` or lower bound/`false`. No request body needed; ignore no inputs (reject/ignore stray query consistently; no identity params). |
| `POST /api/activity/read` | `auth`; strict `activityReadBodySchema` | `200 ActivityUnreadCountPayload & { ids?: string[]; through?: string }` | Recipient-scoped update of unread owned rows. `ids` request returns actually transitioned owned IDs (possibly `[]`); `all:true` returns `through` ISO server timestamp and updates unread rows with `createdAt <= through`. Recompute bounded count after update; return `{ ids? , through?, unreadCount, unreadCountComplete }`; emit `activity:read` to all own sockets with same payload after persistence. Invalid/empty/duplicate/oversized/unknown body -> `400`. |

Status/error conventions:

- `400 VALIDATION_ERROR`: malformed ObjectIds, cursor, limit/filter, strict read body, unknown properties where schemas are strict.
- `401 UNAUTHORIZED`: missing/invalid auth handled by existing middleware (`auth`).
- `404 NOT_FOUND`: context room/target hidden or absent; no per-user deletion/block reason leaked.
- `403 FORBIDDEN`: non-participant on context route consistent with existing message endpoints where applicable; blocked direct room is treated as hidden/not found to avoid leaking membership/visibility.
- `500 INTERNAL_SERVER_ERROR`: generic message via `handleError`; no stack/internal details. Activity write failures do not surface as source operation failures.

Route order and mounting:

- In `server/src/routes/messages.ts`, add `router.get("/:roomId/context", auth, validate(messageContextSchema), getMessageContext)` **before** `router.get("/:roomId", ...)` and alongside existing `/:roomId/...` routes so Express does not swallow `context` as `:roomId` generic match.
- Mount Activity routes in `server/src/index.ts` alongside other `/api/*` routers; no new rate-limiter middleware unless implementation discovers a concrete need (report first; do not silently add dependency/infrastructure).

### E.3 Message-context endpoint (`GET /api/messages/:roomId/context?messageId=<ObjectId>`)

New service function `getMessageContext(roomId, messageId, userId)` appended to `server/src/services/message.ts`; controller appended to `server/src/controllers/messageController.ts`; route declared in `server/src/routes/messages.ts`. Latest/history endpoints and existing `getRoomMessages` behavior remain unchanged.

Authorization and eligibility:

1. Validate `roomId` and `messageId` as ObjectIds (`400 VALIDATION_ERROR` on invalid).
2. Load Room by `roomId` selecting `type`, `participants`, `name`, `avatar`. If missing -> `404 NOT_FOUND`. If caller not in `participants` -> `403 FORBIDDEN` consistent with existing message access. If direct room and participants are blocked (existing block semantics) -> `404 NOT_FOUND` (hidden direct room; do not reveal existence).
3. Load target message with `{ _id: messageId, room: roomId, deleted: { $ne: true }, deletedFor: { $ne: callerId }, type: { $ne: "system" } }`. If absent/foreign room/deleted/deletedFor caller/system -> `404 NOT_FOUND` generic ("Message not found."); never reveal whether it was deleted-for-user vs missing vs system.
4. Fetch up to 25 older and 25 newer visible messages around target:
   - Older: same room, `deletedFor != caller` visibility as existing history, sorted `{ createdAt: -1, _id: -1 }`, keyset before target `(createdAt < target.createdAt) || (createdAt == target.createdAt && _id < target._id)`, limit 26 to determine `hasMoreOlder`; take nearest 25 and reverse to ascending.
   - Newer: same room visibility, sorted `{ createdAt: 1, _id: 1 }`, keyset after target `(createdAt > target.createdAt) || (createdAt == target.createdAt && _id > target._id)`, limit 26 to determine `hasMoreNewer`; take first 25 ascending.
   - Use existing `POPULATE_SENDER` and `POPULATE_PARENT` (and existing serializer/projection conventions used by `getRoomMessages`/`getThreadReplies`) so sender, parent, attachments, reactions, edited/deleted fields match `MessagePayload`. System/deleted surrounding history conventions match existing latest history; target itself is required to be non-deleted/non-system.
5. Return `{ messages: [...olderAscending, target, ...newerAscending], hasMoreOlder, hasMoreNewer }` as `MessageContextPayload` with `200`. `hasMoreOlder = olderFetched.length > 25`; `hasMoreNewer = newerFetched.length > 25`. Max 51 messages. No unbounded history load, no pagination over context beyond this endpoint; client uses existing `before`/`beforeId` for further older history.
6. Context response does not include raw HTML or any user data beyond existing message payload fields; deleted-for-user messages are excluded; target 404 does not leak per-user deletion details.

---

## F. Realtime Contracts

All new Activity realtime events are server-to-client only and user-targeted through existing `server/src/utils/socket.ts#emitToUser`/`onlineUsers` socket IDs. No room broadcasts, no new client-to-server events, no other user receives another user's Activity/read state.

| Event | Payload | When/how | Failure/duplicate behavior |
|---|---|---|---|
| `activity:new` | `ActivityItemPayload` | After Activity row is newly created, and only after hydration through the shared authorized resolver yields an authorized item for its recipient. Emitted to all currently connected sockets of that recipient via `emitToUser`. | Never emitted for deduped duplicate `11000`, failed write, unauthorized/hydrated-out row, or hydration/emit failure. If recipient offline, no event; row remains for list/count. A list refetch recovers missed events only, not failed writes. If hydration/emit fails after successful write, log separately with safe fields; row still exists. |
| `activity:read` | `{ ids?: string[]; through?: string; unreadCount: number; unreadCountComplete: boolean }` | After `POST /api/activity/read` commits read update and bounded unread count recomputation succeeds. Emitted to all and only recipient's sockets via `emitToUser`; payload matches HTTP response (`ids` for IDs request, `through` for all request). | No event for validation/auth errors. Idempotent/no-op read still emits current count/completeness so tabs converge. If count recomputation fails after update, do not emit a fabricated/incomplete contract; persisted read state remains and later refetch/count/retry reconciles. Never emit to another user. |

Source-of-truth and consistency limits:

- Activity rows are authoritative persisted state; `activity:new`/`activity:read` are best-effort current-state hints, not a durable queue. Socket.IO connection-state recovery/refetch handles missed socket events only.
- List counts on `GET /api/activity`, `GET /api/activity/unread-count`, `POST /api/activity/read` response, and `activity:read` all use the same bounded count helper and carry `unreadCountComplete`; clients must treat `false` as a lower bound (`count+`, never exact).
- `activity:new` is emitted per newly created row independently; concurrent hooks for the same recipient/dedupe key are serialized by the unique index so only the creator emits. Different recipients for one message (for example multiple mentions) each get their own row/event.
- Existing WS1 `conversation:*`, `message`, `mention:new`, push, friend, call, and room events are unchanged. WS2 does not move notification mounts or modify client behavior; WS3/WS4 consume WS2 contracts later.
- Ordering: Activity list uses descending `(createdAt,_id)`; live clients may dedupe by `id`; server does not add sequence numbers or ordering tokens beyond row `createdAt/_id` and read mutation completeness. `readAt` updates are idempotent and recipient-scoped; a late `activity:new` after a read event can be reconciled by client list/count refetch/dedupe (documented best-effort, no durable event log).

---

## G. Hydration, Authorization and Security Model

### G.1 Per-type predicate matrix

The shared resolver in `server/src/services/activity.ts` applies these current-state predicates. Any failed required predicate omits the row from list, unread count, and `activity:new` emission (never leaks reason).

| Type | Required current state | Additional rules | Target / display |
|---|---|---|---|
| `mention` | Actor exists; Message exists; Room exists; Room contains recipient; Message room matches Activity room; Message `deleted !== true`; Message `deletedFor` excludes recipient; Message `type !== "system"`; if direct room, not blocked between participants | Source hook already restricts group-only/non-sender/mention block filter; hydration re-checks current access/blocking. | `target: { kind:"message", roomId, messageId }`; preview current `Message.content` truncated to 140 chars; actor/room current data. |
| `reply` | Same message/actor/room/membership/block predicates as mention | Source hook excludes self/blocked/already-mentioned parent author; hydration relies on current state. | `target: { kind:"message", roomId, messageId }`; preview current content truncated 140; actor/room current. |
| `friend_request` | Actor exists; Friendship exists; friendship references match requester/recipient/actor and recipient is current user; not blocked between the two users; friendship not deleted | If `status === "pending"` and `friendship.recipient === recipient` and `friendship.requester === actor`, target incoming tab; if accepted (or no longer pending incoming), target `/friends` tab null. If actor/requester mismatch or friendship gone, omit. | `room: null`; `target: { kind:"friends", tab:"incoming" }` when pending incoming, else `{ kind:"friends", tab:null }`; actor current public user; no preview/callType. |
| `group_added` | Actor exists; Room exists; `Room.type === "group"`; Room participants include recipient | Removed member or deleted room -> omitted immediately even before cleanup/TTL. | `room` current group `{id,type:"group",name,avatar}`; `target: { kind:"room", roomId }`; no preview/callType. |
| `missed_call` | Actor exists; Room exists; `Room.type === "direct"`; Room participants include recipient; not blocked between participants; `callType` is `audio` or `video` | Offline/no-socket events were never recorded; hydration only handles recorded rows. No call history/call UI target. | `room` current direct `{id,type:"direct",name,avatar,otherUser}`; `target: { kind:"room", roomId }`; `callType` preserved; no preview. |

General rules:

- Actor public fields resolve from current `User` documents with the existing safe public/sender projection; never store snapshots. Missing actor => omit row (the frozen type permits `null` for forward compatibility, but current five sources require an existing actor).
- Room name/avatar and direct `otherUser` resolve from current `Room`/`User`; renamed room/updated avatar shows current values. If direct room has no other participant or blocked relation, omit.
- Message preview exists only for `mention`/`reply` after eligibility; truncation is server-side to 140 characters (visible text only; no HTML). Attachment-only messages may yield empty preview; no content snapshot exists in Activity.
- Hydration follows the two-stage algorithm in D.4: Stage A resolves references and verifies all current authorization predicates without selecting `Message.content`; Stage B fetches `content` only for message IDs that passed Stage A (list and `activity:new`; unread count uses Stage A only). Content is never fetched or logged for unauthorized candidates. Use batched `$in` queries, no N+1 per row, no full conversation loads.
- `readAt` does not affect list visibility; it affects `filter=unread`, unread count eligibility, and payload read state. Read state updates only via `POST /api/activity/read`.
- Source collections remain authoritative; if a message is deleted, `deletedFor` recipient added, membership removed, direct block applied, friendship removed/resolved, or room deleted, list/count/new authorization reflects it immediately on next read (and cleanup reduces residue).

### G.2 Security, privacy and abuse controls

- **Identity:** all Activity endpoints derive recipient from authenticated `req.user._id`; no recipient/user ID accepted in query/body. Context uses `req.user._id` for visibility/deletedFor/block checks.
- **Isolation:** list/count/read tests must prove User A cannot see, count, mark-read, or receive events for User B's items; `ids` updates always include recipient filter; cursor can never redirect scope; unread count never counts another recipient's rows.
- **Authorization truth:** never use raw Activity counts or unfiltered rows; never expose deleted-for-user/system/foreign/removed/blocked content, actor names from stale snapshots, or deletion reasons. 404 for hidden context targets avoids enumeration.
- **Input validation:** strict Zod schemas for list query, read body, context params/query; validate cursor syntax/structure and bound length; ObjectId validation; no raw Mongo query construction from unvalidated input; cap limit 1-30 and IDs 1-50; context fixed 25/25 bounds.
- **Rate limiting:** existing global `generalLimiter` and auth apply; no new limiter dependency. If load requires a dedicated Activity limiter, treat as a scope/decision report rather than silently adding.
- **Error handling:** existing `handleError`; no internal details/stacks; Activity read/context errors follow existing envelope. Write failures never leak into source error responses.
- **Logging:** D.3 allowlist; no content/preview/names/emails/tokens/cookies/auth headers/request or socket payloads/raw docs/stacks. Context and Activity queries never log message content.
- **Realtime:** `emitToUser` only recipient sockets; no room broadcast; socket auth remains existing; Activity events carry only authorized item/count payloads, never raw references to inaccessible sources.
- **Data minimization:** reference-only Activity schema; no snapshots; cleanup best-effort plus TTL backstop; no export/archive; no persistent call state.
- **Standalone Mongo limitation:** no transactions/outbox; correctness relies on source-first persistence, unique dedupe index, bounded retry/logging, and read-time auth; documented best-effort/reappearance behavior accepted under D9.

---

## H. Test and Verification Plan

Planning only: no tests are executed or changed by this document. Implementation must add focused server tests using existing Vitest/Supertest/Socket.IO/MongoMemoryServer infrastructure and existing test DB helpers (`server/src/__tests__/db.ts` calls `model.init()`). Prefer new dedicated WS2 suites (`activityModel`, `activityService`, `activityApi`, `activityHooks`, `activityLogging`, `activityCleanup`, `messageContext`) plus additive lifecycle cases in existing `webrtc.test.ts` or a dedicated `activityMissedCall.test.ts`. Do not introduce new test dependencies or scripts unless separately approved.

### H.1 Automated matrix

| Area | Required tests | Key assertions |
|---|---|---|
| Schema/indexes/TTL | Model validation and actual collection index metadata; `explain()` checks for unread queries | Required fields/enums; invalid type/enum rejected; `dedupeKey` >160 rejected; unique `(recipient,dedupeKey)` rejects duplicate; list index `(recipient,createdAt:-1,_id:-1)` and proposed unread index `(recipient,readAt:1,createdAt:-1,_id:-1)` exist; TTL index key `{createdAt:1}` with `expireAfterSeconds === 7776000`; no content/preview/snapshot fields stored. `explain()` on unread candidate count/batch queries verifies index use and no unexpected blocking sort (required implementation evidence; if infeasible, report rather than silently reverting). |
| Logical retention/cutoff | Insert expired rows (older than 90 days) without waiting for TTL; list/count/filter tests | Expired rows excluded from list/all/unread/count/activity:new/write? New writes have current timestamps; old rows excluded even when TTL monitor has not physically deleted them. TTL physical deletion behavior is backstop only. Keyset cursor referencing expired/deleted row still works via value predicate. |
| Write dedupe/concurrency | Duplicate hook calls, `Promise.all` concurrent same-key writes, retries after 11000 | Exactly one document per `(recipient,dedupeKey)`; duplicate `11000` treated as deduped success; no error log for duplicate; no retry after duplicate; only newly created row emits `activity:new`; stable group key and call/message/friendship keys tested; at most 2 attempts for retryable failure. |
| Write reliability/logging | Mock/spy Mongo write path and Pino logger; simulate transient first failure, retry success, retry exhaustion, non-retryable failure, duplicate at initial and retry attempts, hydration/emit failure after write | Fixed events and levels: `activity_write_retry` warn attempt 1/maxAttempts 2; `activity_write_recovered` info attempts 2/retryOutcome succeeded; `activity_write_failed` error with attempts 2/`failed` or attempts 1/`non_retryable`; `activity_write_duplicate` info/debug outcome deduped; allowlisted fields only (`activityType`, `source`, `sourceId`, attempt(s), maxAttempts, retryOutcome, outcome, safe `errorName`/`errorCode`). Assert no content/preview, mentions, names/emails, tokens/cookies/auth headers, request/body/socket payloads, raw Mongo docs/error objects/stacks, or connection strings. Hydration/emit failure after successful write is logged separately and not misreported as persistence failure. |
| Source failure isolation | For each of the five source hooks, make Activity write fail/reject unexpectedly (and test persistence failure once) | Source operation still succeeds: message persisted and ack success/existing events emitted; friend request created and existing friend event/push path intact; room member added and update broadcast/system message intact; call ended/removed and ack/call:ended intact. No `activity:new`. Explicit test/documentation that list refetch does not recreate the failed Activity write (source remains authoritative; refetch recovers missed socket events only). |
| Mention hook | Real/simulated `message` and `reply` persistence paths with group, direct, self, mentions, blocked sender filter, multiple mentions, duplicate hook | Group message creates one `mention` per eligible mentioned member with dedupe `mention:<messageId>`; direct room none; sender excluded; mentioned user who blocked sender excluded matching `triggerMentionNotifications`; no content snapshot; `activity:new` only to each eligible recipient with authorized item; existing `mention:new`/conversation hints/push unaffected. |
| Reply hook | Reply to parent with/without mention, self-reply, blocked relationship, parent author mentioned, other mentions, duplicate hook | Reply creates `reply` for parent author unless parent author is sender, already an eligible mention recipient, or blocked; mention wins for mentioned parent; other mentions still get mention rows; dedupe `reply:<messageId>`; no row on source failure; no row for self reply. `activity:new` only parent recipient when created. |
| Friend-request hook | New request; existing pending request conflict; already accepted; reciprocal/duplicate race; acceptance | Only `created === true` path creates one `friend_request:<friendshipId>` for recipient; existing/conflict/accept create none; `acceptFriendRequest` creates no Activity; existing `friend:request` event/push unaffected; duplicate/concurrent request cannot create duplicate Activity; Activity failure does not block friendship/request success. |
| Group-added hook | `addMemberToRoom` success; public self-join `joinPublicRoom`; already member; non-admin/error; group creation; concurrent duplicate add; removal/re-add | Direct add creates one `group_added:<roomId>:<userId>` for added member after roster update; public self-join/already-member/group creation/failed admin checks create none; concurrent/duplicate hook dedupes. **Owner-approved Option A (D.9.1):** leave/removal hides the retained row immediately via auth and cleanup excludes `group_added`; re-add before TTL reuses the same row with original `createdAt`/`readAt`, no second visible item and no second `activity:new`. Activity failure leaves room add success/broadcast intact. |
| Missed-call hook/lifecycle | Extend `webrtcHandler` integration tests with real socket clients: callee connected vs offline/no socket; caller end before accept; repeated end; callee reject; callee accept then caller end; callee end before accept; caller/callee disconnect grace; acceptedAt state; Activity write failure | Connected callee receiving `call:incoming` sets offered and caller end creates one `missed_call:<callId>` with actor/caller, callee recipient, room, callType and `activity:new` to callee only. Offline/no-socket caller end creates none. Reject creates none. Accept sets `acceptedAt`; accepted-then-ended creates none. Callee end before accept creates none. Disconnect grace/removal creates none. Restart/unknown call creates none. Repeated end is no-op. Activity failure does not break `call:ended`/end ack. Existing webrtc tests still pass. |
| Hydration/authorization | Unit/service tests plus API/socket assertions for every type and invalidation condition | Missing/deleted message, system message, `deletedFor` recipient, missing/foreign room, removed membership, deleted/missing room, blocked direct room, deleted/missing actor omit rows from list/count/new. Friend pending incoming target vs accepted target; friendship removed omits; block hides; unblock before expiry can legitimately reappear. Group-added requires group membership; missed-call requires direct membership/unblocked. Renamed actor/room/avatar resolves current data; preview only after auth, max 140 chars, no snapshot/lost details. **Two-stage assertion:** spy/instrument Message queries and projections to prove Stage A never selects `content` and Stage B fetches `content` only for message IDs that passed all authorization checks (for list, `activity:new`, and no content query for unread count); unauthorized/deleted/deletedFor/foreign IDs never appear in any content query. |
| Hydration performance/bounds | Instrument query counts/batches or assert resolver behavior with many rows | No per-row N+1 lookups; Stage A candidate projection avoids `Message.content` until authorized Stage B; list/count use batched `$in`; unauthorized rows skipped without leaking count; unread count makes no content query. |
| Unread count cap/completeness | Exact exhaustion (<500), exactly 500, 501+, mixed authorized/unauthorized within cap, expired/old rows, incomplete zero, block/unblock recurrence, after read mutations | Exhausted scan returns exact authorized count + `true`; 500 candidate limit + one key-only lookahead; 501st presence returns lower-bound count + `false` (not clamped as exact); unauthorized within cap skipped; unauthorized/expired not counted; zero with truncated scan remains `unreadCountComplete:false`; expired rows excluded before TTL; count same helper across list/count/read; no counters/cache. Verify scan cap at most 500 hydrated/authorized candidates + lookahead. |
| Pagination | Descending order, tied timestamps, limit 1/30/default, all/unread filters, cursor roundtrip, malformed cursor, cursor of expired/deleted row, unauthorized skip, three-batch cap, end page, cross-user attempt | Stable `(createdAt,_id)` keyset ordering; no gaps/duplicates; `nextCursor` opaque base64url decodes correctly and is malformed-resistant; `limit` invalid/filter invalid/cursor malformed -> 400; `filter=unread` only unread; authorization skips but cursor is after last scanned raw row; at most three page-fill batches; expired cursor row still works; end yields `nextCursor:null`; cursor cannot cross recipient scope; page includes fresh count/completeness. Empty/expired page allowed with cursor semantics. |
| Read mutations/realtime | IDs mixed owned/unowned/already-read/unknown; duplicate IDs; 0/>50; all with new events before/after `through`; repeated all/ids; multi-socket recipient; auth failures | IDs-only updates own unread rows and returns actually updated IDs; ignores other users/already read/unknown; `through` timestamp updates owned unread `createdAt <= through`; new post-`through` rows remain unread; idempotent repeated calls recompute count; strict body validation (extra keys/empty/duplicate/oversized 400); count recomputed with completeness; `activity:read` payload matches response and reaches all/only recipient sockets; no event on validation failure; response/event never fabricates count on count failure. |
| API/routes/security | Route auth tests (401), strict Zod validation, error envelope, recipient identity, response shapes, socket targeting | All Activity routes require auth; no user/recipient parameter accepted; unknown/invalid inputs return existing `{success:false,error:{code,message,details?}}`; list/count/read success shapes exactly match shared contracts; `activity:new`/`activity:read` never leak to other users; general/auth middleware still applies; no internal details in errors. |
| Context endpoint | Context 25 older + target + 25 newer ascending; target at start/end; hasMore flags; auth/participant/blocked; deleted/deletedFor/system/foreign target; invalid IDs; serialization; existing endpoints regression | Participant gets bounded ascending `MessageContextPayload`, populated sender/parent/attachments/reactions matching `MessagePayload`; older/newer bounds and `hasMoreOlder`/`hasMoreNewer` correct; nonparticipant 403; missing/blocked direct room 404; foreign/deleted/deletedFor/system target 404 without reason leakage; invalid ObjectIds 400; deletedFor surrounding messages excluded consistent with history; latest `GET /api/messages/:roomId` and thread/read-details behavior unchanged; route declared before `/:roomId` and not swallowed; no call UI/call history behavior. |
| Cleanup | Account delete, permanent group/DM delete, group remove/leave, local DM delete, friendship deletion, cleanup failure injection | Recipient+actor Activity removed on account deletion; permanent room deletes all room Activity; remove/leave under approved D.9.1 Option A deletes removed user's non-`group_added` room Activity and preserves the `group_added` dedupe row; local DM delete removes caller's copy/Activity while keeping other user's copy/Activity; final DM/permanent delete removes room Activity; friendship deletion cleans friend_request rows; cleanup failure never fails source operation; read-time auth still hides immediately even if cleanup skipped/fails. |
| Regression/contract | Existing WS1/server suites and targeted existing tests | `conversationPreferences`, `conversationRealtime`, `conversationMembership`, `webrtc`, message/read/socket/auth tests remain green; WS1 exported contracts unchanged; new WS2 types compile in strict TypeScript. |

### H.2 Planned test execution (implementation phase, not now)

Per parent plan §12.5 and repository scripts, implementation should run at minimum:

- `npm --prefix server run build`
- `npm --prefix server test` (or targeted Vitest suites first, then full server suite)
- relevant existing regression suites for message/room/friendship/webrtc/socket/preferences

No test, build, lint, or runtime command is claimed as executed during this planning task. Planning verification is limited to file/reference inspection, `git diff --check`, and `git status --short`.

---

## I. Staged Implementation Sequence, Files and Dependencies

Baseline requirement for every stage: WS1 committed at `09b6657` (or descendant with WS1 frozen), working tree understood, no unrelated refactors, no new dependency. Stage tests accompany the stage; later stages do not start on a broken earlier contract.

| Stage | Scope / files | Dependencies | Exit criteria |
|---|---|---|---|
| **0. Baseline and shared contracts** | Verify baseline `09b6657`, WS1 shared contracts, existing symbols. Append `ActivityType`, `ActivityTargetPayload`, `ActivityItemPayload`, `ActivityUnreadCountPayload`, `ActivityPagePayload`, `MessageContextPayload` to `shared/types.ts`; add `IActivity` to `server/src/types/index.ts`. Do not edit WS1 types. | None; WS1 merged/frozen | Types compile conceptually against existing `PublicUserPayload`/`MessagePayload`; WS1 payloads byte-compatible/unchanged; no Activity implementation yet beyond types. |
| **1. Activity model/indexes/TTL** | Add `server/src/models/Activity.ts` with schema fields, enum/maxlength/nullable references, unique/list/proposed unread/TTL indexes; add index/schema tests. | Stage 0 | Model tests prove fields/enums, unique `(recipient,dedupeKey)`, list index, proposed unread index `{ recipient: 1, readAt: 1, createdAt: -1, _id: -1 }`, TTL `expireAfterSeconds=7776000`; standalone Mongo index setup works via `model.init()`; `explain()` evidence recorded for unread queries confirming index-supported `(createdAt, _id)` ordering. |
| **2. Core read/authorization/count/pagination service** | Add `server/src/services/activity.ts` core: constants/legacy TTL, batched reference resolution, two-stage authorization (Stage A metadata only) then content hydration (Stage B authorized-only), bounded unread count + lookahead/completeness (Stage A only), keyset cursor encode/decode, list scan max 3 batches, read-mutation core (`ids`/`all`), cleanup helper stubs/functions. Add service-level tests for hydration/auth/count/pagination/read. | Stage 1 | Shared resolver tests for all five types; two-stage tests prove content is fetched only for authorized IDs and never during count; count cap/lookahead/logical cutoff truthfulness pass; pagination bounds/cursor/TTL-cursor/3-batch tests pass; read update semantics (recipient scope, actually updated IDs, all-through, count recompute) pass without routes/hooks. |
| **3. Write pipeline, observability, emit helpers, cleanup helpers** | Add to `server/src/services/activity.ts`: validated `recordActivity` unique-insert flow, duplicate 11000 dedupe, retryable classification/max one retry, fixed Pino events/allowlist sanitizer, failure-isolated result, hydration/emit helper for `activity:new`/`activity:read`, cleanup helpers. Tests for dedupe/concurrency/retry/log privacy/failure isolation. | Stage 2 (for write row shape/hydration helper) | Duplicate/retry/recovered/failed event tests pass with allowlisted fields/no sensitive data; source-write result semantics (`created`/`deduped`/`failed`) deterministic; max 2 attempts; no throw to callers; emit only on created authorized row; cleanup helpers tested directly. |
| **4. Activity HTTP API, validation, route mount, realtime endpoints** | Append validation schemas in `server/src/validations/index.ts`; add `server/src/controllers/activityController.ts`, `server/src/routes/activity.ts`; mount `/api/activity` in `server/src/index.ts`. Wire list/unread-count/read to service and `activity:read` via `emitToUser`; `activity:new` helper used by hooks later. Tests for route auth/validation/recipient isolation/response shapes/`activity:read` multi-socket. | Stage 3; WS1 `emitToUser` | Activity routes mounted and authenticated; strict validation/error envelope; recipient never accepted from input; list/count/read contracts exact; `activity:read` reaches only own sockets with matching count/completeness; malformed cursor/body rejected 400. |
| **5. Message/reply source hooks** | Add hooks in `server/src/socket/messageHandler.ts` for `message` and `reply` after persisted `Message.create`: mention recipients via persisted `message.mentions` with group/non-sender/mention-block rules; reply parent author via persisted parent sender unless self/blocked/already mentioned; dedupe keys; await failure-isolated write/emit preserving WS1 hints/push/mention notifications/ack. Tests for hooks/failure isolation/duplicate/multi-recipient. | Stage 3 + 4 (emit helper/route not strictly required for hook tests but stage order keeps API available); WS1 baseline | Real persistence paths create exactly one correct Activity per recipient; direct/self/blocked/already-mentioned cases correct; Activity failure leaves message/reply success and existing events/ack intact; no duplicate `activity:new`; source message snapshots absent. |
| **6. Friend/group hooks and cleanup integration** | In `server/src/services/friendship.ts#sendFriendRequest` add `friend_request` write only `created` branch; add friendship cleanup calls where friendship deleted (not on accept). In `server/src/services/room.ts#addMemberToRoom` add `group_added` after success; add cleanup calls in `removeMemberFromRoom`, `leaveGroupRoom`, `deleteRoomService` (permanent/local DM), `cleanupParticipantAccess`/helper without disturbing WS1 preference/socket-leave; leave/removal cleanup excludes `group_added` per approved Option A. In `server/src/services/user.ts#deleteAccount` add recipient+actor Activity cleanup. Tests for friend/group hooks, cleanup paths/failure isolation, no public join/accept Activity. | Stage 3 + 4; existing WS1 room/friendship/user cleanup baseline; **owner approved D.9.1 Option A** | Friend request created exactly once; existing friend/room events/push unaffected; direct group add once; public self-join/already member/group creation/accept create none; cleanup removes scoped rows best-effort and never blocks source; hydration hides removed rows immediately; `group_added` leave/removal preservation/re-add assertions follow approved Option A (D.9.1). |
| **7. Narrow missed-call integration** | Extend `ActiveCall` in `server/src/socket/webrtcHandler.ts` with `acceptedAt`/`incomingOffered`; set flags in initiate/accept; `incomingOffered` only when `call:incoming` emitted to >=1 connected callee socket; caller `call:end` before accept + offered -> failure-isolated `missed_call:<callId>` via `recordActivity`/emit; preserve reject/accept/disconnect/repeated-end behavior. Add lifecycle tests (connected/offline/no-socket/reject/accept/disconnect/restart/callee-end/failure). | Stage 3 + 4; existing webrtc tests; WS1 baseline | Narrow classification matches D4/R13; online-offered caller cancel creates one correct row/event; offline/no-socket cancel and all excluded transitions create none; existing webrtc behavior/tests preserved; Activity failure doesn't break call end/ack. |
| **8. Message-context endpoint** | Append `getMessageContext` to `server/src/services/message.ts`; append controller in `server/src/controllers/messageController.ts`; add strict `messageContextSchema`; declare `GET /:roomId/context` before `/:roomId` in `server/src/routes/messages.ts`; mount via existing `/api/messages` router. Add context authorization/bounds/serialization/regression tests. | Stage 0 (types) and existing message baseline; can run in parallel with Stages 1-7 after Stage 0, but must land before Stage 9 verification | Participant context returns ascending max 25+target+25 with flags; hidden/foreign/blocked/deleted/deletedFor/system target 404; nonparticipant 403; invalid 400; existing latest/thread/read-details endpoints unchanged; route order verified. |
| **9. Hardening and final verification** | Run full server build/tests and targeted regressions; review all five hooks/log outputs/authorization/count/cursor/cleanup/context; run `git diff --check`; confirm only intended WS2 source/tests/docs changed; no WS3/WS4/WS5 files touched. | Stages 1-8 complete, all tests green | All Section H assertions pass; no sensitive log output; no dependency/config/transaction/outbox changes; source contracts/WS1 tests green; remaining risks documented; ready for parent G2 review. |

### I.1 Dependency notes and merge discipline

- WS2 owns `server/src/socket/webrtcHandler.ts`, `server/src/services/friendship.ts`, Activity new files, context additions, and its hook additions to `messageHandler.ts`/`room.ts` per parent matrix. WS1-owned `routes/rooms.ts`, `roomController.ts`, `socket/shared.ts`, `utils/socket.ts`, `readHandler.ts` are not rewritten; only existing exports are consumed.
- `shared/types.ts` and `server/src/validations/index.ts` are append-only after WS1; WS1 payloads and room schemas must remain unchanged.
- `server/src/services/message.ts` WS2 work is append-only (`getMessageContext`); WS5 later modifies `searchMessagesGlobally` separately, so do not touch search in WS2.
- `server/src/index.ts` only adds the Activity router import/mount; do not reorganize other routes.
- If implementation discovers a missing WS1 contract or direct conflict (for example a required API/event shape absent from frozen contracts), stop/report and amend WS1 in a focused follow-up rather than forking/duplicating contracts or expanding WS2 scope.
- No new runtime dependency is planned. Existing Express, Mongoose, Zod, Socket.IO, Pino, Vitest/Supertest/MongoMemoryServer cover WS2.

---

## J. Risks, Decisions and Final Verification

### J.1 Risks and mitigations

| Risk | Impact | Mitigation / verification |
|---|---|---|
| Activity write loss on standalone Mongo/no transactions/outbox | Some directed Activity items may never be recorded if write fails after source success; refetch cannot repair. | Accepted D9/R3/R6: source-first persistence, awaited failure-isolated idempotent write, one bounded retry, fixed safe logs, no false recovery claim. Tests simulate failures per hook and assert source success/no event/no refetch repair. |
| Duplicate Activity from retries/concurrent hooks | Duplicate inbox items/events. | Unique `(recipient,dedupeKey)`; stable keys (`group_added` room/member, callId, message/friendship IDs); `11000` deduped success/no emit; concurrency tests. |
| Unbounded/slow unread count or inaccurate truncation | Performance/memory or misleading badge/count; incomplete zero treated as exact. | 90-day cutoff; proposed unread index `{ recipient:1, readAt:1, createdAt:-1, _id:-1 }` with `explain()` verification for deterministic `(createdAt,_id)` ordering; batches of 100; 500 candidate cap + one key-only lookahead; share auth predicate; explicit `unreadCountComplete`; tests at boundaries, mixed auth, incomplete zero, expired rows; WS4 must render lower bound. |
| N+1 hydration/leaks of inaccessible or deleted content | Performance and privacy/authorization bugs. | Batched reference resolution by `$in`; shared two-stage resolver (Stage A auth metadata with no `Message.content`; Stage B content only for authorized message IDs) for list/count/new; current-state checks for all types; audit/projection-spy tests for every omission predicate, content isolation, and actor/room rename. |
| Mention filter mismatch with existing mention notifications | Activity differs from existing mention behavior or creates unwanted items. | Match `triggerMentionNotifications` semantics exactly for group-only, sender exclusion, and mention block direction; Activity-side helper avoids modifying WS1 `shared.ts`; tests align both paths. Reply uses existing block helper semantics. |
| Reply/mention overlap | Double Activity for mentioned parent author. | Compute eligible mention recipient set and create `mention` first/alongside; create `reply` only if parent author not self/blocked/already mentioned; one row per recipient per message; tests. |
| Missed-call false positives/negatives | Offline cancels create noise or actual offered calls are missed; in-memory limitation. | Strict D4/R13 predicate with `acceptedAt`/`incomingOffered` in memory; `incomingOffered` only when emitted to connected callee socket; no ack/call history; lifecycle tests including offline/no socket, accept/reject/disconnect/restart/callee-end; document offered != receipt. |
| TTL timing confusion | Expired rows appear in list/count before monitor deletion or cursor lookup fails. | Apply logical cutoff in every read/count query; TTL is backstop only; cursor value predicate independent of row existence; tests insert old rows without waiting for TTL. |
| Cleanup over-deletes/under-deletes or fails source | Other users' valid Activity lost or source operation fails. | Scope cleanup by recipient/actor/room per paths; best-effort catch; read-time auth hides access loss immediately; tests account/room/leave/remove/local DM/failure; never delete other users' still-authorized rows. |
| Group re-add/dedupe vs cleanup conflict | Canonical no-duplicate-on-rejoin expectation conflicts with deleting `group_added` on leave/removal; silent choice can either break dedupe or diverge from cleanup/canonical. | **Resolved: owner approved Option A (D.9.1).** Preserve `group_added` row as dedupe record, rely on read-time auth to hide while absent, carve out `group_added` from leave/removal cleanup, and re-add before TTL reuses row without new event while keeping original timestamps/read state. Permanent room/account deletion and TTL still remove the row. No tombstone/additional infrastructure; tests assert the approved lifecycle. |
| Context route shadowed by `/:roomId` or leaks hidden targets | Deep links fail or reveal deleted/blocked/foreign messages. | Explicit route declaration before `/:roomId`; strict params/query validation; participant/blocked/visibility checks; target query excludes deleted/deletedFor/system/foreign; not-found generic; regression tests latest/thread/read-details. |
| Logging leaks sensitive content or raw errors | Privacy/security exposure in production logs. | Fixed event names + allowlisted primitives only; central extraction helper never logs raw error/content/payloads; tests capture log output with sentinels; separate safe hydration/emit diagnostic. |
| Shared-file conflict with WS1/WS5 or scope creep | Merge conflicts/regressions or unintended WS3+ work. | Additive edits only in shared files; owner merge order; no WS3/4/5 client/hosting/search work; stop/report if contract conflict or new dependency needed. |
| Query cost of Activity list/count at scale | Heavy usage could load DB; accepted bounded design. | Indexed filtered scans, batched lookups, max 3 list batches, 500 count candidates; no unbounded conversation/message loads; document expected O(C) with C <= 500; optimize only with evidence and separate approval. |

### J.2 Decisions and unresolved questions

- **Approved working defaults:** D2 taxonomy, D4 narrow observable-offer missed-call, D5 90-day retention/cleanup, and D9 best-effort/Pino observability are accepted for WS2.
- **Owner decision approved — `group_added` dedupe vs leave/removal cleanup (D.9.1):** the owner explicitly approved **Option A** — preserve the `group_added` row as the dedupe record, rely on read-time authorization to hide it while membership is absent, and exclude `group_added` from leave/removal cleanup while still removing other room-scoped Activity types for the departing recipient. Re-add inside TTL reuses the row without duplicate item/`activity:new` and preserves prior `createdAt`/`readAt`; original visibility returns after rejoin; permanent room deletion, account deletion, and TTL expiration still remove the row. Option B is rejected and must not be implemented. No tombstone collection or additional infrastructure is introduced. This decision is final and is not a blocker.
- **Non-blocking implementation confirmations:** D5 is listed in the parent plan for owner/privacy confirmation before production deploy; this does not block WS2 implementation or tests. Exact transient Mongo error codes for retry classification should be implemented conservatively from known Mongo/network error classes and pinned by tests; no new retry scope. The proposed unread index `{ recipient: 1, readAt: 1, createdAt: -1, _id: -1 }` is a WS2 index refinement pending implementation `explain()` verification; canonical plan remains unchanged.
- **No other unresolved architectural blockers found.** If implementation discovers a missing WS1 contract, a need for transactions/outbox/durable queue, a new dependency, or an unlisted Activity type/flow, stop and report rather than widening scope.

### J.3 Planning final verification checklist

- [x] Only `docs/design/PHASE-4-WS2-PLAN.md` is created by this planning task; no application source, tests, dependencies, config, commits, or pushes.
- [x] All referenced repository paths/symbols were inspected and exist at baseline `09b6657`; planned new files/symbols are clearly identified as planned.
- [x] Parent contracts align with WS1: no edits/redesign of `ConversationPreferencesPayload`, `ConversationStatePayload`, `ConversationMessageEvent`, WS1 preference/read behavior, or `emitToUser`.
- [x] No WS3/WS4/WS5 implementation scope (row menus/UI, Activity UI/navigation/deep-link client/hosting, Quick Switcher/search fix) is included.
- [x] Best-effort model preserved: no transactions/outbox, source first, awaited failure-isolated bounded retry, no exactly-once claims, explicit refetch recovers missed socket events only and never failed writes.
- [x] Unread-count truthfulness preserved: 90-day logical cutoff, 500-candidate cap + one key-only lookahead, shared authorization predicates, `unreadCountComplete`, lower-bound semantics, incomplete zero not exact, mark-all remains available.
- [x] Missed-call narrowness preserved: only caller `call:end`, `acceptedAt == null`, `incomingOffered === true` after `call:incoming` emitted to at least one connected callee socket; all excluded transitions documented and tested.
- [x] Hydration/read-time authorization covers deleted/deletedFor/system, membership, blocks, friendship state, current actor/room resolution, no snapshots; two-stage authorization/content hydration (D.4) prevents `Message.content` selection until Stage B for authorized message IDs only; Activity API recipient identity derived from auth, read IDs scoped.
- [x] Logging uses existing Pino only with fixed allowlisted write events/fields and explicit forbidden data; no new provider/dependency.
- [x] Context endpoint contract, route placement, 25/25 bounds, visibility/blocked checks, and existing pagination regression scope are defined.
- [x] Owner approved `group_added` Option A (D.9.1): preserve the record across leave/removal, exclude `group_added` from leave/removal cleanup, hide via read-time auth while absent, reuse row without new event/duplicate on rejoin within retention, and remove on permanent room/account deletion or TTL; tests reflect the approved lifecycle.
- [x] Unread index refinement `{ recipient: 1, readAt: 1, createdAt: -1, _id: -1 }` recorded in C.3 with `(createdAt, _id)` ordering rationale and implementation `explain()` verification; canonical plan unchanged.
- [x] `git diff --check` and `git status --short` were run after writing; only `docs/design/PHASE-4-WS2-PLAN.md` is changed/staged (the path is force-added because `docs/design/*` is ignored by the existing `.gitignore`).

---

**Readiness verdict:** `WS2 PLAN COMPLETE — OPTION A APPROVED; READY FOR IMPLEMENTATION`

---

## K. Implementation Reconciliation (2027-01-01)

This section records what is actually integrated in the repository after WS1/WS2/WS3 commits. Sections A-J remain the authoritative design/contract record; the status line above and the evidence below supersede the planning-only "ready for implementation" state. No application source was changed by this reconciliation.

### K.1 Committed state and integration evidence

- **WS2 implementation commits:** `a357c69570a606acfba3191ae07437672893211` (Activity system + message context API) and `0cea5aa2f5e6a9e69364139545961ae990b6a412` (hidden-message filter fix in context queries). Later commits are WS3 client work and documentation; they do not alter WS2 contracts.
- **Verified repository state:** branch `master`; baseline HEAD `2907bce34733ed754a6e7c1395f2cfa5fb06f8ca`; working tree clean before documentation reconciliation.
- **Shared contracts present:** `shared/types.ts` contains `ActivityType`, `ActivityTargetPayload`, `ActivityItemPayload`, `ActivityUnreadCountPayload`, `ActivityPagePayload`, `ActivityReadPayload`, `MessageContextPayload`; WS1 payloads remain unchanged.
- **Activity backend present:** `server/src/models/Activity.ts`, `server/src/services/activity.ts`, `server/src/controllers/activityController.ts`, `server/src/routes/activity.ts` mounted at `/api/activity` in `server/src/index.ts`; routes `GET /unread-count`, `GET /`, `POST /read` all use `auth` + strict validation; read endpoint calls the service and emits `activity:read` to the recipient's sockets only.
- **Source hooks and cleanup present:** mention/reply hooks in `server/src/socket/messageHandler.ts`; friend request hook and cleanup in `server/src/services/friendship.ts`; `group_added` hook and cleanup in `server/src/services/room.ts`; account cleanup in `server/src/services/user.ts`; narrow missed-call classification (`acceptedAt`/`incomingOffered`) in `server/src/socket/webrtcHandler.ts`.
- **Message context present:** `GET /:roomId/context` declared before `/:roomId` in `server/src/routes/messages.ts`; `messageContextSchema` in `server/src/validations/index.ts`; `getMessageContext` in `server/src/services/message.ts` and controller in `server/src/controllers/messageController.ts`; hidden-message visibility correction landed in `0cea5aa`.
- **WS2 test suites present:** `activityApi`, `activityHooksCleanup`, `activityLogging`, `activityMessageHooks`, `activityMissedCall`, `activityModel`, `activityService`, `messageContext` under `server/src/__tests__/`.

### K.2 Executed verification evidence

| Check | Executed result | Notes |
|---|---|---|
| WS2 server suites (`npm test -- src/__tests__/activityModel.test.ts src/__tests__/activityService.test.ts src/__tests__/activityApi.test.ts src/__tests__/activityHooksCleanup.test.ts src/__tests__/activityLogging.test.ts src/__tests__/activityMessageHooks.test.ts src/__tests__/activityMissedCall.test.ts src/__tests__/messageContext.test.ts`, run from `server/`) | **8 test files passed, 55 tests passed** (2027-01-01) | Earlier invocation from repo root using `npm --prefix server exec -- vitest` did not load `server/vitest.config.mts`/setup and is not valid evidence; the isolated rerun of `activityMessageHooks` (6/6) and the full eight-suite run above both passed from `server/`. |
| Server build/typecheck (`npm run build` from `server/`) | **Passed (exit 0)** (2027-01-01) | Build is a regression check only; WS2 introduced no new dependency. |
| Client/WS3 validation | Recorded in `PHASE-4-WS3-PLAN.md` and `PHASE-4-PLAN.md` | WS2's `messageContext`/Activity contracts are consumed by WS3 and WS4 without edits. |

No production deploy, hosted MongoDB index verification, or real push/OS notification test is claimed here. Index/TTL assertions are covered by the server test suites against the test MongoDB setup.

### K.3 WS2 checklist reconciliation

- [x] **A. Scope/contracts:** Activity persistence, service, HTTP API, realtime events, cleanup, observability, narrow missed call and context endpoint implemented within WS2 exclusions; no WS3/WS4/WS5 UI scope added to WS2 commits.
- [x] **C. Model/indexes/retention:** `Activity` model, unique dedupe boundary, list/unread indexes, 90-day logical cutoff and TTL physical backstop covered by `activityModel`/`activityService` suites.
- [x] **D. Write pipeline/reliability:** awaited best-effort idempotent writes, duplicate-key dedupe, bounded retry, allowlisted Pino logging, failure isolation, shared authorization/hydration and bounded unread count with `unreadCountComplete` covered by `activityService`/`activityLogging`/`activityApi` suites.
- [x] **D.8/D.9 hooks and cleanup:** mention, reply, friend request (`created` only), direct group add, and narrow observable-offer missed call implemented; Option A `group_added` preservation/reuse lifecycle and cleanup covered by `activityHooksCleanup`/`activityMissedCall`/`activityMessageHooks` suites.
- [x] **E/F. REST + realtime:** `/api/activity` list/unread-count/read routes and recipient-only listener/payload tests covered by `activityApi`; shared response contracts match `shared/types.ts`.
- [x] **E.3/G. Context endpoint:** participant/blocked/deleted/deletedFor/system/foreign target behavior, bounds/order/flags, route ordering and hidden-message correction covered by `messageContext`.
- [x] **H. Automated verification:** all eight WS2 suites pass; server build executed as regression check.
- [x] **Limitations preserved:** Activity is best-effort derived data with no transactions/outbox/workers; reconnect/refetch recovers missed socket events only, never failed writes; `missed_call` requires an observable server-side offer to at least one connected callee socket (not proof of browser receipt); `unreadCountComplete: false` is a lower bound; TTL is a physical backstop behind the 90-day logical cutoff; no content/name snapshots and no export/archive; `group_added` Option A retains the dedupe row across leave/removal and hides it via read-time authorization.
- [x] **No owner decisions reopened:** D2/D4/D5/D9 working defaults and D.9.1 Option A remain as recorded; D5 production-deploy privacy confirmation remains a deploy-time owner item, not an implementation blocker.

**Reconciliation verdict:** `WS2 IMPLEMENTED — G2 EVIDENCE GREEN FOR TARGETED WS2 SUITES; PRESERVED LIMITATIONS RECORDED; WS4 PLANNED NEXT`
