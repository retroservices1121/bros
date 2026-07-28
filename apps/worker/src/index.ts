import { bootstrapEnv, createFeatureFlagService, resolveFeatureFlags } from "@app/config";
import { createAlertRuntime } from "./alert-runtime";

/**
 * Worker service (README 7). Milestone 3 wires alert evaluation: a runtime
 * subscribes to venue market streams and evaluates live events through the
 * deterministic alert engine (cooldowns + cross-restart dedup enforced against
 * persisted state).
 */
function log(msg: string, extra: Record<string, unknown> = {}): void {
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({ level: "info", service: "worker", msg, ...extra }));
}

async function main(): Promise<void> {
  const env = bootstrapEnv();
  const flags = createFeatureFlagService(resolveFeatureFlags(env));

  log("worker started", { alertsEnabled: flags.isEnabled("alerts") });

  const alerts = createAlertRuntime(env, flags);
  await alerts.start();

  const shutdown = (signal: string): void => {
    log("shutdown", { signal });
    void alerts.stop().finally(() => process.exit(0));
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

void main().catch((error) => {
  // eslint-disable-next-line no-console
  console.error(JSON.stringify({ level: "error", service: "worker", msg: "fatal", error: String(error) }));
  process.exit(1);
});
