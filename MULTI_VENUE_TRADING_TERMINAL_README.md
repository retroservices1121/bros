# Multi-Venue Prediction & Perpetual Trading Terminal

> A non-custodial trading terminal for Polymarket prediction markets, Polymarket Perps, Funding Predicts, and Funding Perpetuals, delivered through a web application, Discord bot, and Telegram bot.

## 1. Project Status

This repository is an implementation specification for Claude Code.

The first production release must prioritize:

1. Polymarket market discovery and portfolio views.
2. Polymarket prediction-market order preparation and non-custodial execution.
3. Website, Discord, and Telegram access to the same user account.
4. Real-time alerts and watchlists.
5. Deterministic portfolio and risk analytics.
6. A venue-adapter architecture for later Polymarket Perps, Funding Predicts, and Funding Perpetuals integrations.
7. No custody of user funds.
8. No storage of private keys, seed phrases, or wallet-export material.
9. No persistence of fast-changing market prices, order books, candles, or ticker snapshots in PostgreSQL.

Do not implement market making.

---

## 2. Product Vision

Build a multi-platform trading terminal for two broad audiences:

### Standard traders

Users trading their own funds on Polymarket or supported perpetual venues.

They need:

- Better market discovery.
- Advanced order entry.
- Portfolio tracking.
- Watchlists.
- Price, liquidity, spread, and volume alerts.
- Partial exits.
- Laddered entries.
- Risk and exposure analytics.
- Trade journaling.
- Discord and Telegram access.
- A unified view across venues.

### Funded-account traders

Users trading through Funding Predicts or Funding Perpetuals challenge accounts.

They need everything above plus:

- Profit-target progress.
- Daily consistency calculations.
- Drawdown tracking.
- Daily-loss tracking.
- Trading-day countdowns.
- Rule-based safe-size calculations.
- Challenge warnings before an order is submitted.

Funding features are a mode within the terminal, not the identity of the entire product.

---

## 3. Non-Negotiable Architecture Rules

### 3.1 No custody

The platform must never:

- Receive user deposits.
- Hold user balances.
- Control withdrawal addresses.
- Withdraw funds.
- Bridge funds on behalf of users.
- Store seed phrases.
- Store private keys.
- Ask users to paste private keys.
- Ask users to upload wallet backup files.
- sign blockchain transactions with a server-held user key.

Funds remain in the user-controlled wallet or venue account.

### 3.2 No stale market database

PostgreSQL must not be used as a market-data warehouse.

Do not persist:

- Current market prices.
- Best bid or ask.
- Order-book levels.
- Candles.
- Intraday price movement.
- Live volume counters.
- Funding rates.
- Mark prices.
- Index prices.
- Liquidation prices calculated from live venue data.
- “Trending” scores derived from live market data.
- Complete copies of venue market catalogs.

Market data must be fetched live from venue APIs or streams.

The database may retain stable references and user-owned records, such as:

- Venue identifiers.
- Market IDs referenced by a watchlist, alert, order, or journal entry.
- Human-readable market names captured at execution time.
- User-created tags and notes.
- Trade and order receipts.
- Alert definitions.
- Notification delivery records.
- Challenge configuration.
- Audit events.

Any market value stored as part of an immutable trade receipt must be clearly named as a historical execution value, such as `execution_price`, not `current_price`.

### 3.3 Non-custodial signing

Every action requiring a wallet signature must be approved by the user through a wallet.

For website-originated orders:

1. User prepares order.
2. Backend validates the order intent.
3. Browser wallet signs the required typed data or transaction.
4. Browser sends the signed payload to the backend.
5. Backend verifies the signature.
6. Backend submits the signed order to the venue.
7. Backend returns the venue receipt.

For Discord- or Telegram-originated orders:

1. User creates an order draft in Discord or Telegram.
2. Backend creates a short-lived order intent.
3. Bot sends a secure confirmation URL.
4. User opens the website confirmation page.
5. User connects or unlocks the wallet.
6. User reviews the final order.
7. User signs in the wallet.
8. Backend verifies and submits the signed payload.
9. Discord, Telegram, and the website receive the result.

The bot must not claim a trade is executable until the wallet-signing step has completed.

### 3.4 No AI dependency

The core product must not require paid generative-AI APIs.

Analytics, alerts, challenge rules, and risk warnings must use deterministic code.

Optional AI features may be added later behind a disabled feature flag, but they are outside the MVP.

---

## 4. Supported Venues

Use an adapter model.

```text
VenueAdapter
├── PolymarketPredictionAdapter
├── PolymarketPerpsAdapter
├── FundingPredictsAdapter
└── FundingPerpetualsAdapter
```

### Phase 1

Implement:

- Polymarket public market data.
- Polymarket prediction-market portfolio views.
- Polymarket order preparation.
- Polymarket non-custodial signed-order submission.
- Polymarket order and fill status.
- Discord bot.
- Telegram bot.
- Web dashboard.
- Alerts.
- Journaling.
- Deterministic analytics.

### Phase 2

Implement when the API is available and stable:

- Polymarket Perps.
- Margin and leverage views.
- Long and short order preparation.
- Stop-loss and take-profit management.
- Funding-rate alerts.
- Liquidation-distance warnings.

### Phase 3

Implement after Funding Predicts provides an approved API:

- Funding Predicts account linking.
- Challenge rules.
- Challenge portfolio and execution.
- Funding Predicts leaderboard support if permitted.

### Phase 4

Implement after Funding Perpetuals provides an approved API:

- Funding Perpetuals account linking.
- Challenge rules.
- Perpetual execution.
- Drawdown and consistency monitoring.

Never scrape private dashboards or bypass venue authentication.

---

## 5. Recommended Technology Stack

Use a TypeScript monorepo.

### Runtime

- Node.js 22 LTS or the Railway-supported current LTS.
- TypeScript with strict mode.
- pnpm workspaces.
- Turborepo.

### Web

- Next.js App Router.
- React.
- Tailwind CSS.
- shadcn/ui.
- TanStack Query.
- React Hook Form.
- Zod.
- viem for EVM-compatible wallet interactions.
- wagmi for wallet state.
- WalletConnect-compatible wallet support when appropriate.

### API

- Fastify running as an independent service.
- Zod request and response schemas.
- OpenAPI generation.
- Server-Sent Events for browser event delivery.
- WebSocket clients for venue streams.
- REST endpoints for commands and queries.

Do not depend on Next.js API routes for all backend work. The bot services and stream worker need a stable independent API.

### Database

- Railway PostgreSQL.
- Prisma ORM.
- SQL migrations committed to Git.
- PostgreSQL advisory locks where needed.

### Queue and ephemeral state

MVP may use PostgreSQL-backed jobs through `pg-boss`.

Preferred production evolution:

- Railway Redis for distributed locks, rate limiting, cache, and event fan-out.
- BullMQ if Redis is introduced.

Redis is optional for the initial deployment, but the code must expose cache and queue interfaces so Redis can be introduced without rewriting business logic.

### Discord

- discord.js.
- Slash commands.
- Buttons.
- Select menus.
- Modals.
- Ephemeral responses for personal trading data.

### Telegram

- grammY.
- Inline keyboards.
- Callback queries.
- Web-app or secure HTTPS links for wallet confirmation.

### Testing

- Vitest.
- Supertest or Fastify inject.
- Playwright.
- Testcontainers for PostgreSQL integration tests.
- MSW or local mock servers for venue APIs.

### Observability

- Pino structured logging.
- Sentry for exceptions.
- OpenTelemetry-ready interfaces.
- Railway logs.
- Health and readiness endpoints.

---

## 6. Monorepo Layout

```text
/
├── apps/
│   ├── web/
│   ├── api/
│   ├── worker/
│   ├── discord-bot/
│   └── telegram-bot/
├── packages/
│   ├── config/
│   ├── database/
│   ├── domain/
│   ├── venue-core/
│   ├── venue-polymarket/
│   ├── venue-polymarket-perps/
│   ├── venue-funding-predicts/
│   ├── venue-funding-perpetuals/
│   ├── signing/
│   ├── risk-engine/
│   ├── challenge-engine/
│   ├── alert-engine/
│   ├── analytics/
│   ├── notifications/
│   ├── auth/
│   ├── ui/
│   └── test-utils/
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── docs/
│   ├── architecture.md
│   ├── threat-model.md
│   ├── venue-adapters.md
│   ├── api-contracts.md
│   └── runbooks.md
├── scripts/
├── .github/
│   └── workflows/
├── docker-compose.yml
├── package.json
├── pnpm-workspace.yaml
├── turbo.json
├── railway.json
├── README.md
└── .env.example
```

---

## 7. Railway Service Layout

Create one Railway project with the following services.

```text
Railway Project
├── web
├── api
├── worker
├── discord-bot
├── telegram-bot
└── postgres
```

Optional later:

```text
├── redis
└── stream-worker
```

### Web service

Responsibilities:

- User interface.
- Wallet connection.
- Wallet signature requests.
- Secure trade confirmation.
- Portfolio and analytics pages.
- Settings.
- Alert management.
- Bot-account linking.

### API service

Responsibilities:

- Authentication.
- User, account, and settings APIs.
- Order-intent creation.
- Signature verification.
- Venue routing.
- Portfolio aggregation.
- Stable database writes.
- Bot command APIs.
- Alert CRUD.
- Challenge calculations.
- Audit logging.

### Worker service

Responsibilities:

- Alert evaluation.
- Order-status reconciliation.
- Notification delivery.
- Expired-intent cleanup.
- Scheduled portfolio summaries.
- Challenge-state recalculation.
- Stream reconnection supervision.

### Discord bot service

Responsibilities:

- Discord interactions.
- Public server feeds.
- Private account commands.
- Creating order drafts.
- Sending secure wallet-confirmation links.
- Receiving completion updates through the backend.

### Telegram bot service

Responsibilities:

- Telegram commands.
- Alerts.
- Inline order drafts.
- Secure wallet-confirmation links.
- Completion updates.

### PostgreSQL service

Responsibilities:

- Stable user and application data.
- Durable order and trade receipts.
- Alerts and notifications.
- Audit trail.
- Challenge configuration.
- Jobs if `pg-boss` is used.

It must not act as a live market-data store.

---

## 8. Domain Model

### 8.1 Unified instrument types

```ts
export type InstrumentType =
  | "PREDICTION_BINARY"
  | "PREDICTION_MULTI_OUTCOME"
  | "PERPETUAL";
```

### 8.2 Venue type

```ts
export type Venue =
  | "POLYMARKET"
  | "POLYMARKET_PERPS"
  | "FUNDING_PREDICTS"
  | "FUNDING_PERPETUALS";
```

### 8.3 Unified order intent

```ts
export interface UnifiedOrderIntent {
  id: string;
  userId: string;
  venue: Venue;
  venueAccountId: string;
  instrumentType: InstrumentType;
  externalMarketId: string;
  externalOutcomeId?: string;
  side: "BUY" | "SELL" | "LONG" | "SHORT";
  orderType: "MARKET" | "LIMIT" | "GTC" | "GTD" | "FOK" | "FAK";
  amountType: "USD" | "SHARES" | "COLLATERAL" | "POSITION_NOTIONAL";
  amount: string;
  limitPrice?: string;
  leverage?: string;
  reduceOnly?: boolean;
  takeProfit?: string;
  stopLoss?: string;
  expiresAt: string;
  source: "WEB" | "DISCORD" | "TELEGRAM";
  sourceContextId?: string;
  idempotencyKey: string;
}
```

Use strings for financial decimal values at all API boundaries.

Use a decimal library in application code.

Never use JavaScript floating-point arithmetic for balances, shares, prices, profit, margin, or fees.

### 8.4 Venue adapter interface

```ts
export interface VenueAdapter {
  readonly venue: Venue;

  getCapabilities(): VenueCapabilities;

  searchMarkets(
    query: MarketSearchQuery,
    context?: RequestContext
  ): Promise<LiveMarketSummary[]>;

  getMarket(
    externalMarketId: string,
    context?: RequestContext
  ): Promise<LiveMarketDetail>;

  getOrderBook(
    externalMarketId: string,
    outcomeId?: string,
    context?: RequestContext
  ): Promise<LiveOrderBook>;

  getPortfolio(
    account: LinkedVenueAccount,
    context?: RequestContext
  ): Promise<LivePortfolio>;

  prepareOrder(
    account: LinkedVenueAccount,
    intent: UnifiedOrderIntent,
    context?: RequestContext
  ): Promise<PreparedOrder>;

  verifySignedOrder(
    preparedOrder: PreparedOrder,
    signedPayload: unknown
  ): Promise<VerifiedSignedOrder>;

  submitSignedOrder(
    account: LinkedVenueAccount,
    order: VerifiedSignedOrder,
    context?: RequestContext
  ): Promise<VenueOrderReceipt>;

  cancelOrder?(
    account: LinkedVenueAccount,
    request: CancelOrderRequest,
    signedPayload?: unknown
  ): Promise<VenueOrderReceipt>;

  getOrderStatus(
    account: LinkedVenueAccount,
    externalOrderId: string
  ): Promise<VenueOrderStatus>;

  streamPublicMarket?(
    subscriptions: MarketSubscription[],
    onEvent: (event: LiveMarketEvent) => Promise<void>
  ): Promise<Unsubscribe>;

  streamUserAccount?(
    account: LinkedVenueAccount,
    auth: EphemeralVenueAuth,
    onEvent: (event: UserVenueEvent) => Promise<void>
  ): Promise<Unsubscribe>;
}
```

### 8.5 Capability declaration

Each adapter must declare its supported functionality.

```ts
export interface VenueCapabilities {
  marketDiscovery: boolean;
  portfolioRead: boolean;
  orderBook: boolean;
  limitOrders: boolean;
  marketOrders: boolean;
  cancelOrders: boolean;
  walletSignatureRequired: boolean;
  delegatedSessionSupported: boolean;
  perpetuals: boolean;
  leverage: boolean;
  takeProfit: boolean;
  stopLoss: boolean;
  challengeRules: boolean;
}
```

The user interface must derive available controls from capabilities rather than hard-coding assumptions.

---

## 9. Live Market Data Architecture

### 9.1 Source of truth

Venue APIs and WebSocket streams are the source of truth for:

- Price.
- Spread.
- Best bid and ask.
- Order book.
- Current volume.
- Market status.
- Perpetual mark price.
- Funding rate.
- Margin information.
- Position liquidation information.

### 9.2 Request flow

```text
Client
  ↓
API market-data endpoint
  ↓
Venue adapter
  ↓
In-memory/Redis short TTL cache
  ↓
Venue REST API or WebSocket state
```

### 9.3 Cache rules

Allowed cache locations:

- Process memory.
- Redis when added.
- Browser memory through TanStack Query.

Recommended TTLs:

| Data | Suggested TTL |
|---|---:|
| Market list | 10–30 seconds |
| Market details | 3–10 seconds |
| Best bid/ask | 0–2 seconds |
| Order book | stream-first, max 1 second fallback |
| Portfolio | 3–10 seconds |
| Open orders | 2–5 seconds |
| Historical chart response | 30–120 seconds |
| Venue metadata | 5–30 minutes |

Do not write these cache values to PostgreSQL.

### 9.4 Redis keys

If Redis is enabled:

```text
live:market:{venue}:{marketId}
live:book:{venue}:{marketId}:{outcomeId}
live:portfolio:{venue}:{accountRef}
live:orders:{venue}:{accountRef}
lock:stream:{venue}:{partition}
rate:{venue}:{endpoint}:{identity}
```

Every `live:*` key must have a TTL.

### 9.5 Database market references

A stable `market_reference` row may be created only when a user:

- Adds the market to a watchlist.
- Creates an alert.
- Creates an order intent.
- Receives an order or trade receipt.
- Adds a journal note.

This row is a reference, not a live market record.

```text
market_reference
- id
- venue
- external_market_id
- external_event_id nullable
- external_outcome_id nullable
- display_title_snapshot
- outcome_label_snapshot nullable
- canonical_url nullable
- first_referenced_at
- last_referenced_at
```

Do not add `current_price`, `current_volume`, `best_bid`, or `best_ask`.

---

## 10. Authentication and Account Linking

### 10.1 Application authentication

Support:

- Email magic link.
- Passkeys when practical.
- Discord OAuth.
- Telegram account linking through one-time codes.
- Wallet linking through signed nonce.

Do not use wallet address alone as proof of identity.

### 10.2 Wallet linking

Flow:

1. API creates random nonce.
2. User signs a human-readable login message.
3. API verifies signature and chain.
4. API links the public wallet address.
5. API rotates the nonce.
6. API creates the application session.

Store:

- Public wallet address.
- Chain identifier.
- Wallet type if known.
- Signature verification timestamp.

Do not store:

- Private key.
- Seed phrase.
- Raw wallet backup.
- Long-lived wallet signing material.

### 10.3 Discord linking

Flow:

1. User signs into website.
2. Website generates a single-use link code.
3. User runs `/link CODE` in Discord or opens Discord OAuth.
4. API verifies Discord user ID.
5. API links Discord identity.
6. Code expires immediately after use.

### 10.4 Telegram linking

Flow:

1. Website generates a single-use Telegram deep link.
2. User opens bot with `/start LINK_TOKEN`.
3. Bot sends token to API.
4. API links Telegram user ID.
5. Token expires.

### 10.5 Venue account records

Store only non-secret identity and configuration.

```text
linked_venue_account
- id
- user_id
- venue
- display_name
- public_account_identifier
- wallet_address nullable
- external_account_id nullable
- connection_status
- connection_metadata_json
- created_at
- updated_at
- disconnected_at nullable
```

`connection_metadata_json` must be schema-validated and must not contain private keys, seed phrases, raw API secrets, or wallet-export data.

---

## 11. Polymarket Authentication Strategy

Polymarket order submission requires signed order material.

The implementation must use official SDKs and documentation current at build time.

### Preferred MVP design

- Wallet signature occurs in the browser.
- Polymarket credentials are derived client-side when required.
- Raw private keys never leave the wallet.
- The server receives only:
  - Public address.
  - Signed order payload.
  - Required non-key authentication material for that single request where permitted.
- The server verifies the signed order.
- The server submits it to Polymarket.
- Secret authentication material must not be written to logs.
- Secret authentication material must not be written to PostgreSQL.

### Credential handling options

Implement an interface so one policy can be selected:

```ts
export interface VenueCredentialPolicy {
  mode:
    | "CLIENT_ONLY"
    | "EPHEMERAL_SERVER_MEMORY"
    | "ENCRYPTED_REVOCABLE_SESSION";
}
```

Default MVP mode:

```text
CLIENT_ONLY
```

Under `CLIENT_ONLY`:

- The browser maintains credentials only for the active session.
- Discord and Telegram orders always redirect to website signing.
- Server-side account WebSocket subscriptions requiring credentials are unavailable unless the user has an active browser session.
- Portfolio and public activity should use public address-based APIs whenever possible.

Do not silently upgrade to persistent server credentials.

### Optional later mode

`ENCRYPTED_REVOCABLE_SESSION` may be considered only after:

- A formal security review.
- Clear venue authorization.
- A user-facing consent screen.
- Encryption using a managed key service.
- Credential expiration.
- Per-user revocation.
- No withdrawal capability.
- A documented incident-response plan.

This mode is not part of the MVP.

---

## 12. Order Intent and Signing Flow

### 12.1 Draft

A draft is editable and not executable.

```text
order_draft
- id
- user_id
- venue_account_id
- source
- source_context_id nullable
- instrument_type
- external_market_id
- external_outcome_id nullable
- side
- order_type
- amount_type
- amount
- limit_price nullable
- leverage nullable
- reduce_only
- take_profit nullable
- stop_loss nullable
- status
- created_at
- updated_at
- expires_at
```

Statuses:

```text
DRAFT
AWAITING_REVIEW
AWAITING_SIGNATURE
SIGNED
SUBMITTING
SUBMITTED
REJECTED
EXPIRED
CANCELLED
```

### 12.2 Secure confirmation URL

Format:

```text
https://app.example.com/trade/confirm/{opaqueToken}
```

Requirements:

- Token is random and unguessable.
- Store only a hash of the token.
- Token expires in 5 minutes.
- Token is single-use.
- Token is bound to:
  - User ID.
  - Order-draft ID.
  - Source platform.
  - Source user ID.
- Final confirmation page must re-fetch live market data.
- If price movement exceeds a configurable threshold, require a new review.
- Any change to order details invalidates the previous token and signature request.

### 12.3 Final review

Show:

For prediction markets:

- Venue.
- Market.
- Outcome.
- Buy or sell.
- Order type.
- Limit price or estimated market fill.
- Dollar amount.
- Estimated shares.
- Maximum loss.
- Potential payout.
- Estimated fees.
- Price-impact warning.
- Challenge impact when applicable.

For perpetuals:

- Venue.
- Instrument.
- Long or short.
- Collateral.
- Notional.
- Leverage.
- Order type.
- Price.
- Estimated liquidation.
- Stop loss.
- Take profit.
- Fees.
- Funding warning.
- Challenge impact when applicable.

### 12.4 Idempotency

Every submission must include an idempotency key.

Rules:

- One key per final reviewed order.
- Repeated requests with the same key return the original result.
- Never submit twice because the bot timed out.
- Store request hash and venue receipt.
- Reject the same key with different order content.

### 12.5 Signature verification

Before submission:

- Verify signer address.
- Verify chain ID.
- Verify domain.
- Verify order fields match the reviewed draft.
- Verify token has not expired.
- Verify nonce has not been used.
- Verify user still owns the linked account.
- Re-run risk and challenge checks.
- Reject modified payloads.

---

## 13. Discord Product Design

### 13.1 Privacy rules

Never display personal:

- Balance.
- Open positions.
- Order history.
- Challenge status.
- Linked wallet.
- Profit and loss.

in a public channel unless the user explicitly shares a generated card.

Use:

- Ephemeral interaction replies.
- Bot DMs.
- Secure website pages.
- Optional private user threads only after a permission audit.

### 13.2 Commands

```text
/account
/link
/unlink
/markets
/market
/watchlist
/alert
/portfolio
/positions
/orders
/trade
/buy
/sell
/long
/short
/close
/cancel
/risk
/challenge
/journal
/settings
/help
```

Commands must be capability-aware.

Do not show `/long` for a prediction-only venue.

### 13.3 Discord trade flow

```text
/trade
  ↓
Select venue
  ↓
Search/select market
  ↓
Select outcome or direction
  ↓
Enter order details in modal
  ↓
Bot validates draft
  ↓
Ephemeral order preview
  ↓
"Review & Sign" button
  ↓
Secure website confirmation
  ↓
Wallet signature
  ↓
Venue submission
  ↓
Ephemeral/DM result
```

### 13.4 Public channels

Suggested server structure:

```text
START HERE
#welcome
#announcements
#how-to-trade
#security

MARKETS
#trending-markets
#new-markets
#politics
#sports
#crypto
#world-events

PERPETUALS
#btc-perps
#eth-perps
#funding-rates
#liquidation-watch

COMMUNITY
#trade-ideas
#market-discussion
#winning-trades
#leaderboard

SUPPORT
#help
#bug-reports
#feature-requests
```

Public market feeds must use live APIs and must not read stale PostgreSQL price values.

---

## 14. Telegram Product Design

### Commands

```text
/start
/link
/markets
/watchlist
/alerts
/portfolio
/positions
/orders
/trade
/buy
/sell
/close
/risk
/challenge
/settings
/help
```

### Telegram trade flow

Use inline keyboards for:

- Venue.
- Market.
- Outcome.
- Buy or sell.
- Order type.
- Amount presets.
- Review.
- Cancel.

The final button must be:

```text
Review & Sign Securely
```

It opens the website.

Never ask for a private key in Telegram.

Never place a trade based only on a Telegram callback when a wallet signature is required.

---

## 15. Web Application Pages

### Public

```text
/
/markets
/markets/[venue]/[marketId]
/leaderboards
/security
/docs
/status
/terms
/privacy
```

### Authenticated

```text
/dashboard
/portfolio
/positions
/orders
/trade
/trade/confirm/[token]
/watchlists
/alerts
/journal
/analytics
/risk
/challenges
/accounts
/integrations
/settings
```

### Dashboard

Widgets:

- Total portfolio value.
- Available balance by venue.
- Realized P&L.
- Unrealized P&L.
- Open positions.
- Active orders.
- Watchlist movement.
- Exposure by category.
- Alerts triggered today.
- Challenge summary when enabled.

All market values must be fetched live.

### Market terminal

Include:

- Market title.
- Outcomes.
- Live price.
- Best bid and ask.
- Spread.
- Live order book.
- Volume.
- Liquidity.
- End date.
- Rules and resolution source.
- Position calculator.
- Order ticket.
- Watchlist button.
- Alert button.
- Related user positions.

### Advanced order tools

Implement:

- Dollar-based sizing.
- Share-based sizing.
- Percentage-of-available-balance sizing.
- Limit order.
- Marketable order when supported.
- Partial exit.
- Close selected percentage.
- Cancel selected order.
- Cancel all for a market.
- Laddered entries.
- Laddered exits.
- Pre-trade maximum loss.
- Potential payout.
- Average price for ladders.
- Estimated slippage.

Do not implement automated market making.

---

## 16. Alerts

### Supported alert types

Prediction markets:

- Price above.
- Price below.
- Spread below.
- Spread above.
- Volume threshold.
- Liquidity threshold.
- Market opens.
- Market closes soon.
- Market resolved.
- Position profit percentage.
- Position loss percentage.
- Order filled.
- Order partially filled.
- Order cancelled.

Perpetuals:

- Mark price threshold.
- Funding rate threshold.
- Margin utilization threshold.
- Liquidation distance threshold.
- Stop-loss proximity.
- Take-profit proximity.
- Position profit or loss.
- Order status.

Challenges:

- Daily consistency threshold.
- Daily loss threshold.
- Drawdown threshold.
- Profit target reached.
- Trading-day deadline.
- Rule violation risk.

### Alert storage

Store alert definitions, not the continuously evaluated market values.

```text
alert
- id
- user_id
- venue_account_id nullable
- market_reference_id nullable
- type
- operator
- threshold_decimal
- configuration_json
- channel_web
- channel_discord
- channel_telegram
- is_enabled
- cooldown_seconds
- last_triggered_at nullable
- created_at
- updated_at
```

### Alert evaluation

- Subscribe to venue stream when available.
- Evaluate live event against active alert definitions.
- Use a short-lived in-memory or Redis index of alerts by market.
- Record only trigger results and delivery state.
- Enforce cooldowns.
- Deduplicate alerts across worker restarts.

---

## 17. Deterministic Analytics

No generative AI is required.

### Trader analytics

- Realized P&L.
- Unrealized P&L.
- Return on deployed capital.
- Win rate.
- Average winner.
- Average loser.
- Profit factor.
- Maximum drawdown.
- Average holding time.
- Median holding time.
- Results by venue.
- Results by category.
- Results by probability range.
- Results by entry-price bucket.
- Results by day of week.
- Results by order type.
- Results by manually selected strategy tag.
- Largest win.
- Largest loss.
- Current streak.
- Best streak.
- Fees paid.

### Data source

Analytics should be computed from:

- User trade receipts.
- Position snapshots returned live by venue.
- User journal tags.
- Challenge configuration.

Do not reconstruct analytics from stored market ticker history.

### Snapshot policy

A user portfolio snapshot may be stored only when needed for:

- Daily account equity history.
- Challenge drawdown auditing.
- User-visible performance history.

Snapshots must be clearly identified as historical account snapshots.

```text
account_equity_snapshot
- id
- user_id
- venue_account_id
- captured_at
- equity
- available_balance nullable
- realized_pnl nullable
- unrealized_pnl nullable
- source
```

This is user account history, not a general market price database.

Default schedule:

- At most once per hour.
- On significant account events such as fill or close.
- Daily end-of-day snapshot.

Allow users to disable optional analytics snapshots.

---

## 18. Risk Engine

The risk engine is deterministic and venue-aware.

### Prediction-market checks

- Maximum loss.
- Potential payout.
- Percentage of available balance.
- Exposure to a market.
- Exposure to an event.
- Exposure to a category.
- Concentration by outcome.
- Open-order exposure.
- Estimated slippage.
- Spread warning.
- Low-liquidity warning.
- Resolution-time warning.
- Correlated exposure based on manually maintained event groups and metadata.

### Perpetual checks

- Notional.
- Collateral.
- Leverage.
- Margin usage.
- Estimated liquidation.
- Liquidation distance.
- Stop-loss presence.
- Position concentration.
- Cross-venue exposure.
- Daily loss.
- Drawdown.

### Risk rules

```ts
export interface UserRiskPolicy {
  maxOrderUsd?: string;
  maxMarketExposureUsd?: string;
  maxCategoryExposureUsd?: string;
  maxPortfolioAllocationPercent?: string;
  maxLeverage?: string;
  requireStopLossForPerps?: boolean;
  maxDailyLossUsd?: string;
  maxDailyLossPercent?: string;
  blockOnViolation: boolean;
}
```

Risk result:

```ts
export interface RiskDecision {
  decision: "ALLOW" | "WARN" | "BLOCK";
  checks: RiskCheckResult[];
  evaluatedAt: string;
  liveDataTimestamp: string;
}
```

Run the risk engine:

1. When draft is created.
2. At final review.
3. Immediately before submission.

The final result controls execution.

---

## 19. Challenge Engine

Challenge rules are configurable by product.

```ts
export interface ChallengeRuleSet {
  profitTarget: string;
  maxDailyLoss?: string;
  maxOverallDrawdown?: string;
  consistencyLimitPercent?: string;
  minimumTradingDays?: number;
  maximumCalendarDays?: number;
  drawdownMode?: "STATIC" | "TRAILING";
  consistencyFormula?: "BEST_DAY_OVER_TOTAL_PROFIT";
}
```

Example consistency formula:

```text
consistency percentage =
largest profitable day / total positive challenge profit × 100
```

Do not assume this formula for every provider. Store the provider-defined rule set.

### Safe-size calculator

Inputs:

- Current challenge profit.
- Best profitable day.
- Current day P&L.
- Proposed stake or collateral.
- Entry price.
- Potential profit.
- Potential loss.
- Remaining daily loss.
- Remaining drawdown.

Outputs:

- Allowed, warning, or blocked.
- Maximum size under configured limits.
- Projected consistency after full win.
- Projected daily loss after full loss.
- Projected drawdown after full loss.

All formulas need unit tests with boundary conditions.

---

## 20. Trade Journal

Automatically create a journal record from every fill or closed position.

```text
trade_journal
- id
- user_id
- venue_account_id
- market_reference_id
- external_trade_id
- external_order_id nullable
- side
- quantity
- entry_price
- exit_price nullable
- realized_pnl nullable
- fee nullable
- opened_at
- closed_at nullable
- strategy_tag nullable
- user_notes nullable
- source
- created_at
- updated_at
```

User-selectable tags:

- News.
- Statistical edge.
- Live sports.
- Momentum.
- Hedge.
- Arbitrage.
- Event research.
- Community signal.
- Other.

Journal records are user trade history and may be persisted.

---

## 21. PostgreSQL Schema Guidance

Core tables:

```text
user
application_session
identity_link
wallet_link
linked_venue_account
user_preference
user_risk_policy
market_reference
watchlist
watchlist_item
alert
alert_trigger
notification_delivery
order_draft
order_intent
order_receipt
trade_receipt
position_history_event
trade_journal
challenge_account
challenge_rule_set
challenge_daily_stat
account_equity_snapshot
bot_link_token
secure_action_token
idempotency_record
audit_event
job
```

### Forbidden columns

Do not add these to general market tables:

```text
current_price
best_bid
best_ask
current_spread
current_volume
current_liquidity
current_funding_rate
current_mark_price
```

### JSON usage

Use JSONB only for:

- Venue-specific immutable receipts.
- Schema-versioned configuration.
- Non-secret connection metadata.
- Audit details.
- Provider-specific challenge rules.

Every JSONB field must include a schema version or be validated by a Zod schema.

Do not put unstructured secrets in JSONB.

---

## 22. API Surface

Prefix:

```text
/api/v1
```

### Auth

```text
POST /auth/magic-link
POST /auth/wallet/nonce
POST /auth/wallet/verify
POST /auth/logout
GET  /auth/session
```

### Integrations

```text
GET    /integrations
POST   /integrations/discord/link-token
POST   /integrations/telegram/link-token
DELETE /integrations/discord
DELETE /integrations/telegram
```

### Venue accounts

```text
GET    /venue-accounts
POST   /venue-accounts
GET    /venue-accounts/:id
PATCH  /venue-accounts/:id
DELETE /venue-accounts/:id
```

### Live markets

```text
GET /markets?venue=&query=&category=&status=
GET /markets/:venue/:marketId
GET /markets/:venue/:marketId/order-book
GET /markets/:venue/:marketId/history
GET /markets/:venue/:marketId/stream
```

Responses must include:

```text
sourceVenue
sourceTimestamp
receivedAt
cacheAgeMs
```

### Portfolio

```text
GET /portfolio
GET /portfolio/:venueAccountId
GET /positions
GET /orders
GET /trades
```

### Trading

```text
POST /order-drafts
GET  /order-drafts/:id
PATCH /order-drafts/:id
POST /order-drafts/:id/review
POST /order-drafts/:id/create-signing-request
POST /order-drafts/:id/submit-signed
POST /orders/:id/cancel-request
```

### Alerts

```text
GET    /alerts
POST   /alerts
PATCH  /alerts/:id
DELETE /alerts/:id
POST   /alerts/:id/test
```

### Watchlists

```text
GET    /watchlists
POST   /watchlists
PATCH  /watchlists/:id
DELETE /watchlists/:id
POST   /watchlists/:id/items
DELETE /watchlists/:id/items/:itemId
```

### Analytics

```text
GET /analytics/summary
GET /analytics/pnl
GET /analytics/by-category
GET /analytics/by-entry-range
GET /analytics/holding-time
GET /analytics/drawdown
```

### Challenge

```text
GET  /challenges
POST /challenges
GET  /challenges/:id
PATCH /challenges/:id
POST /challenges/:id/calculate-safe-size
```

### Bot webhooks/internal API

```text
POST /internal/discord/interactions
POST /internal/telegram/webhook
POST /internal/notifications/result
```

Protect internal endpoints with service authentication.

---

## 23. Security Requirements

### Secrets

Store platform secrets only in Railway environment variables:

- Database URL.
- Application session secret.
- Discord bot token.
- Discord application public key.
- Telegram bot token.
- Email provider credentials.
- Sentry DSN.
- Venue builder credentials owned by the platform.
- Encryption keys for platform-owned data.

Never commit secrets.

Never log secrets.

### Logging redaction

Redact fields matching:

```text
privateKey
seed
mnemonic
secret
passphrase
apiKey
signature
authorization
cookie
token
signedPayload
```

A signature may be stored only when necessary as part of an immutable execution receipt and must not be printed in ordinary logs.

### Web security

Implement:

- HTTPS only.
- Secure, HttpOnly, SameSite cookies.
- CSRF protection.
- Content Security Policy.
- Strict transport security.
- Origin verification.
- Rate limiting.
- Request-size limits.
- Zod validation.
- SQL injection protection through Prisma.
- XSS-safe rendering.
- Open redirect protection.
- Bot interaction signature verification.
- Telegram webhook secret verification.
- Replay protection.
- Nonce rotation.

### Trading security

- Two-step review and signature.
- Five-minute secure-action expiry.
- Idempotency.
- Live price revalidation.
- User-configurable order limits.
- Emergency disconnect.
- Cancel outstanding unsigned drafts.
- No withdrawal endpoints.
- No payout-address editing.
- No key import.
- No server-side user signing.

### Audit trail

Record:

- Login.
- Wallet link.
- Wallet unlink.
- Discord or Telegram link.
- Venue account link.
- Draft creation.
- Draft modification.
- Risk result.
- Signing request.
- Signature verification result.
- Venue submission.
- Order cancellation.
- Alert configuration.
- Challenge-rule modification.

Avoid sensitive payloads in audit logs.

---

## 24. Compliance and Availability

Before enabling live trading:

- Display venue eligibility and geographic restrictions.
- Require acceptance of terms and risk disclosures.
- Do not bypass venue restrictions.
- Do not present the platform as an investment adviser.
- Do not guarantee profit or challenge completion.
- Do not create a “copy trade” feature until legal and venue-policy review.
- Do not enable automated execution without explicit user authorization and venue support.
- Do not support withdrawals through bots.
- Maintain an allowlist of supported jurisdictions if required.

Create:

```text
/docs/legal-assumptions.md
/docs/venue-policy-checklist.md
```

Live trading stays behind:

```text
FEATURE_LIVE_TRADING=false
```

until venue integration, security review, and policy review are complete.

---

## 25. Feature Flags

```text
FEATURE_POLYMARKET_MARKETS=true
FEATURE_POLYMARKET_TRADING=false
FEATURE_POLYMARKET_PERPS=false
FEATURE_FUNDING_PREDICTS=false
FEATURE_FUNDING_PERPETUALS=false
FEATURE_DISCORD=true
FEATURE_TELEGRAM=true
FEATURE_ALERTS=true
FEATURE_CHALLENGES=true
FEATURE_LIVE_TRADING=false
FEATURE_AI=false
```

Use a typed feature-flag service.

Do not scatter raw environment-variable checks throughout the code.

---

## 26. Environment Variables

```dotenv
NODE_ENV=development

APP_URL=http://localhost:3000
API_URL=http://localhost:4000
API_INTERNAL_URL=http://api:4000

DATABASE_URL=postgresql://postgres:postgres@localhost:5432/trading_terminal

SESSION_SECRET=
ACTION_TOKEN_PEPPER=
INTERNAL_SERVICE_SECRET=

DISCORD_APPLICATION_ID=
DISCORD_PUBLIC_KEY=
DISCORD_BOT_TOKEN=
DISCORD_GUILD_ID=

TELEGRAM_BOT_TOKEN=
TELEGRAM_WEBHOOK_SECRET=

POLYMARKET_CLOB_URL=
POLYMARKET_GAMMA_URL=
POLYMARKET_WS_URL=
POLYMARKET_BUILDER_CODE=
POLYMARKET_BUILDER_API_KEY=
POLYMARKET_BUILDER_SECRET=
POLYMARKET_BUILDER_PASSPHRASE=

SENTRY_DSN=

FEATURE_POLYMARKET_MARKETS=true
FEATURE_POLYMARKET_TRADING=false
FEATURE_POLYMARKET_PERPS=false
FEATURE_FUNDING_PREDICTS=false
FEATURE_FUNDING_PERPETUALS=false
FEATURE_DISCORD=true
FEATURE_TELEGRAM=true
FEATURE_LIVE_TRADING=false
FEATURE_AI=false
```

Platform-owned builder secrets are not user wallet keys.

Validate all environment variables at startup.

---

## 27. Local Development

### Prerequisites

- Node.js.
- pnpm.
- Docker.
- Git.
- Discord test application.
- Telegram test bot.
- Supported browser wallet.

### Setup

```bash
git clone <repository-url>
cd <repository-name>
pnpm install
cp .env.example .env
docker compose up -d postgres
pnpm prisma migrate dev
pnpm dev
```

Expected local ports:

```text
web          3000
api          4000
worker       no public port
discord-bot  no public port unless webhook mode
telegram-bot 4100 if webhook mode
postgres     5432
```

### Seed data

Seed only:

- Local users.
- Demo venue accounts.
- Demo challenge rules.
- Demo journal entries.
- Mock market references.

Do not seed a fake live market database for production code.

Use mock venue adapters for tests and Storybook-like development states.

---

## 28. GitHub Workflow

Branches:

```text
main
develop
feature/*
fix/*
chore/*
```

Required checks:

- Typecheck.
- ESLint.
- Unit tests.
- Integration tests.
- Prisma migration validation.
- Build all apps.
- Secret scanning.
- Dependency audit.
- Playwright smoke tests.

Recommended GitHub Actions:

```text
ci.yml
security.yml
preview.yml
```

Protect `main`.

Require pull requests.

Do not allow direct production database migrations from developer machines.

---

## 29. Railway Deployment

### Initial setup

1. Create GitHub repository.
2. Push monorepo.
3. Create Railway project.
4. Add PostgreSQL service.
5. Add services for web, API, worker, Discord bot, and Telegram bot.
6. Connect each service to the same GitHub repository.
7. Configure each service root/build/start command.
8. Add shared and service-specific variables.
9. Run migrations as a release or pre-deploy command.
10. Add custom domains.
11. Configure health checks.
12. Keep live trading disabled.

### Commands

Example commands must be finalized based on package scripts.

```text
web:
  build: pnpm turbo run build --filter=web
  start: pnpm --filter web start

api:
  build: pnpm turbo run build --filter=api
  start: pnpm --filter api start

worker:
  build: pnpm turbo run build --filter=worker
  start: pnpm --filter worker start

discord-bot:
  build: pnpm turbo run build --filter=discord-bot
  start: pnpm --filter discord-bot start

telegram-bot:
  build: pnpm turbo run build --filter=telegram-bot
  start: pnpm --filter telegram-bot start
```

### Database migrations

Use:

```bash
pnpm prisma migrate deploy
```

Run once per deployment through a controlled migration step.

### Health endpoints

```text
GET /health/live
GET /health/ready
```

Readiness must verify:

- Process initialized.
- Database reachable.
- Required environment variables loaded.

It should not fail solely because an optional venue API is temporarily unavailable.

---

## 30. Testing Strategy

### Unit tests

Test:

- Decimal math.
- Payout calculations.
- Average entry.
- Ladder calculations.
- Risk limits.
- Consistency formulas.
- Drawdown.
- Secure-token expiry.
- Idempotency.
- Signature-field matching.
- Venue capability routing.

### Contract tests

Each adapter must pass a shared test suite:

```ts
describeVenueAdapterContract(adapterFactory);
```

Test:

- Market normalization.
- Error normalization.
- Order preparation.
- Signed-payload validation.
- Idempotent submission behavior.
- Rate-limit handling.
- Retry classification.

### Integration tests

Use PostgreSQL container.

Test:

- User linking.
- Bot linking.
- Order draft.
- Secure confirmation.
- Expired token.
- Modified payload rejection.
- Duplicate submission.
- Alert trigger.
- Notification retry.
- Challenge safe-size.

### End-to-end tests

Use mock adapters by default.

Flows:

1. Create account.
2. Link wallet.
3. Link Discord.
4. Search market.
5. Create watchlist.
6. Create alert.
7. Draft trade in Discord.
8. Open secure link.
9. Sign with test wallet.
10. Submit to mock venue.
11. Verify receipt appears on all interfaces.

Live sandbox tests must be separate and manually triggered.

---

## 31. Error Model

Normalize venue errors.

```ts
export type VenueErrorCode =
  | "VENUE_UNAVAILABLE"
  | "RATE_LIMITED"
  | "MARKET_NOT_FOUND"
  | "MARKET_CLOSED"
  | "INSUFFICIENT_BALANCE"
  | "INSUFFICIENT_ALLOWANCE"
  | "ORDER_REJECTED"
  | "INVALID_SIGNATURE"
  | "AUTH_EXPIRED"
  | "PRICE_MOVED"
  | "LIQUIDITY_CHANGED"
  | "DUPLICATE_ORDER"
  | "UNSUPPORTED_OPERATION"
  | "GEOGRAPHIC_RESTRICTION"
  | "UNKNOWN";
```

User-facing messages must be understandable.

Internal logs must include:

- Correlation ID.
- Venue.
- Endpoint class.
- HTTP status.
- Normalized code.
- Retryability.

Do not include credentials.

---

## 32. Resilience

Implement:

- Exponential backoff with jitter.
- Circuit breaker per venue.
- Rate-limit-aware retries.
- Stream reconnection.
- Heartbeats.
- Idempotent jobs.
- Dead-letter queue.
- Notification retries.
- Graceful shutdown.
- Request correlation IDs.

Do not retry:

- Invalid signature.
- Insufficient balance.
- Market closed.
- User-cancelled action.
- Policy block.

---

## 33. MVP Scope

### Required

- Monorepo.
- Railway deployment.
- PostgreSQL schema.
- Application auth.
- Wallet linking.
- Discord linking.
- Telegram linking.
- Polymarket market search.
- Live market detail.
- Live order book.
- Watchlists.
- Alerts.
- Portfolio view.
- Order draft.
- Website review and wallet signature.
- Signed-order verification.
- Feature-flagged Polymarket submission.
- Discord order drafting.
- Telegram order drafting.
- Trade journal.
- Risk engine.
- Challenge configuration.
- Deterministic analytics.
- Audit logging.
- Test suite.
- Documentation.

### Not in MVP

- Market making.
- Custody.
- Deposits.
- Withdrawals.
- Key storage.
- Seed phrase import.
- Fully autonomous trading.
- Copy trading.
- AI coach.
- Native mobile apps.
- Historical market-data warehouse.
- Perps execution before official integration is confirmed.
- Funding Predicts execution before official API access is granted.

---

## 34. Implementation Milestones

### Milestone 0 — Repository foundation

- Initialize monorepo.
- Add shared TypeScript config.
- Add linting and formatting.
- Add CI.
- Add database package.
- Add typed environment validation.
- Add feature flags.
- Add mock venue adapter.

Acceptance:

- All apps build.
- CI passes.
- Railway can deploy health-only services.

### Milestone 1 — Identity and integrations

- Magic-link login.
- Wallet nonce signing.
- Discord OAuth or link code.
- Telegram deep-link connection.
- Sessions.
- Security logging.

Acceptance:

- One user can connect web, Discord, Telegram, and a public wallet.
- No private key enters the system.

### Milestone 2 — Live Polymarket data

- Polymarket adapter.
- Market search.
- Market details.
- Order book.
- WebSocket stream.
- Short TTL cache.
- Watchlists.

Acceptance:

- Prices and order books originate from live APIs.
- PostgreSQL contains no live price columns.
- Stream reconnects after interruption.

### Milestone 3 — Alerts

- Alert CRUD.
- Stream-based evaluation.
- Web, Discord, and Telegram delivery.
- Cooldowns.
- Deduplication.

Acceptance:

- A live threshold triggers once.
- Restart does not cause uncontrolled duplicate alerts.

### Milestone 4 — Portfolio and journal

- Address-based portfolio.
- Positions.
- Orders where auth permits.
- Trade receipts.
- Journal.
- Basic analytics.

Acceptance:

- The user sees a unified portfolio without storing live market prices in PostgreSQL.

### Milestone 5 — Non-custodial order flow

- Draft creation.
- Secure token.
- Website review.
- Wallet signing.
- Signature verification.
- Mock submission.
- Idempotency.
- Audit trail.

Acceptance:

- Discord and Telegram can initiate.
- Only website wallet signing can authorize.
- No server-held key is used.
- Duplicate clicks submit once.

### Milestone 6 — Polymarket live execution

- Official SDK.
- Builder attribution.
- Production error handling.
- Order and fill reconciliation.
- Trading feature flag.
- Security review.

Acceptance:

- Limited allowlisted beta.
- Trade receipt matches venue.
- User retains wallet custody.
- No withdrawal capability exists.

### Milestone 7 — Risk and challenge mode

- Risk policies.
- Pre-trade warnings.
- Challenge rules.
- Safe-size calculator.
- Daily challenge summary.

Acceptance:

- Boundary tests pass.
- Rule changes are versioned.

### Milestone 8 — Perps and Funding adapters

- Implement only after official API validation.
- Reuse unified domain model.
- Add venue-specific capability tests.

---

## 35. Claude Code Instructions

Claude Code must follow these rules:

1. Read this README fully before modifying code.
2. Build milestone by milestone.
3. Do not implement live trading before the mock adapter flow is complete.
4. Do not add private-key fields to schemas, forms, logs, or environment examples.
5. Do not add deposits or withdrawals.
6. Do not persist current market prices in PostgreSQL.
7. Do not create a market-data polling table.
8. Do not create candles or ticker tables.
9. Use decimal-safe math.
10. Validate every external payload.
11. Use official venue SDKs where available.
12. Put each venue behind the adapter interface.
13. Keep Discord and Telegram thin; business logic belongs in shared packages and API.
14. Require secure website signing for bot-originated wallet actions.
15. Add tests with every rule or calculation.
16. Run typecheck, lint, tests, and build before completing a task.
17. Update documentation when architecture changes.
18. Stop and create an architecture decision record before weakening custody or credential rules.

### Required task workflow

For each milestone:

1. Create a plan.
2. List files to add or modify.
3. Implement the smallest complete vertical slice.
4. Add tests.
5. Run checks.
6. Summarize decisions.
7. Update the milestone checklist.

---

## 36. Definition of Done

A feature is complete only when:

- It is typed.
- It is validated.
- It has authorization checks.
- It has tests.
- It has structured logs.
- It handles venue failures.
- It respects feature flags.
- It does not expose secrets.
- It works from the intended web or bot interface.
- It has documentation.
- It does not introduce stale market persistence.
- It does not introduce custody.

---

## 37. Security Statement for Users

The product should prominently state:

> This platform does not custody user funds and does not store wallet private keys or seed phrases. Wallet signatures are approved by the user. Discord and Telegram can prepare orders and display alerts, but wallet-authorized orders require secure confirmation and signing.

Do not make stronger claims until verified by an independent security review.

---

## 38. External Documentation

Use the current official documentation during implementation:

- Polymarket developer documentation: `https://docs.polymarket.com/`
- Polymarket Perps overview: `https://docs.polymarket.com/perps/overview`
- Polymarket Builder Program: `https://docs.polymarket.com/programs/builders/overview`
- Discord developer documentation: `https://docs.discord.com/developers/`
- Telegram Bot API: `https://core.telegram.org/bots/api`
- Railway documentation: `https://docs.railway.com/`
- Railway PostgreSQL documentation: `https://docs.railway.com/databases/postgresql`
- Prisma documentation: `https://www.prisma.io/docs`

API behavior may change. Pin SDK versions and document the version tested in:

```text
/docs/integration-versions.md
```

---

## 39. Final Product Positioning

> A non-custodial multi-venue trading terminal for prediction markets and perpetuals, accessible through the web, Discord, and Telegram.

Core navigation:

```text
TRADE
Discover markets, prepare orders, sign securely, and manage positions.

ANALYZE
Understand performance, exposure, and risk without a paid AI layer.

ALERTS
Receive personal market, portfolio, and challenge notifications.

CHALLENGES
Track Funding Predicts and Funding Perpetuals rules when connected.

COMMUNITY
Discuss markets and share user-approved performance cards in Discord.
```

The product must remain useful to regular Polymarket traders even if they never purchase a funded challenge.
