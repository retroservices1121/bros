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

## Milestone 1 — Identity and integrations (next)

- [ ] Magic-link login
- [ ] Wallet nonce signing (public address only)
- [ ] Discord OAuth / link code
- [ ] Telegram deep-link connection
- [ ] Sessions + security logging

## Milestone 2 — Live Polymarket data

- [ ] Polymarket adapter (Gamma + CLOB)
- [ ] Market search / detail / order book
- [ ] WebSocket stream + short-TTL cache
- [ ] Watchlists

## Milestone 3 — Alerts
## Milestone 4 — Portfolio and journal
## Milestone 5 — Non-custodial order flow
## Milestone 6 — Polymarket live execution
## Milestone 7 — Risk and challenge mode
## Milestone 8 — Perps and Funding adapters
