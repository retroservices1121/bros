import type { Prisma, PrismaClient } from "@app/database";
import { createHash } from "node:crypto";
import type {
  AuditSink,
  IdentityProvider,
  LinkTokenStore,
  NonceStore,
  SessionStore,
  UserStore,
  WalletLinkInput,
  WalletNonceRecord,
} from "./ports";

/** Prisma-backed adapters for the auth ports. */

export function createPrismaNonceStore(prisma: PrismaClient): NonceStore {
  return {
    async create(record) {
      await prisma.walletAuthNonce.create({
        data: {
          walletAddress: record.walletAddress,
          nonce: record.nonce,
          domain: record.domain,
          chainId: record.chainId,
          issuedAt: record.issuedAt,
          expiresAt: record.expiresAt,
        },
      });
    },
    async findByNonce(nonce): Promise<WalletNonceRecord | null> {
      const row = await prisma.walletAuthNonce.findUnique({ where: { nonce } });
      if (!row) return null;
      return {
        walletAddress: row.walletAddress,
        nonce: row.nonce,
        domain: row.domain,
        chainId: row.chainId,
        issuedAt: row.issuedAt,
        expiresAt: row.expiresAt,
        consumedAt: row.consumedAt,
      };
    },
    async consume(nonce, at) {
      await prisma.walletAuthNonce.update({
        where: { nonce },
        data: { consumedAt: at },
      });
    },
  };
}

export function createPrismaUserStore(prisma: PrismaClient): UserStore {
  return {
    async findUserIdByWallet(walletAddress, chainId) {
      const link = await prisma.walletLink.findUnique({
        where: { walletAddress_chainId: { walletAddress, chainId } },
        select: { userId: true },
      });
      return link?.userId ?? null;
    },
    async createUser() {
      const user = await prisma.user.create({ data: {} });
      return user.id;
    },
    async linkWallet(input: WalletLinkInput) {
      await prisma.walletLink.create({
        data: {
          userId: input.userId,
          walletAddress: input.walletAddress,
          chainId: input.chainId,
          walletType: input.walletType ?? null,
          signatureVerifiedAt: input.verifiedAt,
        },
      });
    },
    async findUserIdByIdentity(provider: IdentityProvider, externalUserId) {
      const link = await prisma.identityLink.findUnique({
        where: { provider_externalUserId: { provider, externalUserId } },
        select: { userId: true },
      });
      return link?.userId ?? null;
    },
    async linkIdentity(userId, provider: IdentityProvider, externalUserId) {
      await prisma.identityLink.create({
        data: { userId, provider, externalUserId },
      });
    },
  };
}

export function createPrismaSessionStore(prisma: PrismaClient): SessionStore {
  return {
    async create(input) {
      const session = await prisma.applicationSession.create({
        data: {
          userId: input.userId,
          tokenHash: input.tokenHash,
          expiresAt: input.expiresAt,
          userAgent: input.userAgent ?? null,
          ipHash: input.ipHash ?? null,
        },
      });
      return session.id;
    },
    async findByTokenHash(tokenHash) {
      const row = await prisma.applicationSession.findUnique({
        where: { tokenHash },
        select: { id: true, userId: true, expiresAt: true, revokedAt: true },
      });
      return row ?? null;
    },
    async revoke(tokenHash, at) {
      await prisma.applicationSession.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: at },
      });
    },
  };
}

export function createPrismaLinkTokenStore(prisma: PrismaClient): LinkTokenStore {
  return {
    async create(input) {
      await prisma.botLinkToken.create({
        data: {
          userId: input.userId,
          provider: input.provider,
          tokenHash: input.tokenHash,
          expiresAt: input.expiresAt,
        },
      });
    },
    async findByTokenHash(tokenHash) {
      const row = await prisma.botLinkToken.findUnique({
        where: { tokenHash },
        select: { userId: true, provider: true, expiresAt: true, consumedAt: true },
      });
      if (!row) return null;
      return {
        userId: row.userId,
        provider: row.provider,
        expiresAt: row.expiresAt,
        consumedAt: row.consumedAt,
      };
    },
    async consume(tokenHash, at) {
      await prisma.botLinkToken.update({
        where: { tokenHash },
        data: { consumedAt: at },
      });
    },
  };
}

export function createPrismaAuditSink(prisma: PrismaClient): AuditSink {
  return {
    async record(entry) {
      await prisma.auditEvent.create({
        data: {
          userId: entry.userId ?? null,
          action: entry.action,
          correlationId: entry.correlationId ?? null,
          detailJson: entry.detail
            ? (sanitizeDetail(entry.detail) as Prisma.InputJsonValue)
            : undefined,
        },
      });
    },
  };
}

/** Defensive: never persist obviously-sensitive keys into audit detail. */
const FORBIDDEN_DETAIL_KEYS = new Set([
  "privateKey",
  "seed",
  "mnemonic",
  "secret",
  "passphrase",
  "apiKey",
  "signature",
  "signedPayload",
  "token",
  "password",
]);

function sanitizeDetail(detail: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(detail)) {
    out[key] = FORBIDDEN_DETAIL_KEYS.has(key) ? "[REDACTED]" : value;
  }
  return out;
}

/** Hash an IP for storage (never store raw IP). */
export function hashIp(ip: string, pepper: string): string {
  return createHash("sha256").update(pepper).update(":ip:").update(ip).digest("hex").slice(0, 32);
}
