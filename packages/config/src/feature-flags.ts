import type { Env } from "./env";

/**
 * Typed feature-flag service (README 25). All feature gating flows through
 * this service — never read `process.env.FEATURE_*` directly elsewhere.
 */
export const FEATURE_FLAGS = [
  "polymarketMarkets",
  "polymarketTrading",
  "polymarketPerps",
  "fundingPredicts",
  "fundingPerpetuals",
  "discord",
  "telegram",
  "alerts",
  "challenges",
  "liveTrading",
  "ai",
] as const;

export type FeatureFlag = (typeof FEATURE_FLAGS)[number];

export type FeatureFlags = Record<FeatureFlag, boolean>;

export function resolveFeatureFlags(env: Env): FeatureFlags {
  return {
    polymarketMarkets: env.FEATURE_POLYMARKET_MARKETS,
    polymarketTrading: env.FEATURE_POLYMARKET_TRADING,
    polymarketPerps: env.FEATURE_POLYMARKET_PERPS,
    fundingPredicts: env.FEATURE_FUNDING_PREDICTS,
    fundingPerpetuals: env.FEATURE_FUNDING_PERPETUALS,
    discord: env.FEATURE_DISCORD,
    telegram: env.FEATURE_TELEGRAM,
    alerts: env.FEATURE_ALERTS,
    challenges: env.FEATURE_CHALLENGES,
    liveTrading: env.FEATURE_LIVE_TRADING,
    ai: env.FEATURE_AI,
  };
}

export interface FeatureFlagService {
  isEnabled(flag: FeatureFlag): boolean;
  all(): Readonly<FeatureFlags>;
  /**
   * Guard for live trading. Live trading requires BOTH the venue trading flag
   * and the global live-trading kill switch (README 24).
   */
  isLiveTradingEnabled(): boolean;
}

export function createFeatureFlagService(flags: FeatureFlags): FeatureFlagService {
  const frozen = Object.freeze({ ...flags });
  return {
    isEnabled(flag: FeatureFlag): boolean {
      return frozen[flag];
    },
    all(): Readonly<FeatureFlags> {
      return frozen;
    },
    isLiveTradingEnabled(): boolean {
      return frozen.liveTrading && frozen.polymarketTrading;
    },
  };
}
