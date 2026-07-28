import { z } from "zod";

/**
 * Centralised, typed environment validation.
 *
 * Every service validates the environment at startup via {@link loadEnv}.
 * No raw `process.env` access should occur elsewhere in the codebase.
 *
 * NOTE: There are intentionally NO fields here for user private keys, seed
 * phrases, or wallet-export material. The platform is non-custodial (README 3.1).
 */

const booleanFromString = z
  .string()
  .transform((value) => value.trim().toLowerCase())
  .pipe(z.enum(["true", "false"]))
  .transform((value) => value === "true");

const optionalBoolean = booleanFromString.optional().default("false");

const portSchema = z.coerce.number().int().positive().max(65535);

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  APP_URL: z.string().url().default("http://localhost:3000"),
  API_URL: z.string().url().default("http://localhost:4000"),
  API_INTERNAL_URL: z.string().url().default("http://api:4000"),

  DATABASE_URL: z
    .string()
    .min(1, "DATABASE_URL is required")
    .default("postgresql://postgres:postgres@localhost:5432/trading_terminal"),

  // Secrets. Enforced to be non-trivial in production; relaxed in dev/test.
  SESSION_SECRET: z.string().default("dev-session-secret-change-me-please-32b"),
  ACTION_TOKEN_PEPPER: z.string().default("dev-action-token-pepper-change-me-32b"),
  INTERNAL_SERVICE_SECRET: z.string().default("dev-internal-service-secret-change-me"),

  DISCORD_APPLICATION_ID: z.string().optional(),
  DISCORD_PUBLIC_KEY: z.string().optional(),
  DISCORD_BOT_TOKEN: z.string().optional(),
  DISCORD_GUILD_ID: z.string().optional(),

  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_WEBHOOK_SECRET: z.string().optional(),

  POLYMARKET_CLOB_URL: z.string().url().default("https://clob.polymarket.com"),
  POLYMARKET_GAMMA_URL: z.string().url().default("https://gamma-api.polymarket.com"),
  POLYMARKET_DATA_URL: z.string().url().default("https://data-api.polymarket.com"),
  POLYMARKET_WS_URL: z
    .string()
    .url()
    .default("wss://ws-subscriptions-clob.polymarket.com/ws"),
  // Platform-owned builder attribution credentials. NOT user wallet keys.
  POLYMARKET_BUILDER_CODE: z.string().optional(),
  POLYMARKET_BUILDER_API_KEY: z.string().optional(),
  POLYMARKET_BUILDER_SECRET: z.string().optional(),
  POLYMARKET_BUILDER_PASSPHRASE: z.string().optional(),

  SENTRY_DSN: z.string().optional(),

  API_PORT: portSchema.default(4000),
  TELEGRAM_BOT_PORT: portSchema.default(4100),

  FEATURE_POLYMARKET_MARKETS: optionalBoolean,
  FEATURE_POLYMARKET_TRADING: optionalBoolean,
  FEATURE_POLYMARKET_PERPS: optionalBoolean,
  FEATURE_FUNDING_PREDICTS: optionalBoolean,
  FEATURE_FUNDING_PERPETUALS: optionalBoolean,
  FEATURE_DISCORD: optionalBoolean,
  FEATURE_TELEGRAM: optionalBoolean,
  FEATURE_ALERTS: optionalBoolean,
  FEATURE_CHALLENGES: optionalBoolean,
  FEATURE_LIVE_TRADING: optionalBoolean,
  FEATURE_AI: optionalBoolean,
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | undefined;

/**
 * Validate and return the process environment. Throws a readable error listing
 * every invalid variable when validation fails.
 */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }

  const env = parsed.data;

  if (env.NODE_ENV === "production") {
    assertProductionSecrets(env);
  }

  return env;
}

/**
 * Cached accessor. Validates once on first call.
 */
export function getEnv(): Env {
  if (!cachedEnv) {
    cachedEnv = loadEnv();
  }
  return cachedEnv;
}

/** Test helper — clears the cached env so a new source can be loaded. */
export function resetEnvCache(): void {
  cachedEnv = undefined;
}

function assertProductionSecrets(env: Env): void {
  const weak: string[] = [];
  const check = (name: string, value: string): void => {
    if (value.length < 32 || value.startsWith("dev-")) {
      weak.push(name);
    }
  };
  check("SESSION_SECRET", env.SESSION_SECRET);
  check("ACTION_TOKEN_PEPPER", env.ACTION_TOKEN_PEPPER);
  check("INTERNAL_SERVICE_SECRET", env.INTERNAL_SERVICE_SECRET);

  if (weak.length > 0) {
    throw new Error(
      `Production requires strong (>=32 char, non-default) secrets for: ${weak.join(", ")}`,
    );
  }
}
