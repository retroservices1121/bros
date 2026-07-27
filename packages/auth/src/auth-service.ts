import { AuthError } from "./errors";
import { generateToken, hashToken } from "./tokens";
import {
  buildLoginMessage,
  canonicalAddressKey,
  normalizeAddress,
  verifyWalletSignature,
} from "./wallet";
import type { AuditSink, Clock, NonceStore, SessionStore, UserStore } from "./ports";
import { systemClock } from "./ports";

export interface AuthServiceConfig {
  /** Secret pepper mixed into token hashes (from env ACTION_TOKEN_PEPPER). */
  pepper: string;
  /** Nonce validity window in ms (default 5 min). */
  nonceTtlMs?: number;
  /** Session validity window in ms (default 7 days). */
  sessionTtlMs?: number;
}

export interface AuthServiceDeps {
  nonces: NonceStore;
  users: UserStore;
  sessions: SessionStore;
  audit: AuditSink;
  clock?: Clock;
  generateRawToken?: () => string;
}

export interface IssueNonceInput {
  walletAddress: string;
  chainId: number;
  domain: string;
}

export interface IssueNonceResult {
  message: string;
  nonce: string;
  issuedAt: string;
  expiresAt: string;
}

export interface VerifyWalletInput {
  walletAddress: string;
  chainId: number;
  signature: string;
  userAgent?: string;
  ipHash?: string;
  correlationId?: string;
}

export interface VerifyWalletResult {
  sessionToken: string;
  userId: string;
  expiresAt: string;
  isNewUser: boolean;
}

const DEFAULT_NONCE_TTL_MS = 5 * 60 * 1000;
const DEFAULT_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Non-custodial wallet authentication (README 10.1, 10.2). Wallet address is
 * NOT sufficient identity on its own — a signed nonce proves control.
 */
export class AuthService {
  private readonly clock: Clock;
  private readonly nonceTtlMs: number;
  private readonly sessionTtlMs: number;
  private readonly newToken: () => string;

  constructor(
    private readonly deps: AuthServiceDeps,
    private readonly config: AuthServiceConfig,
  ) {
    this.clock = deps.clock ?? systemClock;
    this.nonceTtlMs = config.nonceTtlMs ?? DEFAULT_NONCE_TTL_MS;
    this.sessionTtlMs = config.sessionTtlMs ?? DEFAULT_SESSION_TTL_MS;
    this.newToken = deps.generateRawToken ?? (() => generateToken(32));
  }

  async issueWalletNonce(input: IssueNonceInput): Promise<IssueNonceResult> {
    const address = normalizeAddress(input.walletAddress);
    const now = this.clock.now();
    const issuedAt = now.toISOString();
    const expiresAt = new Date(now.getTime() + this.nonceTtlMs);
    const nonce = this.newToken();

    await this.deps.nonces.create({
      walletAddress: canonicalAddressKey(address),
      nonce,
      domain: input.domain,
      chainId: input.chainId,
      issuedAt: now,
      expiresAt,
    });

    const message = buildLoginMessage({
      domain: input.domain,
      walletAddress: address,
      chainId: input.chainId,
      nonce,
      issuedAt,
    });

    return { message, nonce, issuedAt, expiresAt: expiresAt.toISOString() };
  }

  async verifyWallet(input: VerifyWalletInput & { nonce: string }): Promise<VerifyWalletResult> {
    const address = normalizeAddress(input.walletAddress);
    const addressKey = canonicalAddressKey(address);
    const now = this.clock.now();

    const record = await this.deps.nonces.findByNonce(input.nonce);
    if (!record || record.walletAddress !== addressKey || record.chainId !== input.chainId) {
      throw new AuthError("NONCE_NOT_FOUND", "Login nonce not found");
    }
    if (record.consumedAt) {
      throw new AuthError("NONCE_CONSUMED", "Login nonce already used");
    }
    if (record.expiresAt.getTime() <= now.getTime()) {
      throw new AuthError("NONCE_EXPIRED", "Login nonce expired");
    }

    const message = buildLoginMessage({
      domain: record.domain,
      walletAddress: address,
      chainId: record.chainId,
      nonce: record.nonce,
      issuedAt: record.issuedAt.toISOString(),
    });

    const valid = await verifyWalletSignature({
      walletAddress: address,
      message,
      signature: input.signature,
    });
    if (!valid) {
      throw new AuthError("INVALID_SIGNATURE", "Signature did not match wallet address");
    }

    // Rotate (consume) the nonce immediately after a successful verification.
    await this.deps.nonces.consume(record.nonce, now);

    let userId = await this.deps.users.findUserIdByWallet(addressKey, input.chainId);
    const isNewUser = userId === null;
    if (!userId) {
      userId = await this.deps.users.createUser();
      await this.deps.users.linkWallet({
        userId,
        walletAddress: addressKey,
        chainId: input.chainId,
        verifiedAt: now,
      });
    }

    const { token, expiresAt } = await this.createSession(userId, now, {
      userAgent: input.userAgent,
      ipHash: input.ipHash,
    });

    await this.deps.audit.record({
      userId,
      action: isNewUser ? "wallet.link" : "wallet.login",
      correlationId: input.correlationId,
      detail: { chainId: input.chainId },
    });

    return { sessionToken: token, userId, expiresAt: expiresAt.toISOString(), isNewUser };
  }

  async authenticate(sessionToken: string): Promise<{ userId: string } | null> {
    const tokenHash = hashToken(sessionToken, this.config.pepper);
    const session = await this.deps.sessions.findByTokenHash(tokenHash);
    if (!session || session.revokedAt) return null;
    if (session.expiresAt.getTime() <= this.clock.now().getTime()) return null;
    return { userId: session.userId };
  }

  async logout(sessionToken: string): Promise<void> {
    const tokenHash = hashToken(sessionToken, this.config.pepper);
    await this.deps.sessions.revoke(tokenHash, this.clock.now());
  }

  private async createSession(
    userId: string,
    now: Date,
    meta: { userAgent?: string; ipHash?: string },
  ): Promise<{ token: string; expiresAt: Date }> {
    const token = this.newToken();
    const tokenHash = hashToken(token, this.config.pepper);
    const expiresAt = new Date(now.getTime() + this.sessionTtlMs);
    await this.deps.sessions.create({
      userId,
      tokenHash,
      expiresAt,
      ...(meta.userAgent !== undefined ? { userAgent: meta.userAgent } : {}),
      ...(meta.ipHash !== undefined ? { ipHash: meta.ipHash } : {}),
    });
    return { token, expiresAt };
  }
}
