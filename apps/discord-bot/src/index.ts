import { bootstrapEnv, createFeatureFlagService, resolveFeatureFlags } from "@app/config";

/**
 * Discord bot service (README 13). Thin by design — all business logic lives in
 * the API and shared packages. Wallet-authorized actions ALWAYS redirect to the
 * secure website signing page; the bot never handles keys or signs (README 3.3).
 *
 * Milestone 0: startup + graceful shutdown. discord.js interactions are wired in
 * Milestone 1. If the feature flag is off or no token is present, the service
 * idles cleanly rather than crashing.
 */
async function main(): Promise<void> {
  const env = bootstrapEnv();
  const flags = createFeatureFlagService(resolveFeatureFlags(env));

  const enabled = flags.isEnabled("discord");
  const hasToken = Boolean(env.DISCORD_BOT_TOKEN);

  // eslint-disable-next-line no-console
  console.log(
    JSON.stringify({
      level: "info",
      service: "discord-bot",
      msg: "discord-bot started",
      enabled,
      configured: hasToken,
    }),
  );

  if (!enabled || !hasToken) {
    // eslint-disable-next-line no-console
    console.log(
      JSON.stringify({
        level: "info",
        service: "discord-bot",
        msg: "idle: feature disabled or token not configured",
      }),
    );
  }

  const shutdown = (signal: string): void => {
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({ level: "info", service: "discord-bot", msg: "shutdown", signal }));
    process.exit(0);
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  // Keep the process alive.
  setInterval(() => {}, 60_000);
}

void main();
