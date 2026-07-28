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
import { createInMemoryAlertStore } from "./alerts/memory-store";
import { createInMemoryNotifications } from "./notifications/memory";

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

describe("alerts + notifications", () => {
  let app: FastifyInstance;
  let cookie: string;

  beforeAll(async () => {
    const env = loadEnv({
      NODE_ENV: "test",
      APP_URL: "http://localhost:3000",
      DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/trading_terminal",
    } as NodeJS.ProcessEnv);
    const notifications = createInMemoryNotifications();
    app = await buildApp({
      env,
      databaseProbe: async () => true,
      authContext: inMemoryAuth(),
      alertStore: createInMemoryAlertStore(),
      notificationStore: notifications.store,
      notifier: notifications.notifier,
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
  });

  afterAll(async () => {
    await app.close();
  });

  it("requires auth to list alerts", async () => {
    const res = await app.inject({ method: "GET", url: "/api/v1/alerts" });
    expect(res.statusCode).toBe(401);
  });

  it("creates, lists, patches, and deletes an alert", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/v1/alerts",
      cookies: { tt_session: cookie },
      payload: {
        venue: "POLYMARKET",
        externalMarketId: "m1",
        externalOutcomeId: "yes",
        type: "PRICE_ABOVE",
        threshold: "0.6",
        marketTitle: "Will X happen?",
        channels: { web: true, discord: true, telegram: false },
      },
    });
    expect(created.statusCode).toBe(201);
    const id = created.json().data.id;
    expect(created.json().data.type).toBe("PRICE_ABOVE");

    const list = await app.inject({
      method: "GET",
      url: "/api/v1/alerts",
      cookies: { tt_session: cookie },
    });
    expect(list.json().data).toHaveLength(1);

    const patched = await app.inject({
      method: "PATCH",
      url: `/api/v1/alerts/${id}`,
      cookies: { tt_session: cookie },
      payload: { isEnabled: false, threshold: "0.7" },
    });
    expect(patched.json().data.isEnabled).toBe(false);
    expect(patched.json().data.threshold).toBe("0.7");

    const deleted = await app.inject({
      method: "DELETE",
      url: `/api/v1/alerts/${id}`,
      cookies: { tt_session: cookie },
    });
    expect(deleted.statusCode).toBe(200);
  });

  it("test-delivers to enabled channels and shows up in the notification feed", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/v1/alerts",
      cookies: { tt_session: cookie },
      payload: {
        venue: "POLYMARKET",
        externalMarketId: "m2",
        type: "PRICE_BELOW",
        threshold: "0.3",
        marketTitle: "Another market",
        channels: { web: true, discord: false, telegram: true },
      },
    });
    const id = created.json().data.id;

    const tested = await app.inject({
      method: "POST",
      url: `/api/v1/alerts/${id}/test`,
      cookies: { tt_session: cookie },
    });
    expect(tested.statusCode).toBe(200);
    expect(tested.json().channels).toEqual(["WEB", "TELEGRAM"]);

    const feed = await app.inject({
      method: "GET",
      url: "/api/v1/notifications",
      cookies: { tt_session: cookie },
    });
    expect(feed.json().data.length).toBeGreaterThanOrEqual(2); // WEB + TELEGRAM rows
    expect(feed.json().unread).toBeGreaterThanOrEqual(1);

    // Mark all read.
    const readAll = await app.inject({
      method: "POST",
      url: "/api/v1/notifications/read-all",
      cookies: { tt_session: cookie },
    });
    expect(readAll.json().ok).toBe(true);

    const after = await app.inject({
      method: "GET",
      url: "/api/v1/notifications",
      cookies: { tt_session: cookie },
    });
    expect(after.json().unread).toBe(0);
  });
});
