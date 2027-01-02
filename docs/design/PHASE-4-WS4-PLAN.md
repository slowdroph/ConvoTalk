# Phase 4 WS4 - Activity Client, Anchored Deep Links and Hosting Configuration Plan

**Status:** Planning revised after documentary review (2027-01-01) and read-concurrency audit (2027-01-01); WS4 not implemented; D7 **APPROVED**; documentary re-audit required before any implementation authorization
**Date:** 2027-01-01
**Parent specification:** [`docs/design/PHASE-4-PLAN.md`](./PHASE-4-PLAN.md) (Revision 3, canonical)
**Prior workstreams:** WS1 at `09b6657`; WS2 at `a357c69` and context visibility correction `0cea5aa`; WS3 through `2907bce`
**Verified implementation baseline:** `2907bce34733ed754a6e7c1395f2cfa5fb06f8ca` (WS1/WS2/WS3 committed; working tree clean)
**Documentary audit baseline:** `b552f7963c210931f057fc18f3bcaf283bd350a3` (previous WS4 plan revision used for this read-concurrency correction)
**Scope:** Client only plus static hosting configuration - `ActivityProvider`, `/activity` inbox page and entry points, anchored message deep links using the WS2 context endpoint, and `/activity` SPA fallback/noindex in both hosting configs
**Owner decision status:** D7 **APPROVED** (2027-01-01): Activity is a secondary utility destination with the approved desktop rail, Chat header/sidebar bell, own-Profile below `lg`, separate badges, and unchanged five primary bottom-nav destinations. Approval of D7 does not authorize implementation. D5 remains pending as a deploy-time owner/privacy confirmation. D8 remains pending for decision at the WS4 gate (G4).

---

## 1. Purpose, Preserved Decisions and Exclusions

### 1.1 Outcome

WS4 completes the user-facing Activity Inbox on top of the frozen WS1/WS2/WS3 contracts and makes Activity targets and older messages reachable through authorized deep links.

1. Consume the committed WS2 Activity REST/socket contracts and context endpoint without changing `shared/types.ts`, server code, or WS1/WS2 payloads.
2. Add one authenticated-shell `ActivityProvider` that is the sole socket subscriber for Activity events and the sole owner of unread count + completeness; confirms count values only from authoritative GET/list snapshots with auth/sequence/invalidation-epoch guards, treats `activity:new` as an incremental item event (not a count snapshot), and treats `activity:read`/`POST /activity/read` as monotonic read-state updates plus count invalidations (not ordered count snapshots) that trigger coalesced REST reconciliation; refetches on reconnect/online/focus/visibility and resets on auth user change.
3. Add the lazy authenticated `/activity` route with `?filter=unread`, all/unread filters, paginated list, live buffering, mark-one/mark-all read behavior, states, and localized copy in all four locales; define the Provider-to-Page event/context interface explicitly (Section 3.2.1).
4. Add Activity entry points following approved D7 without changing the five primary navigation destinations or adding a sixth bottom-nav cell: desktop rail utility, Chat header/sidebar bell, own-Profile utility below `lg`, with a badge separate from conversation messages and friend requests and honest exact-vs-lower-bound display.
5. Add `/chat/:roomId?message=:messageId` handling: latest page first, bounded context-window fallback and anchored history mode, highlight/focus, older-only pagination (no forward pagination), Jump to latest, send-exits-anchored, query validation/clearing, 404 fallback toast and push/back semantics.
6. Add `/activity` to Netlify and nginx SPA fallback + `noindex` rules, and extend `hostingConfig.test.ts` and `verify-seo.mjs` private-route fixtures without creating a public/prerender route.
7. Add unit/integration tests and Playwright coverage for the canonical `E2E-ACT-*` scenarios plus accessibility, localization, responsive and regression coverage.

### 1.2 Preserved decisions and constraints

- **WS2 contracts are authoritative and frozen:** `ActivityType`, `ActivityTargetPayload`, `ActivityItemPayload`, `ActivityUnreadCountPayload`, `ActivityPagePayload`, `ActivityReadPayload`, `MessageContextPayload`, `activity:new`/`activity:read`, `GET /api/activity`, `GET /api/activity/unread-count`, `POST /api/activity/read`, and `GET /api/messages/:roomId/context`. No server or `shared/types.ts` changes in WS4; a missing contract is reported as a focused WS1/WS2 follow-up.
- **Actual event/response payload semantics (verified in source):**
  - `activity:new` emits only a hydrated `ActivityItemPayload` (`shared/types.ts`): `id`, `type`, `createdAt`, `readAt`, `actor`, `room`, optional `preview`/`callType`, and `target`. It contains **no** `unreadCount`, `unreadCountComplete`, sequence, or watermark; it must not be treated as an authoritative unread-count snapshot.
  - `activity:read` emits `ActivityReadPayload`: `unreadCount`, `unreadCountComplete`, optional `ids` (actually updated IDs), and optional `through` (server timestamp for `{ all: true }`). The payload has **no** monotonic revision, global sequence, watermark, or event ID; it cannot be proven chronologically newer/older than another read response, socket event, or count snapshot. It is read-state evidence plus a count snapshot at read completion; the client does not apply its count/completeness as confirmed.
  - `GET /api/activity` returns `ActivityPagePayload` (`items`, `nextCursor`, `unreadCount`, `unreadCountComplete`); `GET /api/activity/unread-count` returns `ActivityUnreadCountPayload`; `POST /api/activity/read` returns `ActivityReadPayload` and the controller emits the same contract as `activity:read` to the recipient's sockets. Count confirmation comes only from an eligible GET count/list snapshot whose auth generation, request sequence, and invalidation-epoch safety checks still hold; read responses/events only invalidate and update read state.
  - `activity:new` is emitted only after a newly created Activity row with successful authorization/hydration; duplicates are suppressed server-side, but the client still deduplicates by `id` against socket re-delivery/races and never invents fields or events.
- **Activity is recipient-owned, reference-only and best-effort:** the server owns authorization/hydration, read-time visibility and retention. The client renders only authorized payloads, never invents previews/content, and never claims persisted read state before a successful response/event.
- **No transactions/outbox/workers:** reconnect/refetch recovers missed socket events only; failed Activity writes are a documented server-side limitation.
- **Mute vs Activity:** room mute suppresses interruptive notification channels only; Activity items and counts are never suppressed by mute/archive. Conversation read never changes Activity read, and Activity read never changes conversation unread.
- **Archived conversations do not auto-unarchive:** Activity deep links to a room follow existing Chat membership/archived rules; WS4 does not add auto-unarchive or open archived rooms automatically.
- **Read-on-open and read receipts remain intact:** WS3's `POST /rooms/:id/read` activation flow and `ChatWindow`'s debounced `read_messages` path are not changed by WS4; deep-link loading does not create extra activation reads.
- **Deep links respect authorization:** context endpoint 403/404, removed items and unavailable targets produce the defined fallback without exposing hidden content or reasons.
- **No new dependencies, design tokens, notification preferences, routes other than `/activity`, or sixth bottom-nav item.**
- **No client-side silent truncation of unread counts:** `unreadCountComplete: false` is always rendered as a lower bound (`N+` when `N > 0`, no numeric badge/unread dot when `N === 0`). Counts are never adjusted locally (`+1`/`-1`) to compensate for events, failures, or out-of-order arrival; before any confirmed snapshot exists (`loading`/initial `stale`), no numeric badge or unread dot is fabricated.

### 1.3 Explicit exclusions

- No server/model/service/route/socket/validation changes and no `shared/types.ts` edits.
- No WS5 Quick Switcher, platform shortcut helper, `hasOpenModal()` modal-manager change, Sidebar shortcut listener/keycap removal, message-search visibility fix, or marketing copy changes. If WS5 is deferred at the gate, its fallback is a separate recorded decision/change.
- No new notification provider/preferences, push changes, service-worker changes, or Activity email.
- No redesign of conversation rows/menus/archived view, Chat timeline layout, navigation primitives, tokens, or unrelated pages.
- No Activity export/archive/search filter UI, call history/UI, or new Activity types.
- No new public/prerender page, sitemap entry, or locale-prefixed private route.
- No forward pagination in anchored mode: `GET /api/messages/:roomId` supports only latest and `before`/`beforeId` backward pagination; there is no `after`/forward query and WS4 adds no API. The context newer side is a bounded window of at most 25 messages with only `hasMoreNewer` as an informational flag.

---

## 2. Verified Current State at Baseline `2907bce`

Findings below were verified directly in current source, not assumed from the parent plan.

| Area | Verified evidence | WS4 implication |
|---|---|---|
| Activity contracts | `shared/types.ts` contains `ActivityType`, `ActivityTargetPayload`, `ActivityItemPayload`, `ActivityUnreadCountPayload`, `ActivityPagePayload`, `ActivityReadPayload`, `MessageContextPayload`. | Re-export/consume as-is from `client/src/types/index.ts`; no type edits. |
| Activity server API | `server/src/routes/activity.ts` exposes `GET /unread-count`, `GET /`, `POST /read` behind `auth` + `validate`; mounted at `/api/activity` in `server/src/index.ts`; controller emits `activity:read` to the recipient's sockets. | Client service methods map exactly to these paths/bodies; provider consumes `activity:new`/`activity:read`. |
| Activity server events | Verified in `shared/types.ts`, `server/src/services/activity.ts`, `server/src/controllers/activityController.ts`: `activity:new` emits only hydrated `ActivityItemPayload` (no count/completeness/sequence); `emitActivityRead`/controller emit `ActivityReadPayload` (`unreadCount`, `unreadCountComplete`, optional `ids`/`through`) after `markActivityReadForUser` persisted the read update and recomputed the count; controller awaits emission before returning the same payload. `activity:new` is emitted only after a newly created, authorized/hydrated row (`recordAndEmitActivity`). No payload carries a monotonic revision, global sequence, watermark, event ID, or commit timestamp; `through` is only the `{ all: true }` read cutoff. Events are user-targeted; concurrent read operations across tabs/devices can interleave; source hooks exist for all five types; narrow `missed_call` is server-classified. | Provider treats `activity:new` as an incremental item event + invalidation/reconciliation trigger and treats `activity:read`/`POST /activity/read` as monotonic read-state updates + count invalidations; neither read event nor read response directly confirms count/completeness. Only an eligible `GET /activity/unread-count` or token-guarded `GET /activity` snapshot confirms count, and stale auth/sequence/epoch responses are discarded. Page does not call `socket.on`; client dedupes by Activity `id` and does not recreate taxonomy. |
| Context endpoint | `GET /api/messages/:roomId/context?messageId=` exists in `server/src/routes/messages.ts` (before `/:roomId`), returns `MessageContextPayload` (up to 25 older + target + up to 25 newer, ascending, `hasMoreOlder`, `hasMoreNewer`, hidden-message visibility fixed in `0cea5aa`). `GET /api/messages/:roomId` accepts only `before`/`beforeId` (verified in routes/controller/validations); no forward/`after` pagination exists. | Deep-link fallback calls context directly and renders its bounded newer window; anchored mode keeps older pagination only and never implies forward navigation; latest `GET /api/messages/:roomId` behavior stays unchanged. |
| Client Activity | No `ActivityProvider`, `ActivityPage`, `client/src/features/activity/*`, or `client/src/services/activity.ts` exists; no `/activity` route in `client/src/App.tsx`. | All client Activity surfaces are new WS4 files. |
| Client shell | `client/src/layouts/AppLayout.tsx` mounts `RoomsProvider` -> `NotificationBridge` -> `FriendsProvider` -> `BottomNavProvider` -> `AppShell`/`Outlet`. `useSocket` is available inside authenticated providers. | Mount `ActivityProvider` once inside the authenticated shell; keep `NotificationBridge` and `RoomsProvider` contracts untouched. |
| Client conversation state | `RoomsProvider` and `client/src/features/chat/conversation/*` exist with revision/reconciliation/queue/cache/read-on-open helpers; `useConversationReadOnOpen` is wired in `ChatPage`. | ActivityProvider is isolated from conversation unread/count state; deep links reuse existing room selection/removal recovery. |
| Navigation | `client/src/components/Navigation/navigation.ts` has 5 `NAV_ITEMS` + `SETTINGS_ITEM`; `MOBILE_NAV_ITEMS = NAV_ITEMS`; `AppRail` renders `NAV_ITEMS` and `SETTINGS_ITEM`; `AppBottomNav` is a 5-column grid with no Activity item. `ProfileSidebar` renders a Settings link for `showSettingsLink` (used by `ProfilePage` for self) with `lg:hidden`. `ChatHeader`/`ChatHeaderActions` and `Sidebar` have no Activity bell. | Add utility entries only per approved D7, preserving `NAV_ITEMS`/bottom-nav; own-profile utility row below `lg`; no sixth bottom-nav cell. |
| Sidebar/Chat | `Sidebar`/`RoomList` own conversation sections/actions; `ChatPage` reads `useParams().roomId` only, uses ephemeral `highlightMessageId`, and does not read `?message=`. `ChatWindow` accepts `highlightMessageId`, loads older via `before`/`beforeId`, and uses cache `messages:${roomId}`. `MessageList` virtualizes rows with `@tanstack/react-virtual` and scrolls to highlighted row when loaded. | Extend `ChatPage`/`ChatWindow` carefully: query parsing/normalization, latest-first check, context fetch/anchored mode, highlight/focus, Jump to latest, send exits anchored; preserve existing latest pagination/cache semantics. |
| Client services/auth | `client/src/services/api.ts` is the shared axios client; `rooms.ts`, `friends.ts`, `push.ts` show the service pattern. Auth state (`useAuth`) and `useSocket` are available under providers. | Add `client/src/services/activity.ts` using existing `api` and shared types; no new dependency. |
| i18n | `client/src/i18n/index.ts` registers namespaces (`common`, `auth`, `chat`, `settings`, `feed`, `discover`, `profile`, `home`, `legal`, `errors`, `friends`, `features`, `howItWorks`, `architecture`, `security`); there is no `activity.json`/namespace in `en`, `es`, `pt-BR`, `fr`. `client/src/__tests__/i18n/locales.test.ts` enforces parity/non-empty keys for all four locales. | Add `activity.json` in all four locales and register namespace; extend parity/interpolation tests; nav strings go in existing namespaces consistently. |
| Hosting | `client/netlify.toml` rewrites private routes to `/app.html` with `X-Robots-Tag = "noindex, nofollow"` per route, without `/activity`; `client/nginx.conf` maps `$robots_tag` and SPA `location` regex without `activity`; `client/scripts/verify-seo.mjs` `PRIVATE_ROUTES` omits `/activity`; `client/src/__tests__/hostingConfig.test.ts` guards current rules. | Add `/activity` in both hosting configs, guard tests and verify-seo fixtures; no `/activity/*` catch-all required unless a subroute is added (it is not). |
| E2E infrastructure | `client/playwright.config.ts` uses one worker, baseURL `http://127.0.0.1:5174`, webServer running `server/src/e2e/e2eServer.ts` and Vite; `client/e2e/helpers.ts` provides seeded API/auth helpers; `client/e2e/specs/phase4-conversation.spec.ts` covers WS3 (`E2E-CONV-*`). | Add WS4 coverage using the existing fixtures/helpers; no new runner/dependency; keep WS3 spec passing. |

---

## 3. Architecture and Contract Decisions

### 3.1 Client modules

- `client/src/services/activity.ts`: typed methods for `GET /activity` (limit/filter/cursor), `GET /activity/unread-count`, `POST /activity/read` (`{ ids }` / `{ all: true }`), plus the context lookup method (`GET /messages/:roomId/context`) in a suitable existing/new message service location without changing existing calls.
- `client/src/features/activity/`:
  - `types.ts`/re-exports and pure helpers: badge formatting (`exact` vs `at least N`), filter query normalization, item copy key mapping, dedupe/merge helpers.
  - `useActivityInbox.ts` (or equivalent page-controller hook): list state, pagination cursor, filter, stale-response sequence guard, live buffering, mark-one/mark-all reconciliation.
  - Components: `ActivityRow`, `ActivityList`/states, `ActivityHeader`/filters, `ActivityBadge`, `MarkAllReadButton`.
- `client/src/providers/ActivityProvider.tsx` + `client/src/contexts/ActivityContext.ts` (or existing context pattern): shell-level count/completeness state and `loading`/`confirmed`/`reconciling`/`stale` status, initial bounded count fetch, request sequence + invalidation-epoch guards, auth-scope reset, single `activity:new`/`activity:read` subscriptions, single-flight coalesced reconciliation, reconnect/online/focus/visibility refetch, and mutation/helpers used by the page.
- `client/src/pages/ActivityPage.tsx`: lazy page under `PrivateRoute`/`AppLayout`.

### 3.2 Provider vs page ownership and explicit interface (avoid duplicate subscriptions/requests)

**Ownership invariant:** `ActivityProvider` is the only component that subscribes to `activity:new`/`activity:read` and the only writer of global `unreadCount`/`unreadCountComplete`. `ActivityPage` owns visible items, cursor, active filter, list request generations, live buffering, and row-local optimistic read styling; it consumes provider events through one explicit subscription API and never calls `socket.on` for Activity events or writes count state directly.

- **Provider owns:** `unreadCount`, `unreadCountComplete`, count status (`loading`/`confirmed`/`reconciling`/`stale`), request sequence, invalidation/count epoch, auth generation/reset, the single Activity socket subscriptions, coalesced count reconciliation (at most one in-flight GET plus one pending follow-up), reconnect/online/visibility/focus refetch, and `markActivityRead`/`markAllActivityRead` mutations. It exposes the subscription/refresh helpers through context. No screen triggers a duplicate initial count request.
- **Page owns:** the item page(s), pagination cursor, active filter, filter-local generation/request sequence, loading/error/empty states, live buffer for events while scrolled away or between filter flips, and row-local optimistic styling. It reads item read state from list responses and provider `read` events; it passes count fields from list responses to the provider through the token API below.
- **Badge contract:** `unreadCountComplete === true` -> exact count (compact display allowed, accessible label exact); `false` and `unreadCount > 0` -> `N+` with accessible "at least N unread activity items"; `false` and `unreadCount === 0` -> no numeric badge and no unread dot; `unreadCount === null` (initial `loading` or initial `stale` with no confirmed snapshot) -> no numeric badge/unread dot. Conversation unread and friend-request badges remain separate and never merged.

#### 3.2.1 Provider-to-Page context contract

```ts
type ActivityCountSnapshot = Pick<
    ActivityUnreadCountPayload,
    "unreadCount" | "unreadCountComplete"
>;

type ActivityProviderEvent =
    | { kind: "item"; item: ActivityItemPayload }
    | { kind: "read"; payload: ActivityReadPayload };

interface ActivityContextValue {
    unreadCount: number | null;
    unreadCountComplete: boolean;
    countStatus: "loading" | "confirmed" | "reconciling" | "stale";
    subscribe(listener: (event: ActivityProviderEvent) => void): () => void;
    refreshCount(): void;
    markActivityRead(input: { ids: string[] }): Promise<ActivityReadPayload>;
    markAllActivityRead(): Promise<ActivityReadPayload>;
    captureListCountToken(): number;
    applyListCountSnapshot(
        token: number,
        snapshot: ActivityCountSnapshot,
    ): boolean;
}
```

This is an internal client interface, not a server/API contract; names may follow repository style, but the semantics below are required.

1. **Receiving new items:** Provider registers exactly one `socket.on("activity:new", handler)` and one `socket.on("activity:read", handler)` per authenticated socket session using stable handler refs. After validating/deduping, the handler fans out `{ kind: "item", item }` or `{ kind: "read", payload }` to all current `subscribe` listeners in registration order. An `activity:new` invalidation schedules coalesced count reconciliation; an `activity:read` invalidation does the same and fans out read state only (its count/completeness are never applied as confirmed). The page subscribes once in an effect and unsubscribes its returned cleanup; it receives no replay of events emitted before subscription.
2. **Deduplication:** Provider keeps an auth-scoped bounded seen-ID set for `activity:new`; duplicate socket deliveries with the same `item.id` are ignored (no second fan-out and no second count reconciliation trigger). The page independently dedupes list merges by Activity ID against REST response items, current items, and its live buffer, so REST/socket overlap cannot duplicate rows. Read events/responses are applied idempotently as monotonic read markers; repeated or out-of-order read markers cannot unread a row or change count directly, and their invalidations coalesce into at most one follow-up reconciliation. Provider deduping is the only mechanism that prevents duplicate `activity:new` reconciliation triggers.
3. **No duplicate listeners:** Only the provider owns Activity socket listeners. Page mount/unmount/navigation and Provider/Page re-renders do not add socket listeners; `subscribe` is an in-memory fan-out subscription only. Provider socket handlers use refs so changing context callbacks does not re-subscribe. Cleanup occurs on auth change/provider unmount. There are never two independent Activity subscriptions or two writers of the same count.
4. **Events during an in-flight list request:** Page records a generation for filter/user changes and a request sequence per list/load-more request, and captures a provider list token immediately before the request. Provider events always push into the page's `liveBuffer` keyed by `item.id` (and page `read` events update buffered/current items monotonically: `ids` mark those IDs read; `through` marks items with `createdAt <= through` read) regardless of in-flight requests. On a current-generation first-page response, page merges response items with `liveBuffer` items by ID (response fields authoritative for item data, but read markers already applied from `read` events are never cleared; newer buffered items prepended), sorts consistently, clears merged buffer entries, and applies top/buffer behavior. On an older-page response it appends older IDs and preserves newer buffered items without moving scroll. A stale-generation response is discarded; buffered events matching the active filter are retained. Because the list response count fields are forwarded through the provider token below, any event received while the request is in flight invalidates that count snapshot.
5. **Events during filter change:** On All/Unread transition, page increments its filter generation, discards old-generation responses, resets visible items/cursor and buffer, and fetches the first page for the new filter while its provider subscription stays active. Events received after the switch are evaluated against the new filter (All keeps items; Unread keeps only `readAt === null` items; `read` events apply monotonic read markers to matching buffered/current items and remove/mark read matching unread-buffer items). Events received before the switch are not replayed into the new filter: they were persisted before emission and, if still matching, are returned by the new first-page REST request. No response from the previous filter can overwrite the new list; read markers already emitted remain monotonic.
6. **Page unmount:** The page unsubscribes its listener and discards list/cursor/buffer state. Provider remains mounted, keeps its single socket listeners and count state current, and does not queue events for unmounted pages. Remounting creates one new subscription and fetches the list from REST; persisted events missed while unmounted appear in that response. No listener leak or duplicate subscription occurs across route navigation.
7. **Provider-exclusive count updates:** Badges and page headers read `unreadCount`/`unreadCountComplete`/`countStatus` from provider context only. Page row activation may optimistically style that row read locally and calls `markActivityRead({ ids: [id] })`; the provider sends the mutation, forwards its `ids`/`through` read state to the page, treats the response as an invalidation (never as a directly confirmed count), and schedules coalesced authoritative count reconciliation. `markAllActivityRead()` is likewise provider-owned. Page list responses pass count fields to `applyListCountSnapshot(token, snapshot)` where `token` is captured immediately before the list request; provider accepts it only if no unique `activity:new`, `activity:read`, read mutation, accepted snapshot, or auth change advanced the epoch since capture, and otherwise returns `false` and schedules a coalesced count reconciliation. An accepted list snapshot applies count/completeness atomically and advances the epoch so older in-flight list tokens cannot overwrite it. Page never computes or writes count, and failed read mutations never cause a fabricated count decrement/increment.

#### 3.2.2 `activity:new`, `activity:read` concurrency and authoritative unread-count reconciliation (deterministic algorithm)

Verified contract and server evidence: `activity:new` carries only `ActivityItemPayload` (no count/completeness/sequence/watermark). `activity:read` and `POST /api/activity/read` carry `ActivityReadPayload` (`ids?: string[]` and/or `through?: string`, plus `unreadCount`/`unreadCountComplete`). In `server/src/services/activity.ts`, `markActivityReadForUser` persists read updates first, then recomputes count with `getUnreadCount`, and returns the payload; `activityController.markActivityRead` awaits that function, awaits `emitActivityRead` to the user's sockets, then returns `res.json(result)`. Thus each event/response is computed after its own mutation, but there is **no per-user monotonic revision, global mutation sequence, watermark, event ID, or reliable cross-channel commit timestamp**. Two tabs/devices can call `POST /activity/read` concurrently; reads/writes and count queries can interleave, and HTTP responses plus socket events can arrive in any order (including an old event/response after a newer snapshot). Request sequences created in the client order only that client's requests/responses and prove nothing about server commit order. `getUnreadCount` remains bounded and can return an incomplete lower bound. Therefore snapshots from `activity:read`/`POST /api/activity/read` cannot be proven newer than an already applied snapshot; the client adopts a conservative policy: read payloads update monotonic read state and invalidate count confidence, while count/completeness is confirmed only by an eligible authoritative GET/list snapshot with an unchanged invalidation epoch.

Deterministic rules:

1. **Only eligible GET/list snapshots confirm count:** `{ unreadCount, unreadCountComplete }` and `countStatus` become `confirmed` only from a valid `GET /api/activity/unread-count` or token-guarded `GET /api/activity` list snapshot that (a) matches the current auth generation, (b) is the latest request sequence, and (c) was requested at an invalidation epoch that has not changed since the safety point (request start). Every accepted snapshot applies both count and completeness atomically from the same payload. `activity:read`, `POST /api/activity/read`, and `activity:new` never directly set a confirmed count/completeness.
2. **`activity:read` and read responses are read-state + invalidation:** For any `activity:read` event or `POST /api/activity/read` response, forward `ids`/`through` to the page for row read state, increment the invalidation epoch, set `countStatus: "reconciling"` (when not in auth reset), and schedule coalesced `GET /api/activity/unread-count` reconciliation. Do not apply `unreadCount`/`unreadCountComplete` from these payloads to provider count state, even if they arrive while no request is in flight or look newest. Duplicate/repeated read events and old read responses are harmless for read state but still coalesce to at most one follow-up reconciliation; they never cause artificial increments/decrements.
3. **Read state is monotonic:** `ids` mark those Activity IDs read; `through` marks items with `createdAt <= through` read (the same cutoff the server used for `{ all: true }`); a later-arriving older read event cannot unread an item or clear a `through` marker. Items created after `through` are not marked by that event. Page list merges never clear a read marker already applied from `ids`/`through`; refetch returns the final server truth. Read state changes never alter provider count directly.
4. **Unique `activity:new` handling:** If the provider's auth-scoped seen-ID set already contains `item.id`, ignore the event completely (no fan-out, no invalidation, no refetch). Otherwise record the ID, fan out `{ kind: "item", item }` to current subscribers, increment the invalidation epoch, set `countStatus: "reconciling"`, and schedule coalesced authoritative `GET /api/activity/unread-count` reconciliation. The live item may appear in the list immediately, but the badge/count changes only when an eligible GET/list response applies. If a unique event's `readAt !== null`, it is still deduped/fanned out and reconciled conservatively.
5. **Single-flight reconciliation and safety point:** At most one `GET /api/activity/unread-count` is in flight and at most one additional follow-up is pending. Any invalidation while a request is in flight (unique `activity:new`, any `activity:read`, start/completion/failure of a local read mutation, or mismatch that cannot be confirmed) marks one pending follow-up; multiple invalidations collapse into it. The in-flight request captures an auth generation, request sequence, and invalidation epoch as its safety point. When it resolves: a wrong auth generation or superseded request sequence is ignored; a success applies only if the current epoch still equals the captured safety-point epoch and no pending follow-up exists; then it applies atomically and sets `confirmed`. If the epoch changed (invalidation occurred after the safety point), discard the response and start exactly one follow-up with a fresh safety point (staying `reconciling`). A pending follow-up is started after the in-flight request settles, never concurrently.
6. **List snapshot token:** `applyListCountSnapshot(token, snapshot)` accepts only if the token equals the current provider epoch and auth generation; a unique `activity:new`, any `activity:read`, any read mutation start/completion/failure, accepted snapshot, or auth change advances the epoch so no older in-flight list response can overwrite newer state. On acceptance, apply count/completeness atomically, set `confirmed` when no reconciliation follow-up is pending, and advance the epoch to reject older tokens; otherwise return `false` and schedule one coalesced reconciliation. List items still merge normally on the page (with read-state monotonicity).
7. **Reconciliation failure:** A failed `/api/activity/unread-count` sets `countStatus: "stale"` (never `"confirmed"`), keeps only the last confirmed snapshot (if any) as explicitly stale, drops any pending follow-up, applies no optimistic `+1`/`-1`, does not surface a new confirmed count, and exposes a non-blocking retry/error affordance on `/activity`. Badge surfaces never present stale data as newly reconciled; if no snapshot was ever confirmed (`unreadCount === null`), no numeric badge/unread dot is shown. Reconnect/online/focus/visibility regain, reconnect/refetch triggers, manual retry, or a later explicit list request may start a fresh reconciliation; no automatic background retry loop or persisted fabricated state is added.
8. **Auth reset and late responses:** Auth user change/logout increments the auth generation, resets count to `null`/`loading`, clears seen IDs, read markers, tokens, in-flight and pending reconciliation state, and cancels logical subscriptions. Late events/responses/lists from the previous generation are ignored and can never confirm, fan out, or leak count into the new user's state.
9. **No incomplete-to-exact promotion:** Events, read payloads, and local calculations never change completeness. An incomplete snapshot stays incomplete until an eligible GET/list snapshot explicitly returns `true`; the UI keeps rendering `${unreadCount}+` (or no badge/dot at incomplete zero) throughout. A confirmed exact state becomes `reconciling` on any invalidation and remains unconfirmed until an eligible response applies.
10. **Badge and list count display:** The single badge helper receives only provider state: complete exact -> exact count (compact visual display allowed, accessible label exact); incomplete `> 0` -> `N+` with accessible "at least N unread activity items"; incomplete `0` -> no numeric badge and no unread dot; `loading` or initial `stale` with `unreadCount === null` -> no fabricated count; `stale` with a last confirmed snapshot -> rendered with stale/retry semantics, never as newly confirmed/incremented. Conversation unread and friend-request badges remain separate and are never merged.
11. **Local-increment eligibility (audit note; not used by the chosen strategy):** The rule that only a new, unread, not-already-counted Activity may raise the count is enforced by never applying client-local deltas: only an eligible server GET/list snapshot changes the number, and that snapshot already excludes read, duplicate, unauthorized, expired, and already-counted rows. If a future design ever proposed a local optimistic increment, it would be allowed only when the item ID is unseen, `readAt === null`, the ID is absent from the current list snapshot, count status is complete+confirmed, and no event/reconciliation/request epoch changed since capture; otherwise it must skip the increment and reconcile through authoritative REST. This plan does not authorize such local increments.

**State machine:** `loading` = no confirmed snapshot for current auth yet (initial or auth reset); a reconciliation may be in flight, no numeric badge/dot. `confirmed` = an eligible GET/list snapshot applied with matching auth/sequence/unchanged safety-point epoch and no pending invalidation; any invalidation moves to `reconciling`. `reconciling` = invalidation observed or reconciliation in flight/follow-up pending; last confirmed snapshot (if any) is retained provisionally, never rewritten by read payloads, and list/read tokens are invalidated. `stale` = reconciliation failed or state invalidated without successful confirmation; last confirmed snapshot retained explicitly stale, never treated as confirmed; retry triggers start a fresh reconciliation. Transitions follow the table below.

Transition scenarios (required concurrent/out-of-order cases):

| # | Starting state | Concurrent operations / arrival order | Event handling | REST response handling | Intermediate state | Return to `confirmed` |
|---|---|---|---|---|---|---|
| 1 | `{5, true, confirmed}` after a newer GET snapshot S2 | Older `activity:read` R1 produced before S2 arrives late | Apply R1 `ids`/`through` to read state monotonically; increment epoch; never apply R1 count; schedule coalesced GET | None in flight; new GET captures fresh safety-point epoch | `{5, true, reconciling}` (last confirmed retained provisionally); rows matching R1 read | Fresh GET succeeds with same auth/sequence and unchanged epoch since its start; apply its snapshot -> `confirmed` |
| 2 | `confirmed` after newer reconciliation GET G2 | Old GET response G1 (older sequence/epoch) arrives after G2 | None (or read-state if it is a read event; GET carries no read markers) | G1 ignored by request sequence/epoch; cannot overwrite G2 or confirm | `confirmed` with G2 unchanged | Already `confirmed`; no action unless a new invalidation arrives |
| 3 | `confirmed` with newer reconciliation snapshot | Old `POST /activity/read` response P1 arrives after newer snapshot | Apply P1 `ids`/`through` read state; increment epoch; do not apply P1 count; schedule coalesced GET | P1 is not a count confirmation; HTTP success only confirms its mutation happened, not that its count is newest | `reconciling`; last confirmed retained provisionally | New GET after P1 invalidation succeeds with unchanged epoch -> apply -> `confirmed` |
| 4 | `{5, true, confirmed}` | Server performs read events E1 (id a) then E2 (id b); client receives E2 then E1 (reverse order) | Apply E2 then E1 read markers monotonically (both rows read); each increments epoch; coalesce into one in-flight GET + at most one follow-up; ignore both counts | Any GET started before the last invalidation is discarded by epoch; final GET reflects both reads | `reconciling`; both rows read; no artificial decrease from payload counts | Final GET with unchanged epoch and no pending follow-up applies server count -> `confirmed` |
| 5 | `confirmed`; two tabs/devices active | Tab A marks item a read while tab B marks item b read; responses/events arrive in any order (e.g., A response, B event, B response, A event) | Each client applies both read markers monotonically; response/event invalidations coalesce; no payload count applied | POST responses are read-state + invalidation only; all in-flight GETs started before a later invalidation are discarded; one follow-up GET requests authoritative count | `reconciling`; both rows read; count from last confirmed until eligible GET | A GET that starts after the last invalidation and returns with unchanged epoch/no pending follow-up -> `confirmed` |
| 6 | `confirmed` or `reconciling`; mark-all A (`{all:true}` through T) concurrent with mark-one B (`{ids:[x]}`) | A/B events and responses interleave in any order | Apply `through` only to items `createdAt <= T`; apply id x if marked; read markers union monotonically; each invalidates/coalesces; no count from either payload | Both mutation responses treated as read-state + invalidation; stale GETs discarded by epoch/sequence; follow-up GET after both | `reconciling`; rows per cutoff/id read; no unread rollback for newer items | Follow-up GET after last invalidation succeeds with unchanged epoch -> `confirmed` |
| 7 | `reconciling` or `confirmed`; GET started at epoch E | `activity:new` or `activity:read` event arrives during in-flight GET; then GET response arrives | Event updates read state/item, increments epoch to E+1, coalesces into one pending follow-up; response still in flight | Response carries safety point E != E+1: discard, do not apply/confirm; start exactly one follow-up with safety point E+1 | `reconciling`; last confirmed retained provisionally; item/read state visible | Follow-up GET returns success with epoch unchanged and no new pending follow-up -> apply -> `confirmed` |
| 8 | `confirmed` count 5 or `loading`/`stale` with no confirmed count | Invalidation triggers GET; reconciliation request fails (network/5xx) | Keep read state/invalidation; do not apply local `+1`/`-1`; drop pending follow-up | Failure sets `stale`, never `confirmed`; retain last confirmed snapshot explicitly stale or `null`; no fabricated badge | `stale` (badge shows last confirmed only with stale/retry semantics, or no numeric/dot if null) | Manual retry or reconnect/online/focus/visibility triggers GET; success with unchanged auth/sequence/epoch -> apply -> `confirmed` |
| 9 | Auth user U1 (`confirmed`, `reconciling`, or requests in flight) | Logout/login U2 or auth switch while U1 GET/POST/list responses are pending | Cancel U1 logical subscriptions/state; increment auth generation; late U1 events ignored (no fan-out/read/count) | Late U1 GET/POST/list responses ignored by auth generation; U2 starts `loading` with initial GET | U2 `loading` (`unreadCount` null); old state cleared; no cross-user seen-ID/read markers | U2 initial/fresh GET succeeds with current auth/sequence and unchanged epoch -> `confirmed` |
| 10 | `{5, true, confirmed}` | List request starts (token T); unique `activity:new` A arrives; list returns `{5, true}` | Item A merged/fanned out; epoch advanced by event; list token T now stale | `applyListCountSnapshot(T)` returns `false`; do not apply list count; schedule coalesced GET | `reconciling`; page still shows A | Coalesced GET succeeds with unchanged epoch -> final server count -> `confirmed` |
| 11 | `confirmed` or `loading` | Unique `activity:new` A then duplicate `activity:new` A | First fan-outs/invalidates/schedules GET; duplicate seen-ID ignored completely | Duplicate causes no second request/fan-out; single GET applies once | `reconciling` until GET resolves | GET applies once with matching auth/sequence/epoch -> `confirmed` |
| 12 | `{500, false, confirmed}` | Unique `activity:new` B with >500 unread rows | Fan-out item; invalidate; coalesced GET; never increment to 501/exact locally | GET returns `{500,false}` or `{500,true}`; only server completeness applies | `reconciling` -> applies server snapshot; `${500}+` or exact only from response | Server snapshot with unchanged epoch applies atomically -> `confirmed` (incomplete stays lower bound) |

#### 3.2.3 Contract sufficiency and consistency guarantee

The current frozen contracts are **insufficient to prove strong chronological ordering** of count snapshots without a backend change: `ActivityReadPayload`, `ActivityUnreadCountPayload`, `ActivityPagePayload`, and `activity:new` expose no per-user monotonic revision, global read-mutation sequence, watermark, event ID, or commit timestamp, and `through` is only the `{ all: true }` cutoff (not a revision). Request sequences/epochs are client-side guards; they can discard known-stale responses, not order two server commits or prove that an unobserved concurrent mutation did not occur. Within those limits, WS4 can guarantee: monotonic read-state application; zero count mutation from read payloads/events or local `+1`/`-1`; confirmation only by an eligible GET/list snapshot with current auth generation, latest request sequence, and unchanged safety-point epoch; single-flight reconciliation with at most one pending follow-up; coalescing of duplicate/concurrent invalidations; incomplete counts never promoted to exact; failure always `stale`, never `confirmed`; and convergence via events/refetch/reconciliation triggers.

Not guaranteed without backend evolution: immediate linearizable cross-tab/device count (a `confirmed` snapshot can lag an unobserved concurrent mutation until its event arrives or refetch/reconciliation runs, and a GET response may reflect a query point before a remote commit whose event arrives later); recovery of a completely lost mutation response **and** lost socket event except via later retry/reconnect/online/focus/visibility/list refetch; or ordering of a read event/REST response relative to other read snapshots. Adding a per-user monotonic revision, read-mutation sequence, read watermark, or equivalent would be a separate technical decision/contract evolution outside WS4 scope (no `shared/types.ts`/server/API changes are made here). The client must not claim a snapshot is confirmed when its validity cannot be established under these rules.

### 3.3 Routing, navigation and copy

- `/activity` is canonical, private, lazy, inside `AppLayout`; `/activity?filter=unread` is canonical for unread; any other `filter` value normalizes to `/activity` with `replace`. No locale-prefixed `/activity` and no public/prerender entry.
- Entry points (D7 **APPROVED**): desktop rail utility link beside Settings; Chat header action bell and Sidebar header bell below `lg`; own-Profile utility row below `lg` beside Settings; each with accessible name distinguishing Activity and unread-activity badge. Badges are separate from conversation messages and friend requests. No sixth bottom-nav item; the five primary destinations in `NAV_ITEMS`/`MOBILE_NAV_ITEMS` remain unchanged. Approval of D7 does not authorize implementation.
- Copy is composed client-side from structured payloads/enums; server never returns prose. All visible/accessible strings/timestamps live in `activity.json` (plus existing nav/common/chat keys) in `en`, `es`, `pt-BR`, `fr`.

### 3.4 Deep-link behavior

- `ChatPage` reads `message` from `useSearchParams`. Invalid ObjectId is removed with `replace`; selecting another room inside Chat clears stale `message`; no replace loop.
- When a valid `message` targets the active room: latest page loads first; if the target is in the loaded latest window, highlight/focus without calling context. If missing, call `GET /api/messages/:roomId/context`; success enters anchored mode with the returned ascending window, highlight/focus and reduced-motion-aware scroll. Context 404 opens the room latest + localized "Message no longer available" toast. Non-active URL selects the room first.
- **Anchored mode is bounded by the context response:** the endpoint returns at most 25 older messages + target + at most 25 newer messages (ascending) plus `hasMoreOlder`/`hasMoreNewer`. The client renders exactly that window. It keeps only the existing backward pagination (`before`/`beforeId`, triggered from older messages) to prepend older history; **there is no forward pagination** (`GET /api/messages/:roomId` has no `after` query and WS4 adds none), so messages newer than the context's newer window are not loaded while anchored. `hasMoreNewer` may be used only as informational state for local copy; WS4 does not render a "load newer"/forward control or any indicator implying forward navigation that does not exist.
- **`Jump to latest`:** a single explicit control in anchored mode that clears `?message=` with `replace` and reloads normal latest mode (latest page + existing older pagination). Anchored indicators/actions are limited to: target highlight, older-history pagination, and `Jump to latest`; any "newer messages" indicator from earlier drafts is removed/omitted unless it accurately states that only the bounded context window is shown and offers `Jump to latest` (not forward paging). Send success also exits anchored mode to latest.
- From Activity/Quick Switcher future navigation uses push so Back returns the source. Existing latest pagination/cache/read-receipt behavior outside anchored mode is unchanged; virtualized list must handle explicit target index/scroll and focus reliably. Anchored cache/window state is isolated from the latest-mode cache and not reused across rooms.
- Target matrix from WS2: mention/reply -> message deep link; friend_request pending -> `/friends?tab=incoming` else `/friends`; group_added -> `/chat/:roomId`; missed_call -> `/chat/:roomId` (no call UI). All five item types render correctly; unavailable/removed items are omitted by server and navigation races rely on existing Chat recovery.

### 3.5 Hosting configuration

- `client/netlify.toml`: exact `/activity` -> `/app.html` 200 rewrite with `X-Robots-Tag = "noindex, nofollow"` consistent with existing private routes; keep `/activity` out of public/prerender assets; preserve real 404 for unknown routes (no broad catch-all).
- `client/nginx.conf`: add `activity` to the `$robots_tag` noindex regex and the SPA `location` regex; preserve public static file precedence and real 404 behavior.
- `client/scripts/verify-seo.mjs`: add `/activity` and `/activity?filter=unread` (or equivalent) to `PRIVATE_ROUTES`; keep existing public/unknown checks.
- `client/src/__tests__/hostingConfig.test.ts`: assert `/activity` fallback + noindex in Netlify and nginx maps/location, no public capture/catch-all regression, verify-seo coverage.

---

## 4. Staged Implementation Plan

Each stage is independently reviewable, ends with typecheck/lint/affected tests, and must not start dependent stages on a red contract. Existing tests may be adapted only where an intentional UI/route change requires it, without dropping coverage. No stage makes a commit/push unless separately requested.

### Stage 0 - Baseline, contracts and test strategy

**Objective:** Confirm the clean WS1/WS2/WS3 baseline, freeze the consumed contracts and record the concrete WS4 test matrix before production code.

**Scope:** Repository preflight only (no feature code); read `shared/types.ts`, server Activity/context routes/services and existing client shell/Chat/hosting/i18n tests; record D7 as **APPROVED** (2027-01-01) before Stage 2 navigation wiring; record D5 (deploy-time) and D8/G4 as still pending.

**Expected files/components:** None created/modified beyond this plan; inspection of `docs/design/PHASE-4-PLAN.md`, `docs/design/PHASE-4-WS2-PLAN.md`, `docs/design/PHASE-4-WS3-PLAN.md`, `shared/types.ts`, `server/src/routes/{activity,messages}.ts`, `client/src/{App.tsx,layouts/AppLayout.tsx}`, navigation/profile/Chat components, hosting configs/tests and E2E helpers.

**Preserved contracts:** Frozen WS1/WS2/WS3 payloads/events/providers; no server/shared changes; no new dependency.

**Details:** Verify branch/HEAD/clean tree and that `/activity` client pieces remain absent (so no hidden partial WS4); confirm `ActivityProvider` mount position under `RoomsProvider`/socket auth and how `useAuth` resets state; confirm message context response shape (25 older + target + up to 25 newer) and current virtualized `MessageList` scroll behavior; re-verify the Activity read payloads have no monotonic revision/sequence/watermark and that `markActivityReadForUser` persists/updates before `activity:read` emission and count recomputation; confirm D7 APPROVED and D5/D8 pending statuses; lock the test/evidence matrix (Section 5) and command list.

**Tests:** None added; optionally record baseline targeted suites (hosting config, i18n locale parity, relevant Chat/nav/provider tests) for starting evidence.

**Validation commands:**

```text
git status --short
git rev-parse HEAD
npm --prefix client exec -- tsc -b --pretty false
npm --prefix client test -- src/__tests__/hostingConfig.test.ts src/__tests__/i18n/locales.test.ts
```

**Acceptance criteria:** Clean baseline recorded; consumed contracts/shapes verified against code incl. absence of Activity read ordering metadata; provider/page ownership, conservative read-concurrency/reconciliation rules and deep-link termination rules documented; D7 APPROVED and D5/D8 pending statuses recorded; no production files changed.

**Out of scope:** Any Activity/deep-link/hosting implementation, dependency install, canonical plan rewrite, commit/push.

**Dependencies:** WS1/WS2/WS3 merged; baseline `2907bce` clean.

---

### Stage 1 - Activity client service and ActivityProvider (state, count, realtime, reconnect)

**Objective:** Provide the single shell-level Activity count/read-state authority with truthful completeness, stale-response protection, live socket updates and auth/reconnect recovery.

**Scope:** `client/src/services/activity.ts`; `client/src/providers/ActivityProvider.tsx`; `client/src/contexts/ActivityContext.ts` (or repo's context pattern); pure badge/formatting helpers under `client/src/features/activity/`; client type re-exports; mount provider once in `AppLayout` inside the authenticated socket providers; unit/integration tests.

**Expected files/components:**
- New `client/src/services/activity.ts` (and context fetch method in an existing/new service module).
- New `client/src/providers/ActivityProvider.tsx`, `client/src/contexts/ActivityContext.ts`.
- New `client/src/features/activity/{types.ts,helpers.ts}` and badge formatting helper.
- `client/src/types/index.ts` re-exports only (no edits to `shared/types.ts`).
- `client/src/layouts/AppLayout.tsx` provider mount.
- Tests under `client/src/__tests__/providers/ActivityProvider.test.tsx`, `client/src/__tests__/features/activity/*`, service tests.

**Preserved contracts:** `ActivityUnreadCountPayload`, `ActivityPagePayload`, `ActivityReadPayload`, `ActivityItemPayload`; `GET /api/activity`, `GET /api/activity/unread-count`, `POST /api/activity/read`; `activity:new`/`activity:read`; no conversation unread coupling; no notifications/mute behavior change.

**Details:**
- Initial bounded count fetch with request sequence guard, auth generation, and invalidation epoch; ignore stale responses after user change/logout/refetch sequence. Initial failure marks `stale` with no confirmed snapshot (`unreadCount: null`), not a fabricated zero.
- Subscribe once to `activity:new` and `activity:read` with stable listeners/refs (no re-subscribe churn); dedupe `activity:new` items by `id`; treat `activity:new` as an incremental `ActivityItemPayload` only (never a count snapshot) and schedule coalesced authoritative `GET /api/activity/unread-count` reconciliation. Treat `activity:read`/POST read responses as monotonic read-state updates + count invalidations (forward `ids`/`through` to page; never apply their count/completeness as confirmed; always reconcile via GET). Implement the Section 3.2.1 context contract and Section 3.2.2 state machine/single-flight/follow-up/epoch token rules, including discard of in-flight GETs invalidated after their safety point.
- Coalesce refetch on reconnect/online/focus/visibility (shared with page rules); at most one GET in flight plus one pending follow-up; avoid duplicate count requests per screen; expose refresh/mutation/subscription helpers for the page.
- Badge helpers implement exact vs `N+` vs no numeric/dot on incomplete zero, no numeric/dot for `loading`/initial `stale` without snapshot, stale rendering of last confirmed, and accessible labels; never claim exact for `unreadCountComplete: false`; failed reconciliation marks `stale`, never `confirmed`.
- Best-effort read mutations via context (call service, mark rows via `ids`/`through` read state, invalidate count, trigger coalesced GET reconciliation); failures remain truthful, schedule reconciliation without count decrement, and surface errors to callers for localized toast.
- Cleanup listeners/state on unmount/auth change; auth generation blocks stale responses and no cross-user cache/state/seen-ID/read-marker leak.

**Tests:** Service method paths/bodies/error shapes; initial count exact/incomplete/zero; initial failure stale/no badge; sequence guard stale GET discarded; `activity:new` dedupe + coalesced REST reconciliation (no direct count increment, incomplete never promoted to exact, duplicate event no second refetch); `activity:read` and POST responses update read state monotonically and never directly confirm count; out-of-order read events; old GET response after newer snapshot discarded; old POST response after newer snapshot only invalidates; reverse-order events; event during in-flight GET discards response and runs one follow-up; concurrent two-tab mark-one/mark-all read convergence; list count token invalidation and accepted-token epoch advance; coalescing (one in flight + at most one pending); reconnect/online/focus/visibility coalesced refetch; reconciliation failure stays `stale` never `confirmed`; no artificial decrement/increment; no duplicate requests on rerenders; auth switch/logout resets count/state/read markers and ignores delayed responses; badge exact/lower-bound/zero/loading/stale rendering and accessible labels; read failure no fabricated state; assert client never exposes an unprovable snapshot as confirmed.

**Validation commands:**

```text
npm --prefix client exec -- tsc -b --pretty false
npm --prefix client test -- src/__tests__/providers/ActivityProvider.test.tsx src/__tests__/features/activity src/__tests__/services/activity.test.ts
npm --prefix client run lint
```

**Acceptance criteria:** One provider mounted in authenticated shell; count/completeness confirmed only from eligible GET/list snapshots under auth/sequence/epoch guards, with `activity:new`, `activity:read` and POST read responses treated as item/read-state + invalidation and reconciled via single-flight GET; out-of-order/concurrent/stale/auth-switch races guarded and never confirmed falsely; socket/reconnect behavior verified; badge contract tested; no server/shared/dependency changes.

**Out of scope:** `/activity` page UI, navigation entries, deep links/context UI, hosting config, E2E spec.

**Dependencies:** Stage 0 green. Can proceed in parallel with Stage 3/4 (different files) after Stage 0; does not depend on D7 (no nav wiring in this stage).

---

### Stage 2 - Activity Inbox page, authenticated route, shell entries and localization

**Objective:** Deliver the usable `/activity` inbox and its entry points/badges with full states, pagination, live buffering, read behavior and four-locale copy.

**Scope:** Lazy authenticated `/activity` route; `ActivityPage` and feature components/hook; activity namespace registration and four locale files; Activity utility links/badges in rail, Chat header/sidebar and own-Profile (below `lg`); no sixth bottom-nav cell; tests.

**Expected files/components:**
- New `client/src/pages/ActivityPage.tsx`, `client/src/features/activity/{useActivityInbox.ts,components/ActivityRow.tsx,components/ActivityBadge.tsx,...}`.
- `client/src/App.tsx` lazy route `/activity` under existing `PrivateRoute`/`AppLayout` (both default and localized route trees must be checked; private routes live in the default-locale tree only).
- `client/src/components/Navigation/AppRail.tsx`, `navigation.ts` (utility constant only; keep 5 `NAV_ITEMS`/`MOBILE_NAV_ITEMS`), `client/src/components/Chat/ChatHeader.tsx`/`ChatHeaderActions.tsx`, `client/src/components/Sidebar/Sidebar.tsx`, `client/src/features/profile/components/ProfileSidebar.tsx` + `ProfilePage.tsx` (own-profile utility row below `lg`).
- `client/src/i18n/index.ts`, `client/src/i18n/locales/{en,es,pt-BR,fr}/activity.json`, minimal nav/common keys in existing namespaces where appropriate.
- Tests for page/hook/entries/i18n.

**Preserved contracts:** `ActivityPagePayload`/`ActivityItemPayload`; WS3 nav 5-item/5-column bottom nav and shell providers; no auto-unarchive or conversation read changes; no new route besides `/activity`; D7 **APPROVED** utility placement (desktop rail, Chat header/sidebar bell, own-Profile below `lg`, separate badges, no sixth bottom-nav item).

**Details:**
- Header `h1` Activity, short directed-events explanation, All/Unread segmented real links/controls; invalid `filter` normalizes with `replace`; canonical `/activity` and `/activity?filter=unread`.
- Single-column max ~760 px list; reverse chronological; rows show actor avatar, decorative type icon, localized sentence, room/context label, optional 2-line preview only when returned, localized timestamp with exact date/time available to assistive tech, unread dot with hidden "Unread" text; whole row one link with no nested buttons.
- States: skeleton, initial error+retry, empty All with link to Chats, empty Unread caught-up + link to All, paginated end, Load more 44 px appending without focus loss; no mandatory infinite scroll/virtualization for bounded pages.
- Live insertion: prepend deduped `activity:new` at top with polite announcement; away from top buffer and show "New activity"; activation prepends/scrolls/focuses. The item appears live; the global badge/count updates only from the provider's eligible GET/list snapshot/coalesced reconciliation per Section 3.2.2 (no direct +1, no incomplete-to-exact promotion). Filter change resets items/cursor and preserves focus; reconnect/online at top refetches count+first page otherwise count+affordance; stale responses ignored after filter/user change.
- Read behavior: activation optimistically marks row read locally, best-effort `POST /activity/read { ids:[id] }`, navigates in the same gesture; failure toast does not block nav; provider treats response/event as read-state (`ids`/`through`) + count invalidation and reconciles count via coalesced GET, never adopts the response/event count directly. Mark all read uses `{ all: true }`; disabled only while pending or exact zero (`unreadCount === 0 && unreadCountComplete === true`), remains enabled for incomplete zero; applies returned `through` to items with `createdAt <= through` monotonically (never newer items), invalidates count, and reconciles via GET; failure schedules reconciliation/refetch without fabricated decrement and announces. Repeated/out-of-order read events are idempotent and never unread rows; `unreadCount === null` cannot enable strict-zero disabling.
- Target navigation: mention/reply -> `/chat/:roomId?message=:messageId` (push); friend_request -> `/friends?tab=incoming` while pending else `/friends` (normalize existing tabs); group_added -> `/chat/:roomId`; missed_call -> `/chat/:roomId` (DM only, never call UI).
- Entry points: desktop rail utility link with bell + authorized badge beside Settings (active state on `/activity`); below `lg` 44 px bell links in Chat header actions and Sidebar header; own-Profile utility row below `lg` beside Settings; labels distinguish "unread activity" from conversation unread and friend requests; never render final incomplete-zero numeric badge/dot.
- Four-locale copy authored in the same change; no raw server prose; plural/interpolation keys for names/counts.

**Tests:** Route privacy/lazy/canonical query normalization; page states/filter/load-more/live buffer/mark-one/mark-all/failure/empty/target nav; row semantics/single-link/unread hidden text/44 px; read events/responses out of order/concurrent apply row read state monotonically (through cutoff, ids) without writing provider count; `activity:new` during list/filter change merges/dedupes with count token invalidation; badge in rail/chat/sidebar/profile with exact/lower-bound/incomplete-zero/loading and distinct labels; bottom nav remains 5 items/no sixth item; own-profile row shown only for self below `lg`; i18n parity/non-empty/interpolation in all four locales; no new route/nav token regression.

**Validation commands:**

```text
npm --prefix client exec -- tsc -b --pretty false
npm --prefix client test -- src/__tests__/pages/ActivityPage.test.tsx src/__tests__/features/activity src/__tests__/components src/__tests__/i18n/locales.test.ts
npm --prefix client run lint
```

**Acceptance criteria:** `/activity` works in all states/filters/pagination/live/read flows; entry points exist on all required surfaces per approved D7 with separate, truthful badges and no sixth bottom-nav item; four-locale copy complete; component/a11y tests green.

**Out of scope:** Deep-link query/anchored context changes in Chat, hosting config changes, E2E hardening, WS5 Quick Switcher/shortcut/Sidebar keycap removal, server changes.

**Dependencies:** Stage 1 green. D7 is APPROVED; D5/D8 remain pending (neither gates Stage 2 code).

---

### Stage 3 - Anchored message deep links and context-window history

**Objective:** Make `/chat/:roomId?message=:messageId` reliably open, highlight and focus older or recent authorized messages without regressing latest pagination, receipts or room fallback.

**Scope:** `ChatPage` query/route integration, `ChatWindow` anchored mode/context fetch/highlight/Jump-to-latest/send-exit, `MessageList` scroll/focus handling as needed; client context service method; unit/integration tests. No server changes (endpoint exists).

**Expected files/components:**
- `client/src/pages/ChatPage.tsx` (read/validate/clear `message`, non-active room selection, pass target into `ChatWindow`, clear query on room change).
- `client/src/components/Chat/ChatWindow.tsx` (latest-first target check, context fetch, anchored state, older pagination in anchored mode, Jump to latest, send-exit, 404 fallback toast, caching rules).
- `client/src/components/Chat/MessageList.tsx`/`MessageBubble.tsx` only as needed for target scroll/focus/highlight under virtualization/reduced motion.
- Context service method (e.g. in `client/src/services/message.ts` or `client/src/services/activity.ts` per repo convention) returning `MessageContextPayload`.
- Tests for deep-link parsing/rendering/anchored behavior.

**Preserved contracts:** `GET /api/messages/:roomId` latest behavior, `before`/`beforeId` pagination, `read_messages` receipts and WS3 read-on-open (no extra activation reads), `RoomsProvider` state/navigation recovery, WS2 context authorization/visibility and `MessageContextPayload`. No new API/query contract.

**Details:**
- Parse `message` from `useSearchParams`; validate ObjectId; remove invalid with `replace`; selecting another room inside Chat clears stale `message`; no replace loops or `navigate(-1)` fallback.
- Valid target for active room: load latest first using existing latest flow; if target present in latest, highlight/focus without context request. If missing, call context endpoint; success enters anchored mode with the returned ascending bounded window (at most 25 older + target + at most 25 newer), highlight/focus and reduced-motion-aware scroll. Anchored mode keeps existing older pagination via `before`/`beforeId` when `hasMoreOlder`; it has no forward pagination, and any newer-side state is informational only (bounded context window) with `Jump to latest` as the exit, never a "load newer" control. Context 404 opens room latest + localized "Message no longer available" toast; other errors follow existing localized error pattern without blocking latest.
- Non-active deep-link URL selects the room first (respecting archived/membership recovery); if the room is unavailable/removed, existing recovery applies with no dangling query.
- Jump to latest clears `?message=` with `replace` and reloads normal latest mode; send success exits anchored mode to latest; Back returns source (push from Activity; Chat-internal selection keeps existing replace). Cache keys/windows must not mix anchored context with latest page or leak across rooms.
- Highlight/focus: reuse existing highlight style; visible focus and accessible announcement as appropriate; explicit target index/scroll in virtualized `MessageList` when the row is not currently rendered; respect `prefers-reduced-motion`.

**Tests:** Valid/invalid/missing query parsing and replace clearing; non-active URL selects room; target-in-latest highlights without context call; older target calls context and enters anchored mode with highlight/focus; anchored older pagination; no forward pagination control or misleading newer-message indicator; Jump to latest clears query/reloads latest; send exits anchored; context 404 fallback toast+latest; context other error non-blocking; switching rooms clears query; Back returns source; no extra read-on-open/read receipt regression; virtualization scroll/highlight and reduced-motion; cache isolation between anchored/latest and rooms.

**Validation commands:**

```text
npm --prefix client exec -- tsc -b --pretty false
npm --prefix client test -- src/__tests__/pages/ChatPage.test.tsx src/__tests__/components/Chat src/__tests__/components/MessageList.test.tsx
npm --prefix client run lint
```

**Acceptance criteria:** All five item targets navigate correctly; message deep links resolve recent/older/404/invalid cases; latest pagination/receipts/read-on-open/removal recovery unchanged; no server edits; accessible highlight/focus and no replace loops; cache cannot leak anchored windows into latest mode or other rooms.

**Out of scope:** Activity page/nav/hosting, new message APIs, call UI/history, WS5 Quick Switcher trigger into deep links, server authorization/context changes.

**Dependencies:** Stage 0 green (WS2 context exists); independent of Stage 1/2 files and may run in parallel after Stage 0; integrated with Stage 2 target navigation before Stage 5 verification.

---

### Stage 4 - Hosting SPA fallback, `noindex` and guard fixtures for `/activity`

**Objective:** Ensure direct loads of `/activity` are served the SPA shell with private noindex headers on both supported hosting configurations, with no public/prerender capture or soft-404 regression.

**Scope:** Static hosting config and guard/verification tests only; no application runtime behavior beyond `/activity` redirect/header coverage.

**Expected files/components:**
- `client/netlify.toml`: `/activity` -> `/app.html` 200 rewrite + `X-Robots-Tag = "noindex, nofollow"` matching existing private-route pattern; ensure ordering/force behavior fits existing rules.
- `client/nginx.conf`: add `activity` to `$robots_tag` map regex and SPA `location` regex; preserve public static precedence and real 404s.
- `client/scripts/verify-seo.mjs`: add `/activity` private route fixtures (including query string normalization if appropriate), keep public/unknown checks.
- `client/src/__tests__/hostingConfig.test.ts`: assert `/activity` fallback/header in Netlify and nginx, no catch-all/public capture regression, verify-seo fixture reference; extend existing test expectations without weakening them.
- Documentation note if any command/checklist requires update (only this plan/checklists, no production code).

**Preserved contracts:** Existing public prerendered routes, existing private route rewrites/headers, real 404 for unknown URLs, no `/activity` public/sitemap/prerender entry, no locale-prefixed `/activity`.

**Details:** Add exact `/activity` route (query strings do not require a separate Netlify rule); choose whether a `/activity/*` wildcard is unnecessary because the app has no nested Activity route (do not add speculative routes); mirror existing header placement in `netlify.toml`; keep nginx regex anchored/ordered consistently; add `"/activity"` and optionally `"/activity?filter=unread"` to `PRIVATE_ROUTES`; verify the built `app.html` shell/prerender scripts do not need a new prerender page.

**Tests:** `hostingConfig.test.ts` updated assertions (Netlify rewrite 200 `/app.html`, Netlify noindex header, nginx map+SPA location, targeted/no catch-all, verify-seo lists `/activity`); run existing SEO/prerender-related unit tests; if a local static/preview server is available, run `verify:seo` against built output and record result; if unavailable, record the explicit limitation (never claim hosted verification).

**Validation commands:**

```text
npm --prefix client exec -- tsc -b --pretty false
npm --prefix client test -- src/__tests__/hostingConfig.test.ts
npm --prefix client run build
npm --prefix client run verify:seo
```

(For `verify:seo`, use the repository's documented local/dist setup when available; if the environment lacks the required server/preview, report the limitation explicitly.)

**Acceptance criteria:** `/activity` resolves to the SPA with `noindex` on Netlify and nginx configs; unknown URLs still real 404; no public/prerender capture; config guard tests pass; local/static verification status reported honestly (hosted runtime verification remains a release/deploy check if unavailable).

**Out of scope:** Application page/provider/deep-link code, server/API, production deploy, DNS/Netlify/nginx runtime changes outside repository config.

**Dependencies:** Stage 2 route `/activity` exists (for consistency of route fixtures); can be prepared alongside Stages 1-3 after Stage 0, but verify against final route set before Stage 5.

---

### Stage 5 - E2E, accessibility, localization, responsiveness, regression and G4 gate evidence

**Objective:** Prove WS4 end-to-end across real accounts/tabs/viewports, close accessibility/i18n/responsive gaps and produce honest G4 gate evidence (including the Option B release note and WS5 go/no-go decision input).

**Scope:** Playwright WS4 spec/additions using existing seeded `e2eServer.ts` and `client/e2e/helpers.ts`; targeted unit/a11y/responsive/i18n test hardening; full validation run; final diff review; gate checklist; no new dependency/test runner.

**Expected files/components:**
- New `client/e2e/specs/phase4-activity.spec.ts` (or additive WS4 spec consistent with repo naming) covering `E2E-ACT-1`..`E2E-ACT-7` plus touchpoints from `E2E-CONV-6`, `E2E-A11Y-1`/`E2E-RESP-1` relevant to Activity/deep links; reuse existing helpers, add minimal WS4 helpers only.
- Targeted test updates under `client/src/__tests__/` for a11y/touch/theme/locale/responsive gaps discovered in implementation (no coverage removal).
- Locale parity tests including `activity.json` in all four locales.
- Any corrected docs/checklists limited to Phase 4 design docs (not application source).

**Preserved contracts:** All prior WS1/WS2/WS3 tests/behaviors; no skips/flaky retry masking; no credentials/secrets in specs/logs; no new dependency/config outside planned hosting files.

**Details:**
- E2E scenarios (two isolated contexts, seeded accounts, stubbed browser Notification/sound where deterministic assertions need spies; real push/OS remains manual):
  - `E2E-ACT-1` mention/reply live on `/activity`, click marks read and navigates to `/chat/:roomId?message=...`; older target uses context/highlight; Back returns Activity; no duplicate item/count.
  - `E2E-ACT-2` multi-tab Activity read sync (`/activity` + `/chat` tabs), one/all read updates read styling via `activity:read` and badge/count via authoritative reconciliation (no double decrement/false confirmation under concurrent tab actions); other user's counts unaffected.
  - `E2E-ACT-3` friend request pending/resolved targets; connected-callee caller cancel creates one missed_call audio item, opens DM only, no call UI; accepted/rejected calls create none.
  - `E2E-ACT-4` group_added + removal cleanup/hidden item and old URL recovery.
  - `E2E-ACT-5` offline/reconnect recovery via refetch, no duplicates.
  - `E2E-ACT-6` two-user isolation for list/read/count and blocked DM activity hidden.
  - `E2E-ACT-7` offline/no-socket cancel creates no missed_call/count; no call history/UI.
  - Regression: existing `phase4-conversation.spec.ts` (`E2E-CONV-1..10`), chat/read-receipt, touch-target/theme-contrast/i18n/hosting tests; include `E2E-CONV-6` read receipt behavior unchanged.
- Accessibility/responsive: keyboard-only filters/mark-all/row activation/menu-free Activity flow, visible focus/focus return where dialogs used, semantic list/links/labels, unread state not color-only, polite live region, reduced motion; 1440/768/390 no overflow/overlap, 44 px targets, long French labels wrap, light/dark existing token contrast; own-profile entry below `lg`, rail entry at `>=lg`, no sixth bottom-nav cell.
- i18n: `activity.json` parity/interpolation/non-empty all four locales; no raw keys/English placeholders; localized timestamps/errors/toasts.
- Gate evidence: run full validation commands from repo root; record exact results/limitations; include executed evidence for Activity read concurrency/out-of-order/coalescing/stale/auth tests from Section 5.1; review diff for excluded WS5/server/other changes; produce Option B release note and D8/WS5 go/no-go recommendation input for owner at G4. If any gate item is red, do not start WS5; record blocker/owner-approved change.

**Tests:** E2E spec(s) above; unit/integration regression for prior suites including Activity read concurrency/out-of-order/coalescing/stale/auth cases; locale parity; hosting guard; existing touch/theme/i18n; verify no new skips/flaky retries.

**Validation commands:**

```text
npm --prefix server run build
npm --prefix server test
npm --prefix client exec -- tsc -b --pretty false
npm --prefix client run lint
npm --prefix client test
npm --prefix client run build
npm --prefix client run verify:seo
npm --prefix client run test:e2e
```

(Report any command not executable in the environment honestly with the reason, including hosted-only verification limitations.)

**Acceptance criteria:** All WS4 unit/integration/E2E and existing affected suites pass with no new skips/flaky masking; Activity read concurrency/order evidence executed (no unprovable confirmation, stale never confirmed, no artificial +/-); a11y/i18n/responsive verified; hosting checks and honest limitations recorded; final diff focused on WS4; G4 checklist completed with executed evidence; no WS5 work started; Option B release note/decision input recorded.

**Out of scope:** Implementing WS5 Quick Switcher/shortcut/search fix/copy; server changes; production deployment/commit/push unless separately requested; changing approved decisions D1-D9 silently.

**Dependencies:** Stages 1-4 complete and green; D7 APPROVED for nav entries; D5/D8 resolved at their recorded points (deploy / G4); E2E infrastructure stable.

---

## 5. Test and Verification Matrix (Summary)

### 5.1 Automated unit/integration (Vitest/RTL)

| Area | Required coverage |
|---|---|
| Activity service | Exact paths/bodies for list/count/read and context; query params/filter/cursor; error shape mapping; shared type reuse. |
| Provider | Initial bounded count with exact/incomplete/zero and initial failure stale/no badge; sequence/auth/epoch guard discards stale GET responses; `activity:new` dedupe + coalesced REST reconciliation (never direct count increment; incomplete never becomes exact; duplicate no second refetch); list count token invalidation and accepted-token epoch advance; `activity:read`/POST responses never directly confirm count, update read state monotonically (`ids`/`through`) and trigger single-flight GET (one in-flight + at most one follow-up); out-of-order/reverse read events, old GET after newer snapshot, old POST response after newer snapshot, two-tab concurrent reads, mark-all vs mark-one, event during in-flight GET discarded + follow-up, coalescing; reconnect/online/focus/visibility coalesced refetch; reconciliation failure stays `stale` never `confirmed`; no artificial decrement/increment; no duplicate requests per rerender; auth switch/logout reset + delayed response/read-marker isolation; badge exact/`N+`/incomplete-zero/loading/stale + accessible labels; read failure no fake state; never present unprovable snapshot as confirmed. |
| Inbox page | Route privacy/lazy/query canonicalization; states skeleton/error/retry/empty-all/empty-unread/end; pagination cursor/load-more without focus loss; filter change reset/focus; live prepend at top vs buffered New activity with dedupe/merge during in-flight list/filter change; mark-one/mark-all optimistic row styling only, read-state via `ids`/`through`, provider-only count reconciliation, failure reconcile/announce; activation best-effort read then navigate; target matrix all five types; single-link rows/unread hidden text; row/time accessibility. |
| Navigation | Rail utility link/active state/badge; Chat header & Sidebar bell below/above breakpoints; own-Profile utility below `lg`; badges distinct from conversation unread; 5 `NAV_ITEMS`/bottom-nav unchanged/no sixth item; 44 px targets. |
| Deep links | Query parsing/validation/replace clearing; non-active room selection; target-in-latest highlight without context call; older target context fetch/bounded anchored window/highlight/focus; anchored older pagination; no forward pagination control/indicator implying unloaded newer messages; Jump to latest clears query/reloads latest; send exits anchored; 404 fallback toast; other context error non-blocking; room switch clears query; Back returns source; cache isolation; virtualization scroll/focus; no extra read-on-open/receipt regression. |
| Hosting | Netlify `/activity` rewrite+noindex; nginx noindex map+SPA location; no catch-all/public capture; `verify-seo` private fixtures; existing private/public guards retained. |
| i18n/a11y | `activity.json` parity/interpolation/non-empty all four locales; target-size/contrast/token/reduced-motion/keyboard/focus/semantic label checks; no new tokens/deps/routes. |

### 5.2 Playwright E2E

Canonical `E2E-ACT-1`..`E2E-ACT-7` from Section 4 Stage 5 and parent plan Section 12.3; regression `E2E-CONV-1..10` (`client/e2e/specs/phase4-conversation.spec.ts`), plus relevant existing chat/navigation/touch/theme specs. Two isolated contexts, seeded `server/src/e2e/e2eServer.ts`, deterministic waits (no retry masking), stubs for OS Notification/sound only where needed; never commit manual credentials.

### 5.3 Manual/optional (not claimed automated)

- Visual review of light/dark Activity page/rows/badges at 1440/768/390 if not fully covered by automated contrast checks.
- Real browser/OS push and cross-device hosted deployment direct loads; local config simulation/verify-seo when infrastructure exists; hosted Netlify/nginx runtime verification if previews are unavailable must be reported as unverified rather than passed.
- Interactive smoke with supplied manual accounts only (credentials never written to repo/plan/logs).

### 5.4 Commands

Use repository scripts (no new scripts/dependencies required). Run from repo root; `verify:seo` requires local dist/preview setup per its script and may be environment-limited.

```text
npm --prefix server run build
npm --prefix server test
npm --prefix client exec -- tsc -b --pretty false
npm --prefix client run lint
npm --prefix client test
npm --prefix client run build
npm --prefix client run verify:seo
npm --prefix client run test:e2e
```

---

## 6. G4 Gate and Exit Criteria

WS4 is complete for G4 only when all items are true and supported by executed evidence (not planning claims):

- [ ] **Contracts frozen:** only WS1/WS2/WS3 contracts consumed; no server/shared-type edits; client normalization/badge/read helpers tested; WS2 context endpoint used as-is.
- [ ] **Provider:** single authenticated-shell `ActivityProvider`; sole Activity socket subscriber; exact/incomplete count+completeness state and `loading`/`confirmed`/`reconciling`/`stale`; stale-response sequence/auth/epoch guards; `activity:new` treated as incremental item + dedupe by `id` + coalesced REST reconciliation (no direct count increment, incomplete never promoted to exact); `activity:read`/POST responses treated as read-state + invalidation (never direct count confirmation); single-flight GET reconciliation (one in-flight + at most one pending follow-up) with safety-point epoch discard; list count token guard/epoch advance; reconnect/online/focus/visibility refetch; reconciliation failure never `confirmed`; badge exact vs `N+` vs no false incomplete-zero/loading badge; no duplicate initial requests.
- [ ] **Read concurrency/order:** required transitions verified without assuming server ordering: old `activity:read` after newer snapshot, old GET/POST read response after newer reconciliation, reverse-order events, two-tab concurrent reads, mark-all vs mark-one, event during GET discarded + one follow-up, failure stays `stale`, logout/user switch ignores late responses; read state monotonic; no artificial increments/decrements; no snapshot presented as confirmed when its validity cannot be proven; contract limitation documented (no server revision added).
- [ ] **Inbox:** `/activity` lazy private route + filter normalization; all states/filters/pagination/live buffering/mark-one/mark-all/activation best-effort read; target navigation for all five types; localization via `activity.json` in all four locales; accessible single-link rows/timestamps/unread state.
- [ ] **Navigation/IA:** approved D7 architecture implemented: desktop rail utility, Chat header/sidebar bell, own-Profile utility below `lg`; distinct labels/badges separate from messages and friend requests; five primary destinations and bottom nav preserved; no sixth bottom-nav cell.
- [ ] **Deep links:** `/chat/:roomId?message=...` validation/clearing/non-active selection/latest-first/bounded context anchored mode/highlight/focus/older-only pagination (no forward pagination or misleading forward indicators)/`Jump to latest`/send exits anchored/404 toast/Back/push semantics; existing latest pagination, read-on-open and read receipts unchanged.
- [ ] **Hosting:** `/activity` SPA fallback + noindex in Netlify and nginx; guard tests and `verify-seo` fixtures updated; no public/prerender capture or soft-404 regression; hosted/local verification status reported honestly.
- [ ] **Tests/E2E:** unit/integration matrix (including read concurrency/out-of-order/coalescing/stale/auth scenarios) and canonical `E2E-ACT-1..7` executed/passing; existing WS3/chat/read-receipt/hosting/touch/theme/i18n regressions green; no new skips/flaky retry masking.
- [ ] **Repository checks:** Section 5.4 commands executed and reported honestly; any environment/hosted limitation explicitly stated (never claimed as passed).
- [ ] **Final diff:** focused on WS4 files/configs; no new dependencies/tokens/routes except `/activity`; no secrets/credentials; no WS5 work started; no unrelated refactors.
- [ ] **Release decision input:** Option B shippable release note prepared; D8/WS5 go/no-go recommendation and any deferred-fallback requirement recorded for the owner. If WS5 is deferred, the honest shortcut/copy fallback is a separate recorded change (not silently included in WS4).

**Gate consequence:** If any item is red, do not start WS5 unless the owner explicitly accepts a recorded scope/decision change; fix or revert the failing item first.

---

## 7. Risks and Decisions

### 7.1 Confirmed facts (verified in repository at baseline `2907bce`)

1. WS2 Activity backend (model, service, routes, validation, five hooks, narrow missed-call classification, cleanup, Pino logging) and `GET /api/messages/:roomId/context` are implemented and covered by server tests; contracts exist in `shared/types.ts`.
2. WS3 client conversation state/reconciliation, sections/archive/menu, read-on-open, and global `NotificationBridge` are integrated in the shell; `RoomsProvider`/NotificationBridge remain the state/notification foundation consumed by WS4.
3. No Activity client service/provider/page/route/namespace exists yet; hosting configs and `verify-seo`/`hostingConfig.test.ts` do not include `/activity`; `/activity` client work is genuinely greenfield on top of frozen contracts.
4. Navigation currently has 5 primary destinations plus Settings utility; `ProfileSidebar` renders the self Settings link with `lg:hidden`; there is no Activity bell/entry anywhere and bottom nav is a 5-column grid.
5. `ChatPage` does not read `?message=`; `ChatWindow` has `highlightMessageId`/`loadMore` and `MessageList` virtualizes rows. Deep links require careful integration rather than a rewrite of latest chat behavior.
6. E2E infrastructure (single worker, seeded `e2eServer.ts`, `client/e2e/helpers.ts`, `phase4-conversation.spec.ts`) exists and can host WS4 specs without new dependencies.

### 7.2 Risks requiring implementation safeguards

| Risk | Safeguard / verification |
|---|---|
| Incomplete Activity count rendered as exact or false unread dot on incomplete zero. | Single badge helper used by every surface; tests for exact/complete, `N+` incomplete >0, no badge/dot incomplete 0; never merge with conversation unread. |
| Duplicate count requests or stale response overwrite after user/filter change/logout. | Provider owns count with request sequence + auth generation + invalidation epoch; page/list has its own sequence guard; tests with deferred promises/resolve order and auth switch. |
| Mark-one read failure blocks navigation or fabricates read state. | Optimistic local row only, best-effort POST, navigate in same gesture, toast on failure; response/event is read-state + invalidation only, count reconciled by coalesced GET, never fabricated decrement; tests. |
| Deep-link integration regresses latest pagination, read-on-open, receipts or virtualization scroll. | Isolate anchored mode/cache keys; latest-first check before context call; target-in-latest no context; Jump to latest/send exit; regression tests for WS3 read activation/receipts and pagination; virtualization focus/scroll tests under reduced motion. |
| Replace loops or stale `?message=` after room switches/removal. | Validate/normalize with replace once; clear query on internal room selection/Jump to latest; no `navigate(-1)` fallback; tests plus removal recovery. |
| Context 403/404 leaks reasons or traps user. | Generic localized "Message no longer available" toast + open room latest; non-blocking other error handling; authorization stays server-side. |
| Activity row nested interactive controls or hover-only/keyboard barriers. | Whole row single link, no nested buttons; 44 px targets; keyboard/focus/labels/live region; automated a11y/touch/E2E checks. |
| Live `activity:new` duplication or missed/capped counts painted wrong. | Dedupe by `id`; treat `activity:new` as item-only and reconcile count via coalesced authoritative REST, never direct +1 or incomplete-to-exact; apply authoritative GET/list snapshots atomically; buffer away from top; reconnect/top refetch; tests for duplicate/out-of-order/capped payloads. |
| Out-of-order `activity:read`/POST response or concurrent tabs overwrite a newer count or fabricate a decrement/increment. | Never apply count/completeness from read payloads; read state (`ids`/`through`) monotonic; invalidate epoch + single-flight GET with at most one pending follow-up; discard auth/sequence/epoch-stale responses; failure `stale` never `confirmed`; tests for reverse events, old response after newer snapshot, two tabs, mark-all vs mark-one, event during GET, logout pending. |
| Confirmed count temporarily lags a concurrent device because contracts have no ordering revision. | Documented limitation (Section 3.2.3): every observed invalidation triggers coalesced GET; reconnect/online/focus/visibility/manual retry and list token checks converge; stronger revision/watermark deferred as separate decision; tests assert unprovable snapshots are never confirmed. |
| Mute/archive/read coupling creeps into Activity UI. | Render Activity regardless of mute/archive; conversation read never alters Activity read and vice versa; no notification preference changes; regression tests. |
| Hosting `/activity` missing one platform or breaking public/404 behavior. | Update Netlify + nginx + `hostingConfig.test.ts` + `verify-seo` fixtures; targeted rules only, no catch-all; run local/static verification and report hosted limitations honestly. |
| Shared-file conflicts with WS5 or unrelated regressions in shell/Chat/Sidebar/profile. | WS4 only adds utility entries/route/deep-link hooks; keep `NAV_ITEMS`/bottom nav unchanged; no WS5 shortcut keycap/listener changes; minimal file ownership; run full client regressions. |
| Four-locale copy gaps or long-label overflow. | Author all four `activity.json` in same change; parity/interpolation tests; French long-copy responsive checks at 390/768. |
| E2E flakiness masks real regressions (as seen in prior runs with timing-sensitive assertions). | Deterministic waits on real state/events, fixed test data, run individual failing spec isolated to distinguish flakes from regressions before recording evidence; never report a pass without executed output. |

### 7.3 Owner decisions and approvals

1. **D7 - Activity IA: APPROVED (2027-01-01).** Activity is a secondary utility destination: desktop rail utility; bell in the Chat header/sidebar; utility in own Profile below `lg`; Activity badges separate from conversation messages and friend-request badges; bottom navigation keeps exactly the five primary destinations with no sixth item. Approval of D7 is a plan decision only and does not authorize starting implementation. Changing this architecture later requires touch/contrast/Phase 3 IA review and plan/test updates.
2. **D8 + WS5 go/no-go at G4 (owner decision at the WS4 gate, still pending):** approve the reduced Quick Switcher scope (`D8`) and approve/capacity WS5 after WS4 checks are green, or defer WS5 and apply the documented honest shortcut/copy fallback as a separate recorded change before shipping Option B. WS4 implementation itself does not need this answer before starting, only at the gate.
3. **D5 production-deploy privacy confirmation (deploy-time, still pending; not a WS4 code blocker):** confirm the 90-day Activity retention/TTL and best-effort/no-export policy with the owner/privacy before production deployment of the Activity surface.

No other owner decision is reopened: D1 (Option A staged), D2 (five-type taxonomy), D3 (mute semantics), D4 (narrow observable-offer missed call), D6 (archive/read consistency semantics), D7 (approved above), and D9 (best-effort Activity + bounded count + Pino logging) are resolved/approved and preserved as-is.

### 7.4 Contract limitation and future evolution

Current Activity contracts provide no server monotonic revision/sequence/watermark for read snapshots; WS4 therefore guarantees only the conservative client behavior and consistency boundary documented in Sections 3.2.2-3.2.3 (monotonic read state, GET-confirmed counts under auth/sequence/epoch guards, coalesced reconciliation, stale-never-confirmed, bounded count completeness), not immediate linearizable cross-device count. A stronger guarantee (per-user monotonic revision, global read-mutation sequence, read watermark, or equivalent) would require a separate technical decision and backend/contract change outside WS4; WS4 must not add payload fields, endpoints, or events for it.

---

## 8. File Ownership and Merge Discipline

- WS4 owns `client/src/services/activity.ts`, `client/src/providers/ActivityProvider.tsx`, `client/src/contexts/ActivityContext.ts`, `client/src/features/activity/*`, `client/src/pages/ActivityPage.tsx`, `client/src/i18n/locales/*/activity.json`, hosting configs/`verify-seo.mjs`/`hostingConfig.test.ts`, and WS4 tests/E2E spec.
- Minimal additive edits in shared client files: `client/src/App.tsx` (`/activity` route), `client/src/layouts/AppLayout.tsx` (`ActivityProvider` mount), `client/src/components/Navigation/{navigation.ts,AppRail.tsx}`, `Sidebar`/`ChatHeader`/own-profile utility entries, `ChatPage`/`ChatWindow`/`MessageList` deep-link integration, `i18n/index.ts` and locale registration.
- Do not rewrite `RoomsProvider`, `NotificationBridge` event ownership, `useConversationReadOnOpen`, server/API/contracts, or WS5-owned Quick Switcher/shortcut/search files.
- Merge order remains WS1 -> (WS2 || WS3) -> WS4 -> WS5; WS4 consumes frozen contracts and stops/reports if a missing or conflicting contract is discovered instead of forking contracts.

---

**Readiness verdict:** `WS4 PLAN DOCUMENTARILY REVISED (INCLUDING ACTIVITY READ CONCURRENCY/ORDERING RULES) - D7 APPROVED; D5 PENDING FOR DEPLOY; D8 PENDING FOR G4; READY FOR DOCUMENTARY RE-AUDIT ONLY - NOT YET AUTHORIZED FOR IMPLEMENTATION`
