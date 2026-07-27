import type { FastifyInstance } from "fastify";
import type { createFeatureFlagService } from "@app/config";

export interface MetaDeps {
  flags: ReturnType<typeof createFeatureFlagService>;
}

/**
 * Public meta endpoints. Exposes the resolved feature flags so the web/bot
 * clients derive available controls rather than hard-coding them.
 */
export async function registerMetaRoutes(app: FastifyInstance, deps: MetaDeps): Promise<void> {
  app.get("/api/v1/meta/feature-flags", async () => ({
    flags: deps.flags.all(),
    liveTradingEnabled: deps.flags.isLiveTradingEnabled(),
  }));
}
