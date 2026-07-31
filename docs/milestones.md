# Milestone Checklist

Tracks progress against the spec (README §34).

## Milestone 0 — Repository foundation ✅ (in progress)

- [x] Initialize pnpm + Turborepo monorepo
- [x] Shared strict TypeScript config
- [x] Linting (ESLint) and formatting (Prettier)
- [x] Typed environment validation (`@app/config`)
- [x] Typed feature-flag service (`@app/config`)
- [x] Unified domain model (`@app/domain`) — venue, instrument, order intent, adapter, errors
- [x] Decimal-safe money utilities
- [x] Mock venue adapter + registry + contract suite (`@app/venue-core`)
- [x] Database package + Prisma foundation schema (`@app/database`)
- [x] App skeletons with health endpoints (api, worker, discord-bot, telegram-bot, web)
- [x] CI workflow (build, typecheck, lint, test, schema validation, secret scan)
- [ ] Railway deploy of health-only services (manual, post-push)

**Acceptance:** all apps build · CI passes · Railway can deploy health-only services.

## Milestone 1 — Identity and integrations ✅ (in progress)

- [x] `@app/auth` package: services + ports + Prisma adapters + in-memory fakes
- [x] Wallet nonce signing (public address only; viem verify; single-use nonce; rotation)
- [x] Sessions (opaque token, peppered-hash storage, httpOnly SameSite=strict cookie)
- [x] Discord link code (`/link CODE` → API internal endpoint → identity link)
- [x] Telegram link token (`/start TOKEN` → API internal endpoint → identity link)
- [x] API routes: `/auth/wallet/{nonce,verify}`, `/auth/session`, `/auth/logout`,
      `/integrations/{discord,telegram}/link-token`, `/internal/integrations/complete`
- [x] Security: Origin-based CSRF check, service-secret internal auth, audit logging, log redaction
- [x] Web `/login` (browser-wallet nonce→sign→verify) — first pass
- [ ] Magic-link login (deferred; wallet-first per product decision)
- [ ] wagmi/WalletConnect polish (currently EIP-1193 `window.ethereum`)

**Acceptance:** one user connects web, Discord, Telegram, and a public wallet ·
no private key enters the system. Verified via HTTP end-to-end test
(`apps/api/src/auth.test.ts`) — wallet login + Discord link, private key never sent.

## Milestone 2 — Live Polymarket data ✅ (in progress)

- [x] `@app/venue-polymarket` adapter (Gamma catalog + CLOB order book)
- [x] Market search / detail / order book with defensive Zod mappers
- [x] WebSocket market stream (`ReconnectingStream`: backoff+jitter, heartbeat, resubscribe)
- [x] Short-TTL in-process cache (`MemoryTtlCache`, single-flight) — never persisted to PostgreSQL
- [x] Builder attribution config carried on the adapter (Builders Program fee earning; applied at order prep in M5–6)
- [x] Watchlists — DB-backed CRUD + `market_reference` upsert (store port + in-memory + Prisma)
- [x] API: `GET /markets`, `/markets/:venue/:id`, `/markets/:venue/:id/order-book` with freshness
      envelope (sourceVenue, sourceTimestamp, receivedAt, cacheAgeMs); watchlist CRUD routes
- [x] Venue registry wires the real adapter behind `FEATURE_POLYMARKET_MARKETS` (mock otherwise)

**Acceptance:** prices/order books originate from live venue APIs · PostgreSQL has no live-price
columns · stream reconnects after interruption (unit-proven in `stream.test.ts`).

**Follow-ups:** exact Gamma/CLOB/WS field shapes pinned against live docs at integration time
(`docs/integration-versions.md`); optional worker-side stream supervision for shared subscriptions.

## Milestone 3 — Alerts ✅ (in progress)

- [x] `@app/alert-engine` — deterministic evaluation (price/spread/volume/liquidity/status),
      cooldowns, cross-restart dedup via a persisted unique `dedupeKey`; ports + in-memory fakes + Prisma adapters
- [x] Prisma: `alert_trigger` (unique dedupeKey), `notification_delivery` (outbox); alerts
      denormalize venue/market for stream-index lookup
- [x] Alert CRUD API: `GET/POST/PATCH/DELETE /alerts`, `POST /alerts/:id/test`
- [x] Notification feed API (WEB channel): `GET /notifications`, `POST /notifications/:id/read`, `/read-all`
- [x] Worker alert runtime: subscribes to venue stream for markets with active alerts → engine
- [x] Delivery routing to web/discord/telegram (outbox); WEB delivered in-app immediately

**Acceptance:** a live threshold triggers **once** · a worker restart does not cause duplicate
alerts — both unit-proven in `engine.test.ts` (dedupe survives a new engine instance).

**Follow-ups:** Discord/Telegram outbox rows (status PENDING) need a bot delivery step to push DMs
(requires bot tokens); web notifications UI. Position/order alerts arrive with M4 streams.

## Milestone 4 — Portfolio and journal ✅ (in progress)

- [x] Address-based Polymarket portfolio via public Data API (`getPortfolio`) — live, never persisted
- [x] `@app/analytics` — deterministic, decimal-safe: realized P&L, win rate, avg winner/loser,
      profit factor, largest win/loss, streaks, max drawdown, holding times, ROI; grouping (by tag/venue/entry-range)
- [x] Prisma: `TradeJournal` model (user trade history; decimal-as-string; execution values historical)
- [x] Venue accounts CRUD (`/venue-accounts`) — non-secret identity only
- [x] Portfolio API: `GET /portfolio` (aggregated, per-account isolation), `/positions`, `/orders`
- [x] Journal API: `GET /journal`, `/trades`, `GET/PATCH /journal/:id` (tags/notes), `/journal/tags`
- [x] Analytics API: `/analytics/summary`, `/by-tag`, `/by-venue`, `/by-entry-range`
- [x] Stores follow the port + in-memory + Prisma pattern (DB-free tests)

**Acceptance:** the user sees a unified portfolio aggregated from live venue APIs, with **no live
market prices stored in PostgreSQL** — trade history and analytics come from user records only.

**Follow-ups:** open orders + trade receipts populate on live execution (M6); by-category analytics
once category is captured on the market reference.

## Milestone 5 — Non-custodial order flow ✅ (in progress)

- [x] `@app/signing` — `OrderFlowService` over ports (drafts/tokens/idempotency/receipts/audit/
      accounts/liveMarket/adapters); in-memory fakes + Prisma adapters
- [x] Deterministic prediction calculator (shares, max loss, payout, profit) — decimal-safe
- [x] Draft lifecycle (DRAFT→AWAITING_REVIEW→AWAITING_SIGNATURE→SUBMITTING→SUBMITTED/…)
- [x] Secure single-use 5-min confirmation token (hash-only, bound to user/draft/source); edit invalidates it
- [x] Confirmation load re-fetches live price; price move beyond threshold forces re-review
- [x] Signature verification via adapter (mock); server never signs with a user key
- [x] Idempotency: same key + same content submits once; different content rejected
- [x] Prisma: `order_draft`, `secure_action_token`, `idempotency_record`, `order_receipt`; audit trail
- [x] API web routes (`/order-drafts` CRUD + review + create-signing-request + submit-signed +
      by-token + cancel-request) and internal bot-initiation route
- [x] Bots: discord `/buy` and telegram `/buy` create a draft and return a secure confirm URL
- [x] Web `/trade/confirm/[token]` — review, wallet `personal_sign`, submit

**Acceptance:** Discord and Telegram can **initiate**; only a website wallet signature can
**authorize**; no server-held key is used; duplicate clicks submit once — all unit/HTTP-proven.
Runs on the mock adapter (no live execution until M6).

## Milestone 6 — Polymarket live execution ✅ (in progress)

- [x] Real CLOB order construction (`order-builder.ts`): EIP-712 `Order` struct per the builder docs
      (salt/maker/signer/tokenId/makerAmount/takerAmount/side/signatureType/timestamp/metadata/builder)
- [x] **Builder attribution**: the `builder` bytes32 field is embedded before signing so volume is
      credited to the platform (Builders Program fee earning) — [[polymarket-builder-attribution]]
- [x] `prepareOrder` returns EIP-712 typed data (JSON-safe) for the browser wallet; decimal-safe amounts (6dp)
- [x] `verifySignedOrder`: viem `verifyTypedData` recovers to signer **and** asserts the builder field
      is intact (fee protection) — server never signs with a user key
- [x] `submitSignedOrder`: `POST /order` with L2 HMAC auth headers (`POLY_*`); `cancelOrder`, `getOrderStatus`
- [x] CLOB L2 auth (`l2-auth.ts`): `HMAC-SHA256(base64Decode(secret), ts+METHOD+path+body)`, urlsafe base64
- [x] Gated by `tradingEnabled = FEATURE_POLYMARKET_TRADING && FEATURE_LIVE_TRADING` (kill switch)
- [x] Threat model documented (`docs/threat-model.md`)

**Acceptance (pre-beta):** trade receipt matches venue · user retains wallet custody · no withdrawal
capability · builder attribution attached. Verified with viem sign/verify round-trips + a fake CLOB.

**Requires before live beta:** real builder + CLOB credentials, official-SDK cross-check of amount
decimals / neg-risk domain / signatureType, security review, allowlisted beta. Order/fill
reconciliation is address-based (public data API) under CLIENT_ONLY — a follow-up.

## Milestone 7 — Risk and challenge mode ✅ (in progress)

- [x] `@app/risk-engine` — deterministic pre-trade checks (max order, allocation %, market/category
      exposure, leverage, stop-loss-for-perps, daily loss $/%; spread/liquidity warnings) →
      ALLOW/WARN/BLOCK; `blockOnViolation` governs block vs warn
- [x] Risk validator wired into the order flow's `PreTradeValidator` (runs at review + signing);
      a violating order is BLOCKed with 403 (unit + HTTP proven)
- [x] `@app/challenge-engine` — consistency (best-day/total-positive), safe-size calculator
      (projected consistency/daily-loss/drawdown, max size under budget), challenge summary/status
- [x] Prisma: `user_risk_policy`, `challenge_account`, **versioned** `challenge_rule_set`, `challenge_daily_stat`
- [x] API: `GET/PUT /risk/policy`; challenges CRUD + `PATCH` (creates a new rule version) +
      `/calculate-safe-size` + `/summary`
- [x] All formulas covered by **boundary** unit tests (at-limit = allow, just-over = block/fail)

**Acceptance:** boundary tests pass · rule changes are versioned (`PATCH` bumps `version`, history kept).

## Milestone 8 — Perps and Funding adapters
