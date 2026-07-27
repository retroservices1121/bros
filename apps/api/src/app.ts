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
import { MockVenueAdapter, VenueAdapterRegistry } from "@app/venue-core";
import { registerHealthRoutes } from "./routes/health";
import { registerMetaRoutes } from "./routes/meta";
import { registerAuthRoutes } from "./routes/auth";
import { registerIntegrationRoutes } from "./routes/integrations";
import { registerInternalRoutes } from "./routes/internal";
import { createAuthContext, type AuthContext } from "./auth-context";

export interface BuildAppOptions {
  env?: Env;
  /** Injected DB readiness probe (defaults to real Prisma probe). */
  databaseProbe?: () => Promise<boolean>;
  /** Injected auth context (defaults to Prisma-backed). Tests inject fakes. */
  authContext?: AuthContext;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const env = options.env ?? loadEnv();
  const flags = createFeatureFlagService(resolveFeatureFlags(env));

  // Venue registry — Milestone 0 registers only the mock adapter.
  // Live venue adapters are wired in later milestones behind feature flags.
  const registry = new VenueAdapterRegistry();
  registry.register(new MockVenueAdapter({ venue: "POLYMARKET" }));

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

  app.decorate("appEnv", env);
  app.decorate("featureFlags", flags);
  app.decorate("venues", registry);

  const databaseProbe = options.databaseProbe ?? (() => checkDatabaseConnection());

  await registerHealthRoutes(app, { env, databaseProbe });
  await registerMetaRoutes(app, { flags });
  await registerAuthRoutes(app, { env, ctx: authContext });
  await registerIntegrationRoutes(app, { env, ctx: authContext });
  await registerInternalRoutes(app, { env, ctx: authContext });

  return app;
}

declare module "fastify" {
  interface FastifyInstance {
    appEnv: Env;
    featureFlags: ReturnType<typeof createFeatureFlagService>;
    venues: VenueAdapterRegistry;
  }
}
