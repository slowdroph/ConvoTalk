# Phase 4 WS4 - Activity Client, Anchored Deep Links and Hosting Configuration Plan

**Status:** Planning revised after documentary review (2027-01-01); WS4 not implemented; D7 **APPROVED**; documentary re-audit required before any implementation authorization
**Date:** 2027-01-01
**Parent specification:** [`docs/design/PHASE-4-PLAN.md`](./PHASE-4-PLAN.md) (Revision 3, canonical)
**Prior workstreams:** WS1 at `09b6657`; WS2 at `a357c69` and context visibility correction `0cea5aa`; WS3 through `2907bce`
**Verified implementation baseline:** `2907bce34733ed754a6e7c1395f2cfa5fb06f8ca` (WS1/WS2/WS3 committed; working tree clean)
**Scope:** Client only plus static hosting configuration - `ActivityProvider`, `/activity` inbox page and entry points, anchored message deep links using the WS2 context endpoint, and `/activity` SPA fallback/noindex in both hosting configs
**Owner decision status:** D7 **APPROVED** (2027-01-01): Activity is a secondary utility destination with the approved desktop rail, Chat header/sidebar bell, own-Profile below `lg`, separate badges, and unchanged five primary bottom-nav destinations. Approval of D7 does not authorize implementation. D5 remains pending as a deploy-time owner/privacy confirmation. D8 remains pending for decision at the WS4 gate (G4).

---

## 1. Purpose, Preserved Decisions and Exclusions

### 1.1 Outcome

WS4 completes the user-facing Activity Inbox on top of the frozen WS1/WS2/WS3 contracts and makes Activity targets and older messages reachable through authorized deep links.

1. Consume the committed WS2 Activity REST/socket contracts and context endpoint without changing `shared/types.ts`, server code, or WS1/WS2 payloads.
2. Add one authenticated-shell `ActivityProvider` that is the sole socket subscriber for Activity events and the sole owner of authoritative unread count + completeness through REST/read snapshots, treats `activity:new` as an incremental item event (not a count snapshot) that triggers coalesced REST reconciliation, applies request sequence guards, refetches on reconnect/online/focus/visibility, and resets on auth user change.
3. Add the lazy authenticated `/activity` route with `?filter=unread`, all/unread filters, paginated list, live buffering, mark-one/mark-all read behavior, states, and localized copy in all four locales; define the Provider-to-Page event/context interface explicitly (Section 3.2.1).
4. Add Activity entry points following approved D7 without changing the five primary navigation destinations or adding a sixth bottom-nav cell: desktop rail utility, Chat header/sidebar bell, own-Profile utility below `lg`, with a badge separate from conversation messages and friend requests and honest exact-vs-lower-bound display.
5. Add `/chat/:roomId?message=:messageId` handling: latest page first, bounded context-window fallback and anchored history mode, highlight/focus, older-only pagination (no forward pagination), Jump to latest, send-exits-anchored, query validation/clearing, 404 fallback toast and push/back semantics.
6. Add `/activity` to Netlify and nginx SPA fallback + `noindex` rules, and extend `hostingConfig.test.ts` and `verify-seo.mjs` private-route fixtures without creating a public/prerender route.
7. Add unit/integration tests and Playwright coverage for the canonical `E2E-ACT-*` scenarios plus accessibility, localization, responsive and regression coverage.

### 1.2 Preserved decisions and constraints

- **WS2 contracts are authoritative and frozen:** `ActivityType`, `ActivityTargetPayload`, `ActivityItemPayload`, `ActivityUnreadCountPayload`, `ActivityPagePayload`, `ActivityReadPayload`, `MessageContextPayload`, `activity:new`/`activity:read`, `GET /api/activity`, `GET /api/activity/unread-count`, `POST /api/activity/read`, and `GET /api/messages/:roomId/context`. No server or `shared/types.ts` changes in WS4; a missing contract is reported as a focused WS1/WS2 follow-up.
- **Actual event/response payload semantics (verified in source):**
  - `activity:new` emits only a hydrated `ActivityItemPayload` (`shared/types.ts`): `id`, `type`, `createdAt`, `readAt`, `actor`, `room`, optional `preview`/`callType`, and `target`. It contains **no** `unreadCount`, `unreadCountComplete`, sequence, or watermark; it must not be treated as an authoritative unread-count snapshot.
  - `activity:read` emits `ActivityReadPayload`: `unreadCount`, `unreadCountComplete`, optional `ids` (actually updated IDs), and optional `through` (server timestamp for `{ all: true }`). It is a server-authoritative count/completeness snapshot at read completion.
  - `GET /api/activity` returns `ActivityPagePayload` (`items`, `nextCursor`, `unreadCount`, `unreadCountComplete`); `GET /api/activity/unread-count` returns `ActivityUnreadCountPayload`; `POST /api/activity/read` returns `ActivityReadPayload` and the controller emits the same contract as `activity:read` to the recipient's sockets.
  - `activity:new` is emitted only after a newly created Activity row with successful authorization/hydration; duplicates are suppressed server-side, but the client still deduplicates by `id` against socket re-delivery/races and never invents fields or events.
- **Activity is recipient-owned, reference-only and best-effort:** the server owns authorization/hydration, read-time visibility and retention. The client renders only authorized payloads, never invents previews/content, and never claims persisted read state before a successful response/event.
- **No transactions/outbox/workers:** reconnect/refetch recovers missed socket events only; failed Activity writes are a documented server-side limitation.
- **Mute vs Activity:** room mute suppresses interruptive notification channels only; Activity items and counts are never suppressed by mute/archive. Conversation read never changes Activity read, and Activity read never changes conversation unread.
- **Archived conversations do not auto-unarchive:** Activity deep links to a room follow existing Chat membership/archived rules; WS4 does not add auto-unarchive or open archived rooms automatically.
- **Read-on-open and read receipts remain intact:** WS3's `POST /rooms/:id/read` activation flow and `ChatWindow`'s debounced `read_messages` path are not changed by WS4; deep-link loading does not create extra activation reads.
- **Deep links respect authorization:** context endpoint 403/404, removed items and unavailable targets produce the defined fallback without exposing hidden content or reasons.
- **No new dependencies, design tokens, notification preferences, routes other than `/activity`, or sixth bottom-nav item.**
- **No client-side silent truncation of unread counts:** `unreadCountComplete: false` is always rendered as a lower bound (`N+` when `N > 0`, no numeric badge/unread dot when `N === 0`).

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
| Activity server events | Verified in `shared/types.ts` and `server/src/services/activity.ts`: `activity:new` emits only hydrated `ActivityItemPayload` (no count/completeness/sequence); `emitActivityRead`/controller emit `ActivityReadPayload` (`unreadCount`, `unreadCountComplete`, optional `ids`/`through`); `activity:new` is emitted only after a newly created, authorized/hydrated row (`recordAndEmitActivity`), `markActivityReadForUser` recomputes count after updates. Events are user-targeted; source hooks exist for all five types; narrow `missed_call` is server-classified. | Provider treats `activity:new` as an incremental item event + REST reconciliation trigger, never as a count snapshot; `activity:read`/read responses are authoritative count snapshots; page does not call `socket.on`; client dedupes by Activity `id` and does not recreate taxonomy. |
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
- `client/src/providers/ActivityProvider.tsx` + `client/src/contexts/ActivityContext.ts` (or existing context pattern): shell-level count/completeness state, initial bounded count fetch, request sequence guard, auth-scope reset, `activity:new`/`activity:read` subscriptions, reconnect/online/focus/visibility refetch, and mutation/helpers used by the page.
- `client/src/pages/ActivityPage.tsx`: lazy page under `PrivateRoute`/`AppLayout`.

### 3.2 Provider vs page ownership and explicit interface (avoid duplicate subscriptions/requests)

**Ownership invariant:** `ActivityProvider` is the only component that subscribes to `activity:new`/`activity:read` and the only writer of global `unreadCount`/`unreadCountComplete`. `ActivityPage` owns visible items, cursor, active filter, list request generations, live buffering, and row-local optimistic read styling; it consumes provider events through one explicit subscription API and never calls `socket.on` for Activity events or writes count state directly.

- **Provider owns:** `unreadCount`, `unreadCountComplete`, count status (`loading`/`confirmed`/`reconciling`/`stale`), request sequence/count epoch, auth scope reset, the single Activity socket subscriptions, coalesced count reconciliation, reconnect/online/visibility/focus refetch, and `markActivityRead`/`markAllActivityRead` mutations. It exposes the subscription/refresh helpers through context. No screen triggers a duplicate initial count request.
- **Page owns:** the item page(s), pagination cursor, active filter, filter-local generation/request sequence, loading/error/empty states, live buffer for events while scrolled away or between filter flips, and row-local optimistic styling. It reads item read state from list responses and provider `read` events; it passes count fields from list responses to the provider through the token API below.
- **Badge contract:** `unreadCountComplete === true` -> exact count (compact display allowed, accessible label exact); `false` and `unreadCount > 0` -> `N+` with accessible "at least N unread activity items"; `false` and `unreadCount === 0` -> no numeric badge and no unread dot. Conversation unread and friend-request badges remain separate and never merged.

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
    unreadCount: number;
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

1. **Receiving new items:** Provider registers exactly one `socket.on("activity:new", handler)` and one `socket.on("activity:read", handler)` per authenticated socket session using stable handler refs. After validating/deduping, the handler fans out `{ kind: "item", item }` or `{ kind: "read", payload }` to all current `subscribe` listeners in registration order. The page subscribes once in an effect and unsubscribes its returned cleanup; it receives no replay of events emitted before subscription.
2. **Deduplication:** Provider keeps an auth-scoped bounded seen-ID set for `activity:new`; duplicate socket deliveries with the same `item.id` are ignored (no second fan-out and no second count reconciliation trigger). The page independently dedupes list merges by Activity ID against REST response items, current items, and its live buffer, so REST/socket overlap cannot duplicate rows. Provider deduping is the only mechanism that prevents duplicate count reconciliation triggers.
3. **No duplicate listeners:** Only the provider owns Activity socket listeners. Page mount/unmount/navigation and Provider/Page re-renders do not add socket listeners; `subscribe` is an in-memory fan-out subscription only. Provider socket handlers use refs so changing context callbacks does not re-subscribe. Cleanup occurs on auth change/provider unmount. There are never two independent Activity subscriptions or two writers of the same count.
4. **Events during an in-flight list request:** Page records a generation for filter/user changes and a request sequence per list/load-more request. Provider events always push into the page's `liveBuffer` keyed by `item.id` (and page `read` events update buffered/current items) regardless of in-flight requests. On a current-generation first-page response, page merges response items with `liveBuffer` items by ID (response fields authoritative for a duplicate ID; newer buffered items prepended), sorts consistently, clears merged buffer entries, and applies top/buffer behavior. On an older-page response it appends older IDs and preserves newer buffered items without moving scroll. A stale-generation response is discarded; buffered events matching the active filter are retained. Because the list response count fields are forwarded through the provider token below, an event received while the request is in flight invalidates that count snapshot.
5. **Events during filter change:** On All/Unread transition, page increments its filter generation, discards old-generation responses, resets visible items/cursor and buffer, and fetches the first page for the new filter while its provider subscription stays active. Events received after the switch are evaluated against the new filter (All keeps items; Unread keeps only `readAt === null` items; `read` events remove/read-style matching unread-buffer items). Events received before the switch are not replayed into the new filter: they were persisted before emission and, if still matching, are returned by the new first-page REST request. No response from the previous filter can overwrite the new list.
6. **Page unmount:** The page unsubscribes its listener and discards list/cursor/buffer state. Provider remains mounted, keeps its single socket listeners and authoritative count state current, and does not queue events for unmounted pages. Remounting creates one new subscription and fetches the list from REST; persisted events missed while unmounted appear in that response. No listener leak or duplicate subscription occurs across route navigation.
7. **Provider-exclusive count updates:** Badges and page headers read `unreadCount`/`unreadCountComplete` from provider context only. Page row activation may optimistically style that row read locally and calls `markActivityRead({ ids: [id] })`; only the provider applies the authoritative HTTP response or `activity:read` to global count. `markAllActivityRead()` is likewise provider-owned. Page list responses pass count fields to `applyListCountSnapshot(token, snapshot)` where `token` is captured immediately before the list request; provider accepts it only if no unique `activity:new`, read payload, mutation, or newer snapshot changed the count epoch since capture, and otherwise returns `false` and schedules a coalesced count reconciliation. Page never computes or adds to count, and failed read mutations never cause a fabricated count decrement/increment.

#### 3.2.2 `activity:new` and authoritative unread-count reconciliation (deterministic algorithm)

Verified payload evidence: `activity:new` carries only `ActivityItemPayload` (no count/completeness/sequence/watermark); `activity:read` and `POST /activity/read` carry the server-computed `ActivityReadPayload` (`ids` or `through` plus count/completeness); `GET /api/activity` and `GET /api/activity/unread-count` carry authoritative count/completeness snapshots. There is sufficient information to render the item live and dedupe it, but not to prove from a socket event alone whether the last authoritative count snapshot already included that row (HTTP and socket delivery can interleave, and an incomplete count cannot become exact by adding an event). Therefore the client uses a **conservative reconciliation strategy**: `activity:new` never directly increments or decrements count/completeness.

Deterministic rules:

1. **Authoritative snapshots only change count:** `{ unreadCount, unreadCountComplete }` and `countStatus` change only from full server snapshots (`GET /activity`, `GET /activity/unread-count`, `POST /activity/read`, `activity:read`). Every application sets both count fields atomically from the same payload; no event or client calculation synthesizes count/completeness.
2. **Unique `activity:new` handling:** If the provider's auth-scoped seen-ID set already contains `item.id`, ignore the event completely (no fan-out, no refetch). Otherwise record the ID, fan out `{ kind: "item", item }` to current subscribers, and schedule a coalesced authoritative `GET /api/activity/unread-count` reconciliation (at most one request in flight plus one pending follow-up; multiple events during a request collapse into one follow-up). The live item may appear in the list immediately, but the badge/count updates only when the authoritative response applies. If a unique event's `readAt !== null`, it is still deduped/fanned out if subscribers exist, and reconciliation is safe but not required to alter count; the same algorithm applies conservatively.
3. **No incomplete-to-exact promotion:** Because events never mutate completeness, an `unreadCountComplete: false` state stays incomplete until an authoritative snapshot explicitly returns `true`; the UI keeps rendering `${unreadCount}+` (or no badge/dot at zero) throughout. An exact state also remains unconfirmed (`reconciling`) from the time a unique event is received until the response arrives.
4. **REST list overlap:** `applyListCountSnapshot(token, snapshot)` applies only when the token still equals the provider's current count epoch. A unique `activity:new`, read payload/mutation, auth change, or newer applied snapshot bumps the epoch, so a list response computed before/during that event cannot overwrite newer state; provider returns `false` and schedules coalesced count reconciliation. List items still merge normally on the page.
5. **Read snapshot overlap and out-of-order:** `activity:read` and `POST /activity/read` responses are authoritative read-time snapshots; apply their count/completeness atomically, fan out read events to the page, and invalidate older in-flight list/count requests via sequence/epoch. If a read payload arrives while a local read mutation is in flight, or multiple read payloads arrive before confirmation (no server revision exists on these payloads), provider sets `countStatus: "reconciling"` and schedules one coalesced `GET /api/activity/unread-count` convergence request; only the newest request sequence result becomes confirmed. Thus concurrent tabs/read operations converge to server truth rather than adding/subtracting snapshots.
6. **Out-of-order/uncertain events and reconnect:** Request sequence numbers + auth generation guard `GET /activity/unread-count` and list snapshots; stale responses after user change/logout or newer sequence are ignored. Any event received while unable to establish count freshness, any stale token, reconnect/online/focus/visibility, or auth-scoped state reset triggers a coalesced authoritative count reconciliation before state is marked confirmed. No missed socket event is assumed replayed; server refetch is authoritative for missed events only (not failed server writes).
7. **Reconciliation failure:** A failed `/activity/unread-count` sets `countStatus: "stale"` (never `"confirmed"`), retains only the last confirmed snapshot as explicitly stale, does not apply any optimistic +1/-1, does not announce a new confirmed count, and surfaces a non-blocking retry/error affordance on `/activity`; badge surfaces never present the stale state as newly reconciled. The next reconnect/online/focus/visibility/manual retry/timer trigger retries. No fabricated state is persisted.
8. **Badge and list count display:** The single badge helper receives only provider state: complete exact -> exact count (compact visual display allowed, accessible label exact); incomplete `> 0` -> `N+` with accessible "at least N unread activity items"; incomplete `0` -> no numeric badge and no unread dot; `loading` -> no fabricated count; `stale` -> last confirmed snapshot rendered with stale/retry semantics, never as a newly incremented count. Conversation unread and friend-request badges remain separate and are never merged.
9. **Local-increment eligibility (audit note; not used by the chosen strategy):** The rule that only a new, unread, not-already-counted Activity may raise the count is enforced by never applying client-local deltas: only a server snapshot changes the number, and that snapshot already excludes read, duplicate, unauthorized, expired, and already-counted rows. If a future design ever proposed a local optimistic increment, it would be allowed only when the item ID is unseen, `readAt === null`, the ID is absent from the current list snapshot, count status is complete+confirmed, and no event/reconciliation/request epoch changed since capture; otherwise it must skip the increment and reconcile through authoritative REST. This plan does not authorize such local increments.

Transition examples (authoritative inputs only):

| Starting state | Input | State before refetch | After authoritative result | Notes |
|---|---|---|---|---|
| `{ unreadCount: 5, complete: true, confirmed }` | Unique `activity:new` id A (`readAt: null`) | `{ 5, true, reconciling }`; item A shown live | `GET /unread-count` -> `{ 6, true, confirmed }` | One coalesced refetch; duplicate event A ignored (no second refetch/fan-out). |
| `{ 500, false, confirmed }` | Unique `activity:new` id B | `{ 500, false, reconciling }`; never `501`/exact | `GET /unread-count` -> `{ 500, false, confirmed }` or `{ 500, true, confirmed }` | Completeness only from server; `${count}+` / no false zero dot preserved. |
| `{ 5, true, confirmed }` | List request starts (token T); unique event A arrives; list returns `{ 5, true }` | `{ 5, true, reconciling }`; list items merge A | `applyListCountSnapshot(T)` returns `false`; coalesced refetch -> final server count | Prevents list response from double-counting/overwriting event; page still shows A. |
| `{ 5, true, confirmed }` | `activity:new` A then duplicate `activity:new` A | First schedules one refetch; duplicate ignored | Server snapshot applies once | No duplicate count/fan-out/request. |
| `{ 5, true, confirmed }` | `activity:read`/read response `{ 4, true }` | `{ 4, true, confirmed }` (or `reconciling` if overlap) | Convergence refetch if overlap; otherwise snapshot remains | Read payload is authoritative snapshot, not additive. |
| `{ 5, true, confirmed }` | Unique event A; reconciliation fails | `{ 5, true, stale }` (no `6`) | Retry/reconnect -> server snapshot | Failure is never presented as confirmed or incremented. |
| Auth user U1 state | Logout/login U2 or delayed U1 response | U2 state reset/loading; late U1 discarded | U2 snapshot only | Auth generation blocks cross-user count/seen-ID leakage. |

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

**Details:** Verify branch/HEAD/clean tree and that `/activity` client pieces remain absent (so no hidden partial WS4); confirm `ActivityProvider` mount position under `RoomsProvider`/socket auth and how `useAuth` resets state; confirm message context response shape (25 older + target + up to 25 newer) and current virtualized `MessageList` scroll behavior; confirm D7 APPROVED and D5/D8 pending statuses; lock the test/evidence matrix (Section 5) and command list.

**Tests:** None added; optionally record baseline targeted suites (hosting config, i18n locale parity, relevant Chat/nav/provider tests) for starting evidence.

**Validation commands:**

```text
git status --short
git rev-parse HEAD
npm --prefix client exec -- tsc -b --pretty false
npm --prefix client test -- src/__tests__/hostingConfig.test.ts src/__tests__/i18n/locales.test.ts
```

**Acceptance criteria:** Clean baseline recorded; consumed contracts/shapes verified against code; provider/page ownership and deep-link termination rules documented; D7 APPROVED and D5/D8 pending statuses recorded; no production files changed.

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
- Initial bounded count fetch with request sequence guard and auth scope reset; ignore stale responses after user change/logout/refetch sequence.
- Subscribe once to `activity:new` and `activity:read` with stable listeners/refs (no re-subscribe churn); dedupe `activity:new` items by `id`; treat `activity:new` as an incremental `ActivityItemPayload` only (never a count snapshot) and schedule coalesced authoritative `GET /api/activity/unread-count` reconciliation; apply `activity:read`/read responses as authoritative count+completeness snapshots. Implement the Section 3.2.1 context contract and Section 3.2.2 deterministic algorithm/epoch token rules.
- Coalesce refetch on reconnect/online/focus/visibility (shared with page rules); avoid duplicate count requests per screen; expose refresh/mutation/subscription helpers for the page.
- Badge helpers implement exact vs `N+` vs no numeric/dot on incomplete zero and accessible labels; never claim exact for `unreadCountComplete: false`; failed reconciliation marks `stale`, never `confirmed`.
- Best-effort read mutations via context (call service, apply server-returned count/completeness/ids, reconcile with socket events); failures remain truthful and surface errors to callers for localized toast.
- Cleanup listeners on unmount/auth change; no cross-user cache/state/seen-ID leak.

**Tests:** Service method paths/bodies/error shapes; initial count exact/incomplete/zero; sequence guard stale response discarded; `activity:new` dedupe + coalesced REST reconciliation (no direct count increment, incomplete never promoted to exact, duplicate event no second refetch); list count token invalidation; `activity:read` authoritative count/completeness/ids; reconnect/online/focus/visibility coalesced refetch; reconciliation failure stays stale; no duplicate requests on rerenders; auth switch/logout resets count/state and ignores delayed responses; badge exact/lower-bound/zero rendering and accessible labels; read failure no fabricated state.

**Validation commands:**

```text
npm --prefix client exec -- tsc -b --pretty false
npm --prefix client test -- src/__tests__/providers/ActivityProvider.test.tsx src/__tests__/features/activity src/__tests__/services/activity.test.ts
npm --prefix client run lint
```

**Acceptance criteria:** One provider mounted in authenticated shell; count/completeness always updated atomically from authoritative responses/`activity:read` snapshots (with `activity:new` reconciled via coalesced REST); stale/auth-switch races guarded; socket/reconnect behavior verified; badge contract tested; no server/shared/dependency changes.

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
- Live insertion: prepend deduped `activity:new` at top with polite announcement; away from top buffer and show "New activity"; activation prepends/scrolls/focuses. The item appears live; the global badge/count updates only from the provider's authoritative snapshot/coalesced reconciliation per Section 3.2.2 (no direct +1, no incomplete-to-exact promotion). Filter change resets items/cursor and preserves focus; reconnect/online at top refetches count+first page otherwise count+affordance; stale responses ignored after filter/user change.
- Read behavior: activation optimistically marks row read locally, best-effort `POST /activity/read { ids:[id] }`, navigates in the same gesture; failure toast does not block nav; reconcile via refetch. Mark all read uses `{ all: true }`, disabled only while pending or exact zero (`unreadCount === 0 && unreadCountComplete === true`), remains enabled for incomplete zero; captures through/count, reconciles response/socket, failure restores/refetches and announces.
- Target navigation: mention/reply -> `/chat/:roomId?message=:messageId` (push); friend_request -> `/friends?tab=incoming` while pending else `/friends` (normalize existing tabs); group_added -> `/chat/:roomId`; missed_call -> `/chat/:roomId` (DM only, never call UI).
- Entry points: desktop rail utility link with bell + authorized badge beside Settings (active state on `/activity`); below `lg` 44 px bell links in Chat header actions and Sidebar header; own-Profile utility row below `lg` beside Settings; labels distinguish "unread activity" from conversation unread and friend requests; never render final incomplete-zero numeric badge/dot.
- Four-locale copy authored in the same change; no raw server prose; plural/interpolation keys for names/counts.

**Tests:** Route privacy/lazy/canonical query normalization; page states/filter/load-more/live buffer/mark-one/mark-all/failure/empty/target nav; row semantics/single-link/unread hidden text/44 px; badge in rail/chat/sidebar/profile with exact/lower-bound/incomplete-zero and distinct labels; bottom nav remains 5 items/no sixth item; own-profile row shown only for self below `lg`; i18n parity/non-empty/interpolation in all four locales; no new route/nav token regression.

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
  - `E2E-ACT-2` multi-tab Activity read sync (`/activity` + `/chat` tab), one/all read updates badge/read styling via `activity:read`; other user's counts unaffected.
  - `E2E-ACT-3` friend request pending/resolved targets; connected-callee caller cancel creates one missed_call audio item, opens DM only, no call UI; accepted/rejected calls create none.
  - `E2E-ACT-4` group_added + removal cleanup/hidden item and old URL recovery.
  - `E2E-ACT-5` offline/reconnect recovery via refetch, no duplicates.
  - `E2E-ACT-6` two-user isolation for list/read/count and blocked DM activity hidden.
  - `E2E-ACT-7` offline/no-socket cancel creates no missed_call/count; no call history/UI.
  - Regression: existing `phase4-conversation.spec.ts` (`E2E-CONV-1..10`), chat/read-receipt, touch-target/theme-contrast/i18n/hosting tests; include `E2E-CONV-6` read receipt behavior unchanged.
- Accessibility/responsive: keyboard-only filters/mark-all/row activation/menu-free Activity flow, visible focus/focus return where dialogs used, semantic list/links/labels, unread state not color-only, polite live region, reduced motion; 1440/768/390 no overflow/overlap, 44 px targets, long French labels wrap, light/dark existing token contrast; own-profile entry below `lg`, rail entry at `>=lg`, no sixth bottom-nav cell.
- i18n: `activity.json` parity/interpolation/non-empty all four locales; no raw keys/English placeholders; localized timestamps/errors/toasts.
- Gate evidence: run full validation commands from repo root; record exact results/limitations; review diff for excluded WS5/server/other changes; produce Option B release note and D8/WS5 go/no-go recommendation input for owner at G4. If any gate item is red, do not start WS5; record blocker/owner-approved change.

**Tests:** E2E spec(s) above; unit/integration regression for prior suites; locale parity; hosting guard; existing touch/theme/i18n; verify no new skips/flaky retries.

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

**Acceptance criteria:** All WS4 unit/integration/E2E and existing affected suites pass with no new skips/flaky masking; a11y/i18n/responsive verified; hosting checks and honest limitations recorded; final diff focused on WS4; G4 checklist completed with executed evidence; no WS5 work started; Option B release note/decision input recorded.

**Out of scope:** Implementing WS5 Quick Switcher/shortcut/search fix/copy; server changes; production deployment/commit/push unless separately requested; changing approved decisions D1-D9 silently.

**Dependencies:** Stages 1-4 complete and green; D7 APPROVED for nav entries; D5/D8 resolved at their recorded points (deploy / G4); E2E infrastructure stable.

---

## 5. Test and Verification Matrix (Summary)

### 5.1 Automated unit/integration (Vitest/RTL)

| Area | Required coverage |
|---|---|
| Activity service | Exact paths/bodies for list/count/read and context; query params/filter/cursor; error shape mapping; shared type reuse. |
| Provider | Initial bounded count with exact/incomplete/zero; sequence guard discards stale responses; `activity:new` dedupe + coalesced REST reconciliation (never direct count increment; incomplete never becomes exact; duplicate no second refetch); list count token/epoch invalidation; `activity:read` authoritative count/completeness/ids; reconnect/online/focus/visibility coalesced refetch; reconciliation failure stays `stale`; no duplicate requests per rerender; auth switch/logout reset + delayed response isolation; badge exact/`N+`/incomplete-zero + accessible labels; read failure no fake state. |
| Inbox page | Route privacy/lazy/query canonicalization; states skeleton/error/retry/empty-all/empty-unread/end; pagination cursor/load-more without focus loss; filter change reset/focus; live prepend at top vs buffered New activity; mark-one/mark-all optimistic/reconcile/failure; activation best-effort read then navigate; target matrix all five types; single-link rows/unread hidden text; row/time accessibility. |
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
- [ ] **Provider:** single authenticated-shell `ActivityProvider`; sole Activity socket subscriber; exact/incomplete count+completeness state; stale-response sequence and auth reset; `activity:new` treated as incremental item + dedupe by `id` + coalesced REST reconciliation (no direct count increment, incomplete never promoted to exact, list/read token guards); `activity:read` authoritative; reconnect/online/focus/visibility refetch; reconciliation failure never `confirmed`; badge exact vs `N+` vs no false incomplete-zero badge; no duplicate initial requests.
- [ ] **Inbox:** `/activity` lazy private route + filter normalization; all states/filters/pagination/live buffering/mark-one/mark-all/activation best-effort read; target navigation for all five types; localization via `activity.json` in all four locales; accessible single-link rows/timestamps/unread state.
- [ ] **Navigation/IA:** approved D7 architecture implemented: desktop rail utility, Chat header/sidebar bell, own-Profile utility below `lg`; distinct labels/badges separate from messages and friend requests; five primary destinations and bottom nav preserved; no sixth bottom-nav cell.
- [ ] **Deep links:** `/chat/:roomId?message=...` validation/clearing/non-active selection/latest-first/bounded context anchored mode/highlight/focus/older-only pagination (no forward pagination or misleading forward indicators)/`Jump to latest`/send exits anchored/404 toast/Back/push semantics; existing latest pagination, read-on-open and read receipts unchanged.
- [ ] **Hosting:** `/activity` SPA fallback + noindex in Netlify and nginx; guard tests and `verify-seo` fixtures updated; no public/prerender capture or soft-404 regression; hosted/local verification status reported honestly.
- [ ] **Tests/E2E:** unit/integration matrix and canonical `E2E-ACT-1..7` executed/passing; existing WS3/chat/read-receipt/hosting/touch/theme/i18n regressions green; no new skips/flaky retry masking.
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
| Duplicate count requests or stale response overwrite after user/filter change/logout. | Provider owns count with request sequence + auth scope; page/list has its own sequence guard; tests with deferred promises/resolve order and auth switch. |
| Mark-one read failure blocks navigation or fabricates read state. | Optimistic local row only, best-effort POST, navigate in same gesture, toast on failure, reconcile by refetch/event; tests. |
| Deep-link integration regresses latest pagination, read-on-open, receipts or virtualization scroll. | Isolate anchored mode/cache keys; latest-first check before context call; target-in-latest no context; Jump to latest/send exit; regression tests for WS3 read activation/receipts and pagination; virtualization focus/scroll tests under reduced motion. |
| Replace loops or stale `?message=` after room switches/removal. | Validate/normalize with replace once; clear query on internal room selection/Jump to latest; no `navigate(-1)` fallback; tests plus removal recovery. |
| Context 403/404 leaks reasons or traps user. | Generic localized "Message no longer available" toast + open room latest; non-blocking other error handling; authorization stays server-side. |
| Activity row nested interactive controls or hover-only/keyboard barriers. | Whole row single link, no nested buttons; 44 px targets; keyboard/focus/labels/live region; automated a11y/touch/E2E checks. |
| Live `activity:new` duplication or missed/capped counts painted wrong. | Dedupe by `id`; treat `activity:new` as item-only and reconcile count via coalesced authoritative REST, never direct +1 or incomplete-to-exact; apply authoritative snapshots atomically; buffer away from top; reconnect/top refetch; tests for duplicate/out-of-order/capped payloads. |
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

---

## 8. File Ownership and Merge Discipline

- WS4 owns `client/src/services/activity.ts`, `client/src/providers/ActivityProvider.tsx`, `client/src/contexts/ActivityContext.ts`, `client/src/features/activity/*`, `client/src/pages/ActivityPage.tsx`, `client/src/i18n/locales/*/activity.json`, hosting configs/`verify-seo.mjs`/`hostingConfig.test.ts`, and WS4 tests/E2E spec.
- Minimal additive edits in shared client files: `client/src/App.tsx` (`/activity` route), `client/src/layouts/AppLayout.tsx` (`ActivityProvider` mount), `client/src/components/Navigation/{navigation.ts,AppRail.tsx}`, `Sidebar`/`ChatHeader`/own-profile utility entries, `ChatPage`/`ChatWindow`/`MessageList` deep-link integration, `i18n/index.ts` and locale registration.
- Do not rewrite `RoomsProvider`, `NotificationBridge` event ownership, `useConversationReadOnOpen`, server/API/contracts, or WS5-owned Quick Switcher/shortcut/search files.
- Merge order remains WS1 -> (WS2 || WS3) -> WS4 -> WS5; WS4 consumes frozen contracts and stops/reports if a missing or conflicting contract is discovered instead of forking contracts.

---

**Readiness verdict:** `WS4 PLAN DOCUMENTARILY REVISED - D7 APPROVED; D5 PENDING FOR DEPLOY; D8 PENDING FOR G4; READY FOR DOCUMENTARY RE-AUDIT ONLY - NOT YET AUTHORIZED FOR IMPLEMENTATION`
