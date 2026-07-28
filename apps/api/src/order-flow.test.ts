import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { privateKeyToAccount } from "viem/accounts";
import { loadEnv } from "@app/config";
import { MockVenueAdapter, VenueAdapterRegistry } from "@app/venue-core";
import {
  AuthService,
  LinkService,
  createInMemoryAuditSink as createAuthAudit,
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
import { createAccountResolver, createAdapterResolver, createLiveMarketPort } from "./signing/context";

const account = privateKeyToAccount(
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
);
const CHAIN_ID = 137;
const INTERNAL_SECRET = "internal-secret-value-for-tests-123456";

function inMemoryAuth(): AuthContext {
  const users = createInMemoryUserStore();
  const audit = createAuthAudit();
  return {
    auth: new AuthService(
      { nonces: createInMemoryNonceStore(), users, sessions: createInMemorySessionStore(), audit },
      { pepper: "p" },
    ),
    link: new LinkService({ linkTokens: createInMemoryLinkTokenStore(), users, audit }, { pepper: "p" }),
    domain: "localhost:3000",
  };
}

function buildOrderFlow(registry: VenueAdapterRegistry, accounts: VenueAccountStore): OrderFlowService {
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
    },
    { pepper: "flow-pepper", appUrl: "http://localhost:3000" },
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
  outcomeLabel: "Yes",
};

const SIGNED = { signature: "0xsig", signerAddress: "0xabc", chainId: 137 };

describe("non-custodial order flow", () => {
  let app: FastifyInstance;
  let cookie: string;
  let userId = "";
  let venueAccountId = "";

  beforeAll(async () => {
    const env = loadEnv({
      NODE_ENV: "test",
      APP_URL: "http://localhost:3000",
      DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/trading_terminal",
      INTERNAL_SERVICE_SECRET: INTERNAL_SECRET,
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
      orderFlow: buildOrderFlow(registry, accounts),
      identityResolver: { resolveUserId: async () => userId },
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

  async function createDraft(): Promise<string> {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/order-drafts",
      cookies: { tt_session: cookie },
      payload: { ...DRAFT, venueAccountId },
    });
    expect(res.statusCode).toBe(201);
    return res.json().data.id;
  }

  it("web flow: draft -> signing request -> submit", async () => {
    const draftId = await createDraft();

    const signing = await app.inject({
      method: "POST",
      url: `/api/v1/order-drafts/${draftId}/create-signing-request`,
      cookies: { tt_session: cookie },
    });
    expect(signing.statusCode).toBe(200);
    const { token, confirmUrl } = signing.json().data;
    expect(confirmUrl).toContain("/trade/confirm/");

    const view = await app.inject({
      method: "GET",
      url: `/api/v1/order-drafts/by-token/${token}`,
      cookies: { tt_session: cookie },
    });
    expect(view.json().data.requiresReview).toBe(false);

    const submit = await app.inject({
      method: "POST",
      url: `/api/v1/order-drafts/${draftId}/submit-signed`,
      cookies: { tt_session: cookie },
      payload: { token, signedPayload: SIGNED, idempotencyKey: "web-1" },
    });
    expect(submit.statusCode).toBe(200);
    expect(submit.json().data.status).toBe("SUBMITTED");
  });

  it("duplicate submit with the same idempotency key submits once", async () => {
    const draftId = await createDraft();
    const signing = await app.inject({
      method: "POST",
      url: `/api/v1/order-drafts/${draftId}/create-signing-request`,
      cookies: { tt_session: cookie },
    });
    const { token } = signing.json().data;

    const first = await app.inject({
      method: "POST",
      url: `/api/v1/order-drafts/${draftId}/submit-signed`,
      cookies: { tt_session: cookie },
      payload: { token, signedPayload: SIGNED, idempotencyKey: "dup-key" },
    });
    const second = await app.inject({
      method: "POST",
      url: `/api/v1/order-drafts/${draftId}/submit-signed`,
      cookies: { tt_session: cookie },
      payload: { token, signedPayload: SIGNED, idempotencyKey: "dup-key" },
    });
    expect(first.json().data.idempotent).toBe(false);
    expect(second.json().data.idempotent).toBe(true);
    expect(second.json().data.externalOrderId).toBe(first.json().data.externalOrderId);
  });

  it("rejects an unsigned submission", async () => {
    const draftId = await createDraft();
    const signing = await app.inject({
      method: "POST",
      url: `/api/v1/order-drafts/${draftId}/create-signing-request`,
      cookies: { tt_session: cookie },
    });
    const { token } = signing.json().data;
    const res = await app.inject({
      method: "POST",
      url: `/api/v1/order-drafts/${draftId}/submit-signed`,
      cookies: { tt_session: cookie },
      payload: { token, signedPayload: { signature: "" }, idempotencyKey: "bad-1" },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("SIGNATURE_INVALID");
  });

  it("requires auth to create a draft", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/order-drafts",
      payload: { ...DRAFT, venueAccountId },
    });
    expect(res.statusCode).toBe(401);
  });

  it("bot can initiate a draft and receive a secure confirmation URL", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/internal/order-drafts",
      headers: { "x-internal-secret": INTERNAL_SECRET },
      payload: {
        provider: "DISCORD",
        externalUserId: "discord-1",
        draft: { ...DRAFT, venueAccountId },
      },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().data.confirmUrl).toContain("/trade/confirm/");
    expect(res.json().data.review.estimatedShares).toBeDefined();
  });

  it("rejects bot initiation without the service secret", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/internal/order-drafts",
      payload: { provider: "DISCORD", externalUserId: "discord-1", draft: { ...DRAFT, venueAccountId } },
    });
    expect(res.statusCode).toBe(401);
  });
});
