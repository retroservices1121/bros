import type { Env } from "@app/config";
import { prisma } from "@app/database";
import {
  AuthService,
  LinkService,
  createPrismaAuditSink,
  createPrismaLinkTokenStore,
  createPrismaNonceStore,
  createPrismaSessionStore,
  createPrismaUserStore,
} from "@app/auth";

/** The auth/link services plus derived request-signing domain. */
export interface AuthContext {
  auth: AuthService;
  link: LinkService;
  /** Host used in the wallet login message (from APP_URL). */
  domain: string;
}

/** Build the production auth context backed by Prisma. */
export function createAuthContext(env: Env): AuthContext {
  const users = createPrismaUserStore(prisma);
  const audit = createPrismaAuditSink(prisma);
  const auth = new AuthService(
    {
      nonces: createPrismaNonceStore(prisma),
      users,
      sessions: createPrismaSessionStore(prisma),
      audit,
    },
    { pepper: env.ACTION_TOKEN_PEPPER },
  );
  const link = new LinkService(
    { linkTokens: createPrismaLinkTokenStore(prisma), users, audit },
    { pepper: env.ACTION_TOKEN_PEPPER },
  );
  return { auth, link, domain: new URL(env.APP_URL).host };
}
