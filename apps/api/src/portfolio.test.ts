import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { privateKeyToAccount } from "viem/accounts";
import { loadEnv } from "@app/config";
import { MockVenueAdapter, VenueAdapterRegistry } from "@app/venue-core";
import {
  AuthService,
  LinkService,
  createInMemoryAuditSink,
  createInMemoryLinkTokenStore,
  createInMemoryNonceStore,
  createInMemorySessionStore,
  createInMemoryUserStore,
} from "@app/auth";
import { buildApp } from "./app";
import type { AuthContext } from "./auth-context";
import { createInMemoryVenueAccountStore } from "./venue-accounts/memory-store";
import { createInMemoryJournalStore } from "./journal/memory-store";
import type { JournalStore } from "./journal/store";

const account = privateKeyToAccount(
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
);
const CHAIN_ID = 137;

function inMemoryAuth(): AuthContext {
  const users = createInMemoryUserStore();
  const audit = createInMemoryAuditSink();
  return {
    auth: new AuthService(
      { nonces: createInMemoryNonceStore(), users, sessions: createInMemorySessionStore(), audit },
      { pepper: "p" },
    ),
    link: new LinkService({ linkTokens: createInMemoryLinkTokenStore(), users, audit }, { pepper: "p" }),
    domain: "localhost:3000",
  };
}

async function seedJournal(store: JournalStore, userId: string): Promise<void> {
  await store.create(userId, {
    venueAccountId: "va_1",
    venue: "POLYMARKET",
    externalMarketId: "m1",
    externalTradeId: "t1",
    side: "BUY",
    quantity: "100",
    entryPrice: "0.4",
    exitPrice: "0.6",
    realizedPnl: "20",
    fee: "1",
    openedAt: "2026-07-01T00:00:00Z",
    closedAt: "2026-07-01T02:00:00Z",
    strategyTag: "Momentum",
    source: "MOCK",
  });
  await store.create(userId, {
    venueAccountId: "va_1",
    venue: "POLYMARKET",
    externalMarketId: "m2",
    externalTradeId: "t2",
    side: "BUY",
    quantity: "50",
    entryPrice: "0.5",
    exitPrice: "0.3",
    realizedPnl: "-10",
    fee: "0.5",
    openedAt: "2026-07-02T00:00:00Z",
    closedAt: "2026-07-02T01:00:00Z",
    strategyTag: "News",
    source: "MOCK",
  });
}

describe("portfolio, journal, analytics", () => {
  let app: FastifyInstance;
  let cookie: string;
  let userId: string;
  const journalStore = createInMemoryJournalStore();

  beforeAll(async () => {
    const env = loadEnv({
      NODE_ENV: "test",
      APP_URL: "http://localhost:3000",
      DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/trading_terminal",
    } as NodeJS.ProcessEnv);
    const venues = new VenueAdapterRegistry();
    venues.register(new MockVenueAdapter({ venue: "POLYMARKET" }));
    app = await buildApp({
      env,
      databaseProbe: async () => true,
      authContext: inMemoryAuth(),
      venues,
      venueAccountStore: createInMemoryVenueAccountStore(),
      journalStore,
    });

    const nonceRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/wallet/nonce",
      payload: { walletAddress: account.address, chainId: CHAIN_ID },
    });
    const { message, nonce } = nonceRes.json();
    const signature = await account.signMessage({ message });
    const verifyRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/wallet/verify",
      payload: { walletAddress: account.address, chainId: CHAIN_ID, nonce, signature },
    });
    cookie = verifyRes.cookies.find((c) => c.name === "tt_session")!.value;
    userId = verifyRes.json().userId;
    await seedJournal(journalStore, userId);
  });

  afterAll(async () => {
    await app.close();
  });

  it("creates a venue account and aggregates a live portfolio", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/v1/venue-accounts",
      cookies: { tt_session: cookie },
      payload: { venue: "POLYMARKET", displayName: "Main", walletAddress: account.address },
    });
    expect(created.statusCode).toBe(201);

    const portfolio = await app.inject({
      method: "GET",
      url: "/api/v1/portfolio",
      cookies: { tt_session: cookie },
    });
    expect(portfolio.statusCode).toBe(200);
    // MockVenueAdapter reports equity "1000".
    expect(portfolio.json().totalEquity).toBe("1000");
    expect(portfolio.json().data).toHaveLength(1);
    expect(portfolio.json().data[0].portfolio.venue).toBe("POLYMARKET");
  });

  it("lists journal entries and updates a tag/note", async () => {
    const list = await app.inject({
      method: "GET",
      url: "/api/v1/journal",
      cookies: { tt_session: cookie },
    });
    expect(list.json().data.length).toBe(2);
    const id = list.json().data.find((e: { externalMarketId: string }) => e.externalMarketId === "m1")?.id
      ?? list.json().data[0].id;

    const patched = await app.inject({
      method: "PATCH",
      url: `/api/v1/journal/${id}`,
      cookies: { tt_session: cookie },
      payload: { userNotes: "Good read", strategyTag: "Hedge" },
    });
    expect(patched.statusCode).toBe(200);
    expect(patched.json().data.userNotes).toBe("Good read");
    expect(patched.json().data.strategyTag).toBe("Hedge");
  });

  it("computes deterministic analytics from the journal", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/v1/analytics/summary",
      cookies: { tt_session: cookie },
    });
    expect(res.statusCode).toBe(200);
    const s = res.json().data;
    expect(s.tradeCount).toBe(2);
    expect(s.realizedPnl).toBe("10"); // 20 - 10
    expect(s.wins).toBe(1);
    expect(s.losses).toBe(1);
    expect(s.winRatePercent).toBe("50");
    expect(s.feesPaid).toBe("1.5");
  });

  it("groups analytics by entry-price range", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/v1/analytics/by-entry-range",
      cookies: { tt_session: cookie },
    });
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.json().data)).toBe(true);
  });

  it("requires auth for portfolio", async () => {
    const res = await app.inject({ method: "GET", url: "/api/v1/portfolio" });
    expect(res.statusCode).toBe(401);
  });
});
