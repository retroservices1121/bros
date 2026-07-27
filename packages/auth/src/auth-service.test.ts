import { describe, expect, it } from "vitest";
import { privateKeyToAccount } from "viem/accounts";
import { AuthService } from "./auth-service";
import { AuthError } from "./errors";
import type { Clock } from "./ports";
import {
  createInMemoryAuditSink,
  createInMemoryNonceStore,
  createInMemorySessionStore,
  createInMemoryUserStore,
} from "./testing";

// Deterministic test wallet (well-known test key; NOT a real account).
const TEST_PK = "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d";
const account = privateKeyToAccount(TEST_PK);
const CHAIN_ID = 137;
const DOMAIN = "app.example.com";

function fixedClock(iso: string): Clock {
  return { now: () => new Date(iso) };
}

function makeService(clock: Clock) {
  const nonces = createInMemoryNonceStore();
  const users = createInMemoryUserStore();
  const sessions = createInMemorySessionStore();
  const audit = createInMemoryAuditSink();
  const service = new AuthService(
    { nonces, users, sessions, audit, clock },
    { pepper: "test-pepper", nonceTtlMs: 5 * 60 * 1000 },
  );
  return { service, nonces, users, sessions, audit };
}

describe("AuthService — wallet nonce signing", () => {
  it("issues a nonce and verifies a valid signature, creating a user + session", async () => {
    const clock = fixedClock("2026-01-01T00:00:00.000Z");
    const { service, audit } = makeService(clock);

    const { message, nonce } = await service.issueWalletNonce({
      walletAddress: account.address,
      chainId: CHAIN_ID,
      domain: DOMAIN,
    });

    const signature = await account.signMessage({ message });

    const result = await service.verifyWallet({
      walletAddress: account.address,
      chainId: CHAIN_ID,
      signature,
      nonce,
    });

    expect(result.isNewUser).toBe(true);
    expect(result.userId).toMatch(/^user_/);
    expect(result.sessionToken).toBeTruthy();

    // Session authenticates.
    const authed = await service.authenticate(result.sessionToken);
    expect(authed?.userId).toBe(result.userId);

    // Audit recorded a wallet.link (no private key material).
    expect(audit.entries.some((e) => e.action === "wallet.link")).toBe(true);
  });

  it("rejects a signature from the wrong key", async () => {
    const clock = fixedClock("2026-01-01T00:00:00.000Z");
    const { service } = makeService(clock);
    const { nonce } = await service.issueWalletNonce({
      walletAddress: account.address,
      chainId: CHAIN_ID,
      domain: DOMAIN,
    });

    const wrong = privateKeyToAccount(
      "0x0000000000000000000000000000000000000000000000000000000000000002",
    );
    const badSig = await wrong.signMessage({ message: "totally different message" });

    await expect(
      service.verifyWallet({
        walletAddress: account.address,
        chainId: CHAIN_ID,
        signature: badSig,
        nonce,
      }),
    ).rejects.toBeInstanceOf(AuthError);
  });

  it("returns the same user on a second login (no duplicate user)", async () => {
    const clock = fixedClock("2026-01-01T00:00:00.000Z");
    const { service } = makeService(clock);

    const first = await login(service);
    const second = await login(service);

    expect(first.userId).toBe(second.userId);
    expect(first.isNewUser).toBe(true);
    expect(second.isNewUser).toBe(false);
  });

  it("rejects a reused (consumed) nonce", async () => {
    const clock = fixedClock("2026-01-01T00:00:00.000Z");
    const { service } = makeService(clock);
    const { message, nonce } = await service.issueWalletNonce({
      walletAddress: account.address,
      chainId: CHAIN_ID,
      domain: DOMAIN,
    });
    const signature = await account.signMessage({ message });
    await service.verifyWallet({ walletAddress: account.address, chainId: CHAIN_ID, signature, nonce });

    await expect(
      service.verifyWallet({ walletAddress: account.address, chainId: CHAIN_ID, signature, nonce }),
    ).rejects.toMatchObject({ code: "NONCE_CONSUMED" });
  });

  it("rejects an expired nonce", async () => {
    const nonces = createInMemoryNonceStore();
    const users = createInMemoryUserStore();
    const sessions = createInMemorySessionStore();
    const audit = createInMemoryAuditSink();
    let current = new Date("2026-01-01T00:00:00.000Z");
    const clock: Clock = { now: () => current };
    const service = new AuthService(
      { nonces, users, sessions, audit, clock },
      { pepper: "p", nonceTtlMs: 60_000 },
    );

    const { message, nonce } = await service.issueWalletNonce({
      walletAddress: account.address,
      chainId: CHAIN_ID,
      domain: DOMAIN,
    });
    const signature = await account.signMessage({ message });

    // Advance clock past the TTL.
    current = new Date(current.getTime() + 120_000);

    await expect(
      service.verifyWallet({ walletAddress: account.address, chainId: CHAIN_ID, signature, nonce }),
    ).rejects.toMatchObject({ code: "NONCE_EXPIRED" });
  });

  it("logout revokes the session", async () => {
    const clock = fixedClock("2026-01-01T00:00:00.000Z");
    const { service } = makeService(clock);
    const { sessionToken, userId } = await login(service);
    expect((await service.authenticate(sessionToken))?.userId).toBe(userId);
    await service.logout(sessionToken);
    expect(await service.authenticate(sessionToken)).toBeNull();
  });

  async function login(service: AuthService) {
    const { message, nonce } = await service.issueWalletNonce({
      walletAddress: account.address,
      chainId: CHAIN_ID,
      domain: DOMAIN,
    });
    const signature = await account.signMessage({ message });
    return service.verifyWallet({
      walletAddress: account.address,
      chainId: CHAIN_ID,
      signature,
      nonce,
    });
  }
});
