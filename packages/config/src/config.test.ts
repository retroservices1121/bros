import { describe, expect, it } from "vitest";
import { loadEnv } from "./env";
import { createFeatureFlagService, resolveFeatureFlags } from "./feature-flags";

const baseEnv = {
  NODE_ENV: "test",
  DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/trading_terminal",
  FEATURE_POLYMARKET_MARKETS: "true",
  FEATURE_POLYMARKET_TRADING: "false",
  FEATURE_LIVE_TRADING: "false",
};

describe("loadEnv", () => {
  it("parses a minimal valid environment with defaults", () => {
    const env = loadEnv(baseEnv as NodeJS.ProcessEnv);
    expect(env.NODE_ENV).toBe("test");
    expect(env.API_PORT).toBe(4000);
    expect(env.FEATURE_POLYMARKET_MARKETS).toBe(true);
    expect(env.FEATURE_POLYMARKET_TRADING).toBe(false);
  });

  it("rejects invalid boolean feature flags", () => {
    expect(() =>
      loadEnv({ ...baseEnv, FEATURE_DISCORD: "yes" } as NodeJS.ProcessEnv),
    ).toThrow(/Invalid environment/);
  });

  it("rejects weak secrets in production", () => {
    expect(() =>
      loadEnv({
        ...baseEnv,
        NODE_ENV: "production",
        SESSION_SECRET: "short",
      } as NodeJS.ProcessEnv),
    ).toThrow(/strong/);
  });
});

describe("feature flags", () => {
  it("requires both trading and live-trading flags for live trading", () => {
    const flags = resolveFeatureFlags(
      loadEnv({
        ...baseEnv,
        FEATURE_POLYMARKET_TRADING: "true",
        FEATURE_LIVE_TRADING: "false",
      } as NodeJS.ProcessEnv),
    );
    const service = createFeatureFlagService(flags);
    expect(service.isLiveTradingEnabled()).toBe(false);
  });

  it("enables live trading only when both flags are true", () => {
    const flags = resolveFeatureFlags(
      loadEnv({
        ...baseEnv,
        FEATURE_POLYMARKET_TRADING: "true",
        FEATURE_LIVE_TRADING: "true",
      } as NodeJS.ProcessEnv),
    );
    const service = createFeatureFlagService(flags);
    expect(service.isLiveTradingEnabled()).toBe(true);
  });
});
