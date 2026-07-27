import { bootstrapEnv, createFeatureFlagService, resolveFeatureFlags } from "@app/config";

/**
 * Worker service (README 7). Responsibilities in later milestones: alert
 * evaluation, order-status reconciliation, notification delivery, expired-intent
 * cleanup, scheduled summaries, challenge recalculation, stream supervision.
 *
 * Milestone 0: a supervised heartbeat loop with graceful shutdown.
 */
async function main(): Promise<void> {
  const env = bootstrapEnv();
  const flags = createFeatureFlagService(resolveFeatureFlags(env));

  // eslint-disable-next-line no-console
  console.log(
    JSON.stringify({
      level: "info",
      service: "worker",
      msg: "worker started",
      alertsEnabled: flags.isEnabled("alerts"),
    }),
  );

  let running = true;
  const heartbeat = setInterval(() => {
    if (!running) return;
    // Placeholder for scheduled jobs. Real jobs land in Milestone 3+.
  }, 30_000);

  const shutdown = (signal: string): void => {
    running = false;
    clearInterval(heartbeat);
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({ level: "info", service: "worker", msg: "shutdown", signal }));
    process.exit(0);
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

void main();
