import { createServer } from "node:http";
import { bootstrapEnv, createFeatureFlagService, resolveFeatureFlags } from "@app/config";

/**
 * Telegram bot service (README 14). Thin by design. Wallet-authorized actions
 * ALWAYS open the secure website signing page — never ask for a private key in
 * Telegram, never place a trade on a callback alone (README 3.3, 14).
 *
 * Milestone 0: a minimal health HTTP server on TELEGRAM_BOT_PORT (webhook mode
 * placeholder). grammY handlers are wired in Milestone 1.
 */
async function main(): Promise<void> {
  const env = bootstrapEnv();
  const flags = createFeatureFlagService(resolveFeatureFlags(env));
  const enabled = flags.isEnabled("telegram");

  const server = createServer((req, res) => {
    if (req.url === "/health/live") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ status: "ok", service: "telegram-bot" }));
      return;
    }
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "not_found" }));
  });

  server.listen(env.TELEGRAM_BOT_PORT, "0.0.0.0", () => {
    // eslint-disable-next-line no-console
    console.log(
      JSON.stringify({
        level: "info",
        service: "telegram-bot",
        msg: "telegram-bot started",
        port: env.TELEGRAM_BOT_PORT,
        enabled,
        configured: Boolean(env.TELEGRAM_BOT_TOKEN),
      }),
    );
  });

  const shutdown = (signal: string): void => {
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({ level: "info", service: "telegram-bot", msg: "shutdown", signal }));
    server.close(() => process.exit(0));
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

void main();
