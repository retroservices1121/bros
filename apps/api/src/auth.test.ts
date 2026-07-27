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

const TEST_PK = "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d";
const account = privateKeyToAccount(TEST_PK);
const CHAIN_ID = 137;
const INTERNAL_SECRET = "test-internal-secret-value-1234567890";

function buildInMemoryContext(): AuthContext {
  const users = createInMemoryUserStore();
  const audit = createInMemoryAuditSink();
  const auth = new AuthService(
    {
      nonces: createInMemoryNonceStore(),
      users,
      sessions: createInMemorySessionStore(),
      audit,
    },
    { pepper: "test-pepper" },
  );
  const link = new LinkService(
    { linkTokens: createInMemoryLinkTokenStore(), users, audit },
    { pepper: "test-pepper" },
  );
  return { auth, link, domain: "localhost:3000" };
}

describe("M1 identity — HTTP end to end", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    const env = loadEnv({
      NODE_ENV: "test",
      APP_URL: "http://localhost:3000",
      DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/trading_terminal",
      INTERNAL_SERVICE_SECRET: INTERNAL_SECRET,
    } as NodeJS.ProcessEnv);
    app = await buildApp({ env, databaseProbe: async () => true, authContext: buildInMemoryContext() });
  });

  afterAll(async () => {
    await app.close();
  });

  it("wallet login + Discord link flow, no private key ever sent to server", async () => {
    // 1. Request a nonce.
    const nonceRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/wallet/nonce",
      payload: { walletAddress: account.address, chainId: CHAIN_ID },
    });
    expect(nonceRes.statusCode).toBe(200);
    const { message, nonce } = nonceRes.json();
    expect(message).toContain("Nonce:");

    // 2. Sign the message client-side (private key stays with the wallet).
    const signature = await account.signMessage({ message });

    // 3. Verify — server sets an httpOnly session cookie.
    const verifyRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/wallet/verify",
      payload: { walletAddress: account.address, chainId: CHAIN_ID, nonce, signature },
    });
    expect(verifyRes.statusCode).toBe(200);
    expect(verifyRes.json().isNewUser).toBe(true);
    const sessionCookie = verifyRes.cookies.find((c) => c.name === "tt_session");
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie!.httpOnly).toBe(true);
    const token = sessionCookie!.value;

    // 4. Session endpoint recognizes the cookie.
    const sessionRes = await app.inject({
      method: "GET",
      url: "/api/v1/auth/session",
      cookies: { tt_session: token },
    });
    expect(sessionRes.json().authenticated).toBe(true);

    // 5. Authenticated: issue a Discord link code.
    const linkRes = await app.inject({
      method: "POST",
      url: "/api/v1/integrations/discord/link-token",
      cookies: { tt_session: token },
    });
    expect(linkRes.statusCode).toBe(200);
    const { code } = linkRes.json();
    expect(code).toMatch(/^[A-Z2-9]{8}$/);

    // 6. Bot completes the link via the internal endpoint (service secret).
    const completeRes = await app.inject({
      method: "POST",
      url: "/api/v1/internal/integrations/complete",
      headers: { "x-internal-secret": INTERNAL_SECRET },
      payload: { provider: "DISCORD", code, externalUserId: "discord-777" },
    });
    expect(completeRes.statusCode).toBe(200);
    expect(completeRes.json().ok).toBe(true);
  });

  it("rejects the internal endpoint without the service secret", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/internal/integrations/complete",
      payload: { provider: "DISCORD", code: "ABCDEFGH", externalUserId: "x" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("rejects integrations when unauthenticated", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/integrations/telegram/link-token",
    });
    expect(res.statusCode).toBe(401);
  });

  it("rejects a tampered signature", async () => {
    const nonceRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/wallet/nonce",
      payload: { walletAddress: account.address, chainId: CHAIN_ID },
    });
    const { nonce } = nonceRes.json();
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/auth/wallet/verify",
      payload: {
        walletAddress: account.address,
        chainId: CHAIN_ID,
        nonce,
        signature: "0xdeadbeef",
      },
    });
    expect(res.statusCode).toBe(401);
  });
});
