import type { Env } from "@app/config";
import type { FeatureFlagService } from "@app/config";
import { MockVenueAdapter, VenueAdapterRegistry } from "@app/venue-core";
import { PolymarketAdapter } from "@app/venue-polymarket";

/**
 * Build the venue registry. When live Polymarket market data is enabled, the
 * real adapter (Gamma + CLOB + WS) is registered; otherwise the deterministic
 * mock stands in so the rest of the system stays exercisable.
 */
export function createVenueRegistry(env: Env, flags: FeatureFlagService): VenueAdapterRegistry {
  const registry = new VenueAdapterRegistry();

  if (flags.isEnabled("polymarketMarkets")) {
    registry.register(
      new PolymarketAdapter({
        clobUrl: env.POLYMARKET_CLOB_URL,
        gammaUrl: env.POLYMARKET_GAMMA_URL,
        wsUrl: env.POLYMARKET_WS_URL,
        dataApiUrl: env.POLYMARKET_DATA_URL,
        // Live trading requires BOTH the venue trading flag and the global
        // kill switch (README 24). Builder attribution is attached at prepare.
        tradingEnabled: flags.isLiveTradingEnabled(),
        builder: {
          ...(env.POLYMARKET_BUILDER_CODE ? { builderCode: env.POLYMARKET_BUILDER_CODE } : {}),
          ...(env.POLYMARKET_BUILDER_API_KEY ? { apiKey: env.POLYMARKET_BUILDER_API_KEY } : {}),
          ...(env.POLYMARKET_BUILDER_SECRET ? { apiSecret: env.POLYMARKET_BUILDER_SECRET } : {}),
          ...(env.POLYMARKET_BUILDER_PASSPHRASE
            ? { passphrase: env.POLYMARKET_BUILDER_PASSPHRASE }
            : {}),
        },
      }),
    );
  } else {
    registry.register(new MockVenueAdapter({ venue: "POLYMARKET" }));
  }

  return registry;
}
