import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { privateKeyToAccount } from "viem/accounts";
import { loadEnv } from "@app/config";
import { MockVenueAdapter, VenueAdapterRegistry } from "@app/venue-core";
import {
  AuthService,
  LinkService,
  createInMemoryAuditSink as authAudit,
  createInMemoryLinkTokenStore,
  createInMemoryNonceStore,
  createInMemorySessionStore,
  createInMemoryUserStore,
} from "@app/auth";
import {
  OrderFlowService,
  createInMemoryAuditSink,
  createInMemoryDraftStore,
  createInMemoryIdempotencyStore,
  createInMemoryReceiptStore,
  createInMemorySecureTokenStore,
} from "@app/signing";
import { buildApp } from "./app";
import type { AuthContext } from "./auth-context";
import { createInMemoryVenueAccountStore } from "./venue-accounts/memory-store";
import type { VenueAccountStore } from "./venue-accounts/store";
import { createInMemoryRiskPolicyStore, type RiskPolicyStore } from "./risk/store";
import { createInMemoryChallengeStore } from "./challenges/memory-store";
import { createAccountResolver, createAdapterResolver, createLiveMarketPort } from "./signing/context";
import { createRiskValidator } from "./signing/risk-validator";

const account = privateKeyToAccount(
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
);
const CHAIN_ID = 137;

function inMemoryAuth(): AuthContext {
  const users = createInMemoryUserStore();
  const audit = authAudit();
  return {
    auth: new AuthService(
      { nonces: createInMemoryNonceStore(), users, sessions: createInMemorySessionStore(), audit },
      { pepper: "p" },
    ),
    link: new LinkService({ linkTokens: createInMemoryLinkTokenStore(), users, audit }, { pepper: "p" }),
    domain: "localhost:3000",
  };
}

function buildOrderFlow(
  registry: VenueAdapterRegistry,
  accounts: VenueAccountStore,
  risk: RiskPolicyStore,
): OrderFlowService {
  return new OrderFlowService(
    {
      drafts: createInMemoryDraftStore(),
      tokens: createInMemorySecureTokenStore(),
      idempotency: createInMemoryIdempotencyStore(),
      receipts: createInMemoryReceiptStore(),
      audit: createInMemoryAuditSink(),
      accounts: createAccountResolver(accounts),
      liveMarket: createLiveMarketPort(registry),
      adapters: createAdapterResolver(registry),
      validator: createRiskValidator(risk),
    },
    { pepper: "flow", appUrl: "http://localhost:3000" },
  );
}

const DRAFT = {
  venue: "POLYMARKET",
  instrumentType: "PREDICTION_BINARY",
  externalMarketId: "mock-election-2028",
  externalOutcomeId: "yes",
  side: "BUY",
  orderType: "LIMIT",
  amountType: "USD",
  amount: "40",
  limitPrice: "0.52",
  marketTitle: "Will Candidate A win?",
};

describe("risk policy + challenge mode", () => {
  let app: FastifyInstance;
  let cookie: string;
  let venueAccountId = "";
  const risk = createInMemoryRiskPolicyStore();

  beforeAll(async () => {
    const env = loadEnv({
      NODE_ENV: "test",
      APP_URL: "http://localhost:3000",
      DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/trading_terminal",
    } as NodeJS.ProcessEnv);
    const registry = new VenueAdapterRegistry();
    registry.register(new MockVenueAdapter({ venue: "POLYMARKET" }));
    const accounts = createInMemoryVenueAccountStore();

    app = await buildApp({
      env,
      databaseProbe: async () => true,
      authContext: inMemoryAuth(),
      venues: registry,
      venueAccountStore: accounts,
      riskPolicyStore: risk,
      challengeStore: createInMemoryChallengeStore(),
      orderFlow: buildOrderFlow(registry, accounts, risk),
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

    const va = await app.inject({
      method: "POST",
      url: "/api/v1/venue-accounts",
      cookies: { tt_session: cookie },
      payload: { venue: "POLYMARKET", displayName: "Main", walletAddress: account.address },
    });
    venueAccountId = va.json().data.id;
  });

  afterAll(async () => {
    await app.close();
  });

  async function createDraftAndSign(): Promise<number> {
    const created = await app.inject({
      method: "POST",
      url: "/api/v1/order-drafts",
      cookies: { tt_session: cookie },
      payload: { ...DRAFT, venueAccountId },
    });
    const id = created.json().data.id;
    const signing = await app.inject({
      method: "POST",
      url: `/api/v1/order-drafts/${id}/create-signing-request`,
      cookies: { tt_session: cookie },
    });
    return signing.statusCode;
  }

  it("sets and reads a risk policy", async () => {
    const put = await app.inject({
      method: "PUT",
      url: "/api/v1/risk/policy",
      cookies: { tt_session: cookie },
      payload: { maxOrderUsd: "10", blockOnViolation: true },
    });
    expect(put.statusCode).toBe(200);
    const get = await app.inject({
      method: "GET",
      url: "/api/v1/risk/policy",
      cookies: { tt_session: cookie },
    });
    expect(get.json().data.maxOrderUsd).toBe("10");
  });

  it("BLOCKs an order that violates the risk policy (403)", async () => {
    // maxOrderUsd is "10" from the previous test; the $40 order's max loss exceeds it.
    expect(await createDraftAndSign()).toBe(403);
  });

  it("ALLOWs the order after raising the limit", async () => {
    await app.inject({
      method: "PUT",
      url: "/api/v1/risk/policy",
      cookies: { tt_session: cookie },
      payload: { maxOrderUsd: "1000", blockOnViolation: true },
    });
    expect(await createDraftAndSign()).toBe(200);
  });

  it("creates a challenge and versions rule changes", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/v1/challenges",
      cookies: { tt_session: cookie },
      payload: {
        provider: "FUNDING_PREDICTS",
        displayName: "10k Challenge",
        startingBalance: "10000",
        rules: { profitTarget: "1000", maxDailyLoss: "200", maxOverallDrawdown: "500", consistencyLimitPercent: "40" },
      },
    });
    expect(created.statusCode).toBe(201);
    expect(created.json().data.rules.version).toBe(1);
    const id = created.json().data.id;

    const patched = await app.inject({
      method: "PATCH",
      url: `/api/v1/challenges/${id}`,
      cookies: { tt_session: cookie },
      payload: { profitTarget: "1500", maxDailyLoss: "300" },
    });
    expect(patched.json().data.rules.version).toBe(2);
    expect(patched.json().data.rules.profitTarget).toBe("1500");
  });

  it("calculates safe size and a summary", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/v1/challenges",
      cookies: { tt_session: cookie },
      payload: {
        provider: "FUNDING_PREDICTS",
        displayName: "Safe-size test",
        startingBalance: "10000",
        rules: { profitTarget: "1000", maxOverallDrawdown: "500", consistencyLimitPercent: "40" },
      },
    });
    const id = created.json().data.id;

    const safe = await app.inject({
      method: "POST",
      url: `/api/v1/challenges/${id}/calculate-safe-size`,
      cookies: { tt_session: cookie },
      payload: {
        currentChallengeProfit: "600",
        bestProfitableDay: "200",
        totalPositiveProfit: "600",
        currentDayPnl: "0",
        proposedStake: "100",
        potentialProfit: "100",
        potentialLoss: "600",
        remainingDailyLoss: "1000",
        remainingDrawdown: "500",
      },
    });
    expect(safe.statusCode).toBe(200);
    expect(safe.json().data.decision).toBe("BLOCK"); // loss 600 > remaining drawdown 500

    const summary = await app.inject({
      method: "GET",
      url: `/api/v1/challenges/${id}/summary`,
      cookies: { tt_session: cookie },
    });
    expect(summary.statusCode).toBe(200);
    expect(summary.json().data.status).toBeDefined();
  });
});
