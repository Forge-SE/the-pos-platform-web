# Caching and the road to local-first (web)

Status: review and proposal, November 2026. The API side is in
`the-pos-platform-core/docs/caching-and-consistency.md`.

**Goal.** A till should open instantly from what it already has on the device,
then refresh in the background. It should keep selling when the connection
drops. Later, a sync engine will make this the normal mode. Until then, every
cache we add must not weaken the guarantees on orders, payments, shifts, cash
counts and stock.

**Rule of thumb.** Reads are local first and revalidate in the background
(stale-while-revalidate). Writes are idempotent and go through the server. Money
is decided by the server only.

## 1. What is cached today

| #   | Layer                          | What                                                                                                                                   | Where                                            | TTL / invalidation                                                                              | Consistency                                                                 | Offline                                                                   |
| --- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 1   | Apollo `InMemoryCache`         | Every query result, normalized by `__typename:id`                                                                                      | Tab memory                                       | Lost on reload. No `typePolicies`. Updated by mutation responses, `subscribeToMore`, refetches. | Last write wins per entity; no version check                                | Empty after reload                                                        |
| 2   | Fetch policies                 | Default `cache-first`; 17 `network-only`, 6 `cache-and-network`, 1 `no-cache`                                                          | Per query                                        | n/a                                                                                             | Mixed, not chosen by data class                                             | n/a                                                                       |
| 3   | Polling (`src/lib/polling.ts`) | `FALLBACK` 120 s, `STATUS` 60 s, `WATCHED` 30 s                                                                                        | Per query                                        | Skipped when the tab is hidden or offline                                                       | Eventually fresh                                                            | No polls                                                                  |
| 4   | Subscriptions (`graphql-ws`)   | `orderCreated`, `orderStatusChanged`, `notificationRaised`                                                                             | Socket → cache via `updateQuery`                 | Events sent while the socket is down are lost. On reconnect, the 5 `LIVE_QUERIES` refetch.      | At most once; no sequence numbers; whole order replaced                     | None                                                                      |
| 5   | Persisted queries (APQ)        | SHA-256 of the query text                                                                                                              | Client sends the hash; the server keeps the text | Server memory, per process                                                                      | n/a (query text only)                                                       | n/a                                                                       |
| 6   | Menu snapshot                  | Last `CounterMenu` result                                                                                                              | `localStorage` `pos.menu-cache:<restaurantId>`   | Overwritten on every menu fetch; no expiry                                                      | Stale until the next fetch                                                  | Used to sell offline                                                      |
| 7   | Offline order outbox           | Cash orders made offline, with `idempotencyKey` and `paymentKey`                                                                       | `localStorage` `pos.offline-queue`               | Drained one at a time when back online; `queued`, `waiting`, `conflict`                         | Server replays on the same key and hash; payload mismatch → `SYNC_CONFLICT` | Cash only; MoMo, transfer and discount codes are blocked                  |
| 8   | Device id                      | Random UUID                                                                                                                            | `localStorage` `pos.device-id`                   | Never                                                                                           | n/a                                                                         | Yes                                                                       |
| 9   | Auth tokens                    | Access and refresh tokens                                                                                                              | `sessionStorage` (per tab)                       | Cleared on sign-out or tab close                                                                | n/a                                                                         | **Lost when the PWA is closed**, so an offline reopen cannot queue orders |
| 10  | Preferences                    | Theme, language, station alarm                                                                                                         | `localStorage`                                   | Never                                                                                           | n/a                                                                         | Yes                                                                       |
| 11  | Service worker (Workbox)       | App shell precache (`js,css,html,ico,png,svg,woff2`); `/assets/*` `CacheFirst` (120 entries, 60 days); `navigateFallback: /index.html` | Cache Storage                                    | `autoUpdate` + `skipWaiting` + `clientsClaim`                                                   | Code only; GraphQL is never cached (correct)                                | App opens offline; menu photos (Cloudinary) are not cached                |
| 12  | HTTP                           | `/assets/*` `max-age=31536000, immutable` (Vercel)                                                                                     | Browser cache                                    | Hashed names                                                                                    | n/a                                                                         | Yes                                                                       |

### Risks found

1. **Fresh idempotency key on every tap (fixed in this PR).** The counter, shift
   open and shift close made a new key each time they were submitted. If a
   response was lost, a retry created a second order or payment, and a shift
   close failed with "Shift is already closed". These now reuse the key while
   the input is unchanged (`src/lib/retry-key.ts`). This was the pattern
   already used by the MoMo retry panel.
2. **Menu waited for the network (fixed in this PR).** The snapshot was shown
   only while offline, so every online reload showed a skeleton. It is now
   drawn first and replaced when the fetch lands. It is also now stored per
   restaurant, so a shared device never shows another restaurant's dishes.
3. **Sign-out keeps the Apollo cache.** The next person on the same tab can see
   the previous user's cached results, which matters now that permissions are
   per user. The ops console already calls `clearStore()`; the restaurant
   sign-out should do the same.
4. **Subscription merges ignore `version`.** The normalized cache keeps
   whichever copy of `Order:<id>` arrived last. An old refetch result that
   lands after a newer event can move a ticket back a status.
5. **Offline orders are priced on the device.** The queued cash payment uses
   the amount the till computed from the cached menu. The server reprices at
   sync time, so the payment can be over or under the order total.
6. **The outbox is fragile.** `localStorage` is synchronous and limited to
   about 5 MB. Two tabs can drain it at once. Errors are classified by
   matching message text, not `extensions.code`. Any unknown error stops the
   whole queue (head-of-line blocking).
7. **No offline session.** Tokens are tab-scoped, so a till that is closed and
   reopened offline has nobody signed in.

## 2. Data by consistency need

| Class                                   | Data                                                                                                                                     | Read policy                                                                                                           | Offline writes                                                                                                 | Authority                                                           |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| **A. Reference** (may be stale)         | Menu, categories, modifiers, availability, staff list, restaurant profile and settings, tax profiles, floor/tables                       | Persisted. Render from cache, revalidate in the background (`cache-and-network`). Refresh when told it changed.       | No (edits need a connection)                                                                                   | Server; the client copy is a preview                                |
| **B. Operational** (must converge)      | Orders and tickets, kitchen queue, order status, notifications, customer lookup, stock _movements_                                       | Persisted. Cache first, then subscription events, then a delta refetch on reconnect. Merge by `version`.              | Yes, through the outbox with idempotency keys (and `expectedVersion` where the API accepts it)                 | Server orders them; the client keeps the highest version            |
| **C. Money and ledger** (authoritative) | Payments, MoMo attempts, refunds, shift open/close, cash counts and variance, payouts, billing, discount-code redemption, stock _levels_ | `network-only` for anything a decision is based on. May show a cached value labelled "as of", never use it to decide. | Only offline **cash** sales, through the outbox, reconciled by the server. Everything else needs a connection. | **Server only**                                                     |
| **D. Session and security**             | Tokens, role, permissions, suspension                                                                                                    | Never trusted from cache. Permissions in the cache only hide or show UI.                                              | n/a                                                                                                            | **Server only**, checked on every request, including outbox replays |
| **E. Reports**                          | Analytics, performance, shift reports                                                                                                    | `cache-and-network`, may persist with an "as of" time                                                                 | n/a                                                                                                            | Server                                                              |

## 3. Recommendations

Each item says what it sets up for the sync engine. Items marked ⚠ touch
class C or D.

### R1. Local-first reads by default (your request)

- Make `cache-and-network` with `nextFetchPolicy: "cache-first"` the default
  `watchQuery` policy. Every screen then draws instantly from the cache and
  refreshes in the background. Polls and subscription events keep it fresh.
- Opt class C queries out with `network-only`: payments, shift close checklist,
  cash counts, refunds and stock levels before an adjustment.
- Keep the counter rule that checkout waits for the live pricing estimate while
  online. The cached menu is a preview, not a price.

### R2. A durable local store

- **Phase 1:** persist the Apollo cache to IndexedDB (for example `idb-keyval`
  and a small hand-written persister, because `apollo3-cache-persist` targets
  Apollo Client 3). Write a debounced `cache.extract()`, restore it before the
  first render, and:
  - scope it by `restaurantId` and `userId`;
  - stamp it with a schema version and drop it when that changes;
  - persist only class A, B and E types. Class C and D are never written to
    disk.
- **Phase 2 (sync engine):** the engine owns IndexedDB object stores
  (`entities`, `outbox`, `meta` holding the change-feed cursor). Apollo reads
  from them through `typePolicies` or a local link. The phase 1 rules (scope,
  version, allowlist) carry over unchanged.
- Move the menu snapshot and the outbox from `localStorage` into the same
  database.

### R3. A general write outbox

- One record per write: `{ idempotencyKey, operation, variables, dependsOn,
restaurantId, userId, deviceId, createdAt, attempts, status, lastError }`.
  The key is the record id, so a replay is always the same request.
- Drain under `navigator.locks.request("pos-outbox")`, so only one tab drains.
- Classify errors by `extensions.code` and a reason code from the API
  (`IDEMPOTENCY_MISMATCH`, `VERSION_CONFLICT`, `SHIFT_NOT_OPEN`), not by text.
- Park a failing item and continue with items that do not depend on it.
  `dependsOn` links a payment to its order.
- Operations allowed offline: `createOrder` with a cash `recordPayment`, kitchen
  status bumps (once the API takes `expectedVersion`), and inventory movements.
  Never offline ⚠: MoMo and other electronic payments, refunds, shift close,
  discount codes, payouts and settings.
- ⚠ Offline cash amounts are a claim; the server's total decides. See the API
  doc, A4.

### R4. Invalidation and subscription events

- Add `typePolicies.Order` with a `merge` that keeps the incoming fields only
  when `incoming.version >= existing.version`. Do the same for any type that has
  a version (recipes, stock items).
- Write subscription payloads into the normalized cache (they already carry
  `id` and `version`). Keep `updateQuery` only to add or remove ids from lists.
- On reconnect, replace "refetch the 5 live queries" with one delta query from a
  cursor (API doc, A1). This becomes the sync engine's pull.
- Prefer updating the cache from mutation responses over `refetchQueries`.
- Clear the cache and its persisted copy on sign-out (risk 3).

### R5. Service worker

- Keep GraphQL out of the service-worker caches. Data caching belongs in the
  app's store, where it is scoped per user.
- Add `StaleWhileRevalidate` for menu photos (Cloudinary host, about 200
  entries, 30 days), so the offline menu has pictures.
- Replace `skipWaiting` with a prompt, or apply updates only when no sale is
  open. Once there is a persisted store, a mid-shift swap can load new code
  over an old cache; the store's schema version (R2) guards that.
- Background Sync is not available on iOS Safari. Keep draining on `online`,
  on focus and on a timer.

### R6. Offline session ⚠ (needs your decision)

To reopen offline, the till must remember who may sell. Options:

1. Keep the refresh token in IndexedDB on installed tills only.
2. Use a device session: the last profiles and a salted PIN verifier, stored
   locally and unlocked offline.

Either way the server re-checks the user and their permissions when the outbox
replays. This changes the security model, so it should be your call.

## 4. Stays server-authoritative

These are never decided on the device. The device may show them, cache them
and queue requests for them, but never treat a local copy as final:

- order totals, tax and discounts;
- payment status, MoMo status, refunds;
- shift open/close and cash variance;
- stock levels;
- permissions and suspension;
- ticket numbers.

## 5. Order of work

1. ✅ Stable retry keys and the instant menu (this PR).
2. R4 version-aware merge and clear-on-sign-out. Small and safe.
3. R1 default fetch policy, with class C opted out.
4. API A1 change feed and A3 error codes.
5. R2 phase 1 persistence and the R3 outbox in IndexedDB.
6. R5 service-worker changes, then the R6 decision.
7. The sync engine replaces phase 1.
