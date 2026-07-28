import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { privateKeyToAccount } from "viem/accounts";
import { loadEnv } from "@app/config";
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
import { createInMemoryWatchlistStore } from "./watchlists/memory-store";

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
    link: new LinkService(
      { linkTokens: createInMemoryLinkTokenStore(), users, audit },
      { pepper: "p" },
    ),
    domain: "localhost:3000",
  };
}

describe("watchlist routes", () => {
  let app: FastifyInstance;
  let cookie: string;

  beforeAll(async () => {
    const env = loadEnv({
      NODE_ENV: "test",
      APP_URL: "http://localhost:3000",
      DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/trading_terminal",
    } as NodeJS.ProcessEnv);
    app = await buildApp({
      env,
      databaseProbe: async () => true,
      authContext: inMemoryAuth(),
      watchlistStore: createInMemoryWatchlistStore(),
    });

    // Log in to obtain a session cookie.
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
  });

  afterAll(async () => {
    await app.close();
  });

  it("requires auth", async () => {
    const res = await app.inject({ method: "GET", url: "/api/v1/watchlists" });
    expect(res.statusCode).toBe(401);
  });

  it("creates a watchlist, adds a market reference, and lists it", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/v1/watchlists",
      cookies: { tt_session: cookie },
      payload: { name: "Politics" },
    });
    expect(created.statusCode).toBe(201);
    const watchlistId = created.json().data.id;

    const added = await app.inject({
      method: "POST",
      url: `/api/v1/watchlists/${watchlistId}/items`,
      cookies: { tt_session: cookie },
      payload: {
        venue: "POLYMARKET",
        externalMarketId: "mock-election-2028",
        externalOutcomeId: "yes",
        displayTitleSnapshot: "Will Candidate A win?",
        outcomeLabelSnapshot: "Yes",
      },
    });
    expect(added.statusCode).toBe(201);

    const detail = await app.inject({
      method: "GET",
      url: `/api/v1/watchlists/${watchlistId}`,
      cookies: { tt_session: cookie },
    });
    expect(detail.statusCode).toBe(200);
    expect(detail.json().data.items).toHaveLength(1);
    expect(detail.json().data.items[0].marketReference.displayTitleSnapshot).toBe(
      "Will Candidate A win?",
    );
  });

  it("does not let a user add to a watchlist they do not own", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/watchlists/someone-elses-id/items",
      cookies: { tt_session: cookie },
      payload: {
        venue: "POLYMARKET",
        externalMarketId: "m",
        displayTitleSnapshot: "x",
      },
    });
    expect(res.statusCode).toBe(404);
  });

  it("removes an item and deletes the watchlist", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/v1/watchlists",
      cookies: { tt_session: cookie },
      payload: { name: "Temp" },
    });
    const id = created.json().data.id;
    const added = await app.inject({
      method: "POST",
      url: `/api/v1/watchlists/${id}/items`,
      cookies: { tt_session: cookie },
      payload: { venue: "POLYMARKET", externalMarketId: "m2", displayTitleSnapshot: "t" },
    });
    const itemId = added.json().data.itemId;

    const removed = await app.inject({
      method: "DELETE",
      url: `/api/v1/watchlists/${id}/items/${itemId}`,
      cookies: { tt_session: cookie },
    });
    expect(removed.statusCode).toBe(200);

    const deleted = await app.inject({
      method: "DELETE",
      url: `/api/v1/watchlists/${id}`,
      cookies: { tt_session: cookie },
    });
    expect(deleted.statusCode).toBe(200);
  });
});
