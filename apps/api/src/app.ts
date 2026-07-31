import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import {
  createFeatureFlagService,
  loadEnv,
  resolveFeatureFlags,
  type Env,
} from "@app/config";
import { checkDatabaseConnection } from "@app/database";
import type { VenueAdapterRegistry } from "@app/venue-core";
import { registerHealthRoutes } from "./routes/health";
import { registerMetaRoutes } from "./routes/meta";
import { registerAuthRoutes } from "./routes/auth";
import { registerIntegrationRoutes } from "./routes/integrations";
import { registerInternalRoutes } from "./routes/internal";
import { registerMarketRoutes } from "./routes/markets";
import { registerWatchlistRoutes } from "./routes/watchlists";
import { registerAlertRoutes } from "./routes/alerts";
import { registerNotificationRoutes } from "./routes/notifications";
import { registerVenueAccountRoutes } from "./routes/venue-accounts";
import { registerPortfolioRoutes } from "./routes/portfolio";
import { registerJournalRoutes } from "./routes/journal";
import { registerAnalyticsRoutes } from "./routes/analytics";
import { createAuthContext, type AuthContext } from "./auth-context";
import { createVenueRegistry } from "./venues";
import { createPrismaWatchlistStore } from "./watchlists/prisma-store";
import type { WatchlistStore } from "./watchlists/store";
import { createPrismaAlertStore } from "./alerts/prisma-store";
import type { AlertStore } from "./alerts/store";
import { createPrismaNotificationStore } from "./notifications/prisma-store";
import type { NotificationStore } from "./notifications/store";
import { createPrismaVenueAccountStore } from "./venue-accounts/prisma-store";
import type { VenueAccountStore } from "./venue-accounts/store";
import { createPrismaJournalStore } from "./journal/prisma-store";
import type { JournalStore } from "./journal/store";
import { registerOrderFlowRoutes } from "./routes/order-flow";
import { registerOrderFlowInternalRoutes, type IdentityResolver } from "./routes/order-flow-internal";
import { registerRiskRoutes } from "./routes/risk";
import { registerChallengeRoutes } from "./routes/challenges";
import { createOrderFlowService } from "./signing/context";
import { createPrismaRiskPolicyStore } from "./risk/prisma-store";
import type { RiskPolicyStore } from "./risk/store";
import { createPrismaChallengeStore } from "./challenges/prisma-store";
import type { ChallengeStore } from "./challenges/store";
import { createPrismaNotifier, type Notifier } from "@app/alert-engine";
import type { OrderFlowService } from "@app/signing";
import { createPrismaUserStore } from "@app/auth";
import { prisma } from "@app/database";

export interface BuildAppOptions {
  env?: Env;
  /** Injected DB readiness probe (defaults to real Prisma probe). */
  databaseProbe?: () => Promise<boolean>;
  /** Injected auth context (defaults to Prisma-backed). Tests inject fakes. */
  authContext?: AuthContext;
  /** Injected venue registry (defaults from feature flags). */
  venues?: VenueAdapterRegistry;
  /** Injected watchlist store (defaults to Prisma-backed). */
  watchlistStore?: WatchlistStore;
  /** Injected alert store (defaults to Prisma-backed). */
  alertStore?: AlertStore;
  /** Injected notification store (defaults to Prisma-backed). */
  notificationStore?: NotificationStore;
  /** Injected notifier for alert delivery (defaults to Prisma outbox). */
  notifier?: Notifier;
  /** Injected venue-account store (defaults to Prisma-backed). */
  venueAccountStore?: VenueAccountStore;
  /** Injected trade-journal store (defaults to Prisma-backed). */
  journalStore?: JournalStore;
  /** Injected order-flow service (defaults to Prisma + registry backed). */
  orderFlow?: OrderFlowService;
  /** Injected identity resolver for bot-initiated drafts (defaults to Prisma). */
  identityResolver?: IdentityResolver;
  /** Injected risk-policy store (defaults to Prisma-backed). */
  riskPolicyStore?: RiskPolicyStore;
  /** Injected challenge store (defaults to Prisma-backed). */
  challengeStore?: ChallengeStore;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const env = options.env ?? loadEnv();
  const flags = createFeatureFlagService(resolveFeatureFlags(env));

  // Venue registry — live Polymarket adapter when the flag is on, else mock.
  const registry = options.venues ?? createVenueRegistry(env, flags);

  const app = Fastify({
    logger: {
      level: env.NODE_ENV === "production" ? "info" : "debug",
      // Redact sensitive fields from all logs (README 23).
      redact: {
        paths: [
          "req.headers.authorization",
          "req.headers.cookie",
          "*.privateKey",
          "*.seed",
          "*.mnemonic",
          "*.secret",
          "*.passphrase",
          "*.apiKey",
          "*.signature",
          "*.signedPayload",
          "*.token",
        ],
        censor: "[REDACTED]",
      },
    },
    requestIdHeader: "x-correlation-id",
  });

  await app.register(cors, {
    origin: env.APP_URL,
    credentials: true,
  });
  await app.register(cookie, { secret: env.SESSION_SECRET });

  const authContext = options.authContext ?? createAuthContext(env);
  const watchlistStore = options.watchlistStore ?? createPrismaWatchlistStore();
  const alertStore = options.alertStore ?? createPrismaAlertStore();
  const notificationStore = options.notificationStore ?? createPrismaNotificationStore();
  const notifier = options.notifier ?? createPrismaNotifier(prisma);
  const venueAccountStore = options.venueAccountStore ?? createPrismaVenueAccountStore();
  const journalStore = options.journalStore ?? createPrismaJournalStore();
  const riskPolicyStore = options.riskPolicyStore ?? createPrismaRiskPolicyStore();
  const challengeStore = options.challengeStore ?? createPrismaChallengeStore();
  const orderFlow =
    options.orderFlow ?? createOrderFlowService(env, registry, venueAccountStore, riskPolicyStore);
  const identityResolver: IdentityResolver =
    options.identityResolver ??
    (() => {
      const users = createPrismaUserStore(prisma);
      return {
        resolveUserId: (provider, externalUserId) =>
          users.findUserIdByIdentity(provider, externalUserId),
      };
    })();

  app.decorate("appEnv", env);
  app.decorate("featureFlags", flags);
  app.decorate("venues", registry);

  const databaseProbe = options.databaseProbe ?? (() => checkDatabaseConnection());

  await registerHealthRoutes(app, { env, databaseProbe });
  await registerMetaRoutes(app, { flags });
  await registerAuthRoutes(app, { env, ctx: authContext });
  await registerIntegrationRoutes(app, { env, ctx: authContext });
  await registerInternalRoutes(app, { env, ctx: authContext });
  await registerMarketRoutes(app, { venues: registry });
  await registerWatchlistRoutes(app, { env, ctx: authContext, store: watchlistStore });
  await registerAlertRoutes(app, { env, ctx: authContext, store: alertStore, notifier });
  await registerNotificationRoutes(app, { env, ctx: authContext, store: notificationStore });
  await registerVenueAccountRoutes(app, { env, ctx: authContext, store: venueAccountStore });
  await registerPortfolioRoutes(app, { ctx: authContext, venues: registry, accounts: venueAccountStore });
  await registerJournalRoutes(app, { env, ctx: authContext, store: journalStore });
  await registerAnalyticsRoutes(app, { ctx: authContext, store: journalStore });
  await registerOrderFlowRoutes(app, { env, ctx: authContext, flow: orderFlow });
  await registerOrderFlowInternalRoutes(app, { env, flow: orderFlow, identity: identityResolver });
  await registerRiskRoutes(app, { env, ctx: authContext, store: riskPolicyStore });
  await registerChallengeRoutes(app, { env, ctx: authContext, store: challengeStore });

  return app;
}

declare module "fastify" {
  interface FastifyInstance {
    appEnv: Env;
    featureFlags: ReturnType<typeof createFeatureFlagService>;
    venues: VenueAdapterRegistry;
  }
}
