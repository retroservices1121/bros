import { createServer } from "node:http";
import { Bot } from "grammy";
import { bootstrapEnv, createFeatureFlagService, resolveFeatureFlags } from "@app/config";
import { createInternalClient, linkErrorMessage } from "./internal-client";

/**
 * Telegram bot service (README 14). Thin: wallet-authorized actions ALWAYS open
 * the secure website signing page. Never asks for a private key; never trades on
 * a callback alone.
 *
 * Milestone 1: `/start TOKEN` links a Telegram identity to a website account by
 * forwarding the token to the API's internal endpoint. Also runs a minimal
 * health HTTP server on TELEGRAM_BOT_PORT.
 */
function log(msg: string, extra: Record<string, unknown> = {}): void {
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({ level: "info", service: "telegram-bot", msg, ...extra }));
}

async function main(): Promise<void> {
  const env = bootstrapEnv();
  const flags = createFeatureFlagService(resolveFeatureFlags(env));
  const enabled = flags.isEnabled("telegram");
  const token = env.TELEGRAM_BOT_TOKEN;

  startHealthServer(env.TELEGRAM_BOT_PORT, enabled, Boolean(token));

  if (!enabled || !token) {
    log("idle: feature disabled or token not configured", { enabled, configured: Boolean(token) });
    return;
  }

  const internal = createInternalClient({
    baseUrl: env.API_INTERNAL_URL,
    secret: env.INTERNAL_SERVICE_SECRET,
  });

  const bot = new Bot(token);

  bot.command("start", async (ctx) => {
    const linkToken = ctx.match?.trim();
    if (!linkToken) {
      await ctx.reply(
        "Welcome to the Trading Terminal. To connect your account, generate a link token on the website and open it here, or send /start TOKEN.",
      );
      return;
    }
    const telegramUserId = ctx.from ? String(ctx.from.id) : undefined;
    if (!telegramUserId) {
      await ctx.reply("Could not read your Telegram id. Please try again.");
      return;
    }
    const outcome = await internal.completeLink("TELEGRAM", linkToken, telegramUserId);
    await ctx.reply(
      outcome.ok
        ? outcome.alreadyLinked
          ? "Your Telegram is already linked. ✅"
          : "Telegram linked to your Trading Terminal account. ✅"
        : linkErrorMessage(outcome.code),
    );
  });

  bot.command("buy", async (ctx) => {
    const telegramUserId = ctx.from ? String(ctx.from.id) : undefined;
    if (!telegramUserId) {
      await ctx.reply("Could not read your Telegram id.");
      return;
    }
    // /buy <account> <market> <outcome> <amountUsd> <price>
    const parts = (ctx.match ?? "").trim().split(/\s+/).filter(Boolean);
    if (parts.length < 5) {
      await ctx.reply("Usage: /buy <account> <market> <outcome> <amountUsd> <price>");
      return;
    }
    const [accountId, market, outcome, amount, price] = parts;
    const result = await internal.createOrderDraft(telegramUserId, {
      venue: "POLYMARKET",
      venueAccountId: accountId!,
      instrumentType: "PREDICTION_BINARY",
      externalMarketId: market!,
      externalOutcomeId: outcome!,
      side: "BUY",
      orderType: "LIMIT",
      amountType: "USD",
      amount: amount!,
      limitPrice: price!,
    });
    await ctx.reply(
      result.ok
        ? `Order prepared: ~${result.review.estimatedShares} shares, max loss $${result.review.maxLoss}.\nReview & Sign Securely: ${result.confirmUrl}\nThe order is only placed after you sign in your wallet on the website.`
        : result.status === 404
          ? "Link your account on the website first, then /start TOKEN."
          : "Could not prepare that order. Please try again.",
    );
  });

  bot.command("help", async (ctx) => {
    await ctx.reply(
      "Commands: /start TOKEN to link your account; /buy to prepare an order (you sign securely on the website). Wallet-authorized orders are always signed on the website.",
    );
  });

  const shutdown = (signal: string): void => {
    log("shutdown", { signal });
    void bot.stop();
    process.exit(0);
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  log("telegram-bot starting long-polling");
  await bot.start({ onStart: (info) => log("telegram-bot ready", { username: info.username }) });
}

function startHealthServer(port: number, enabled: boolean, configured: boolean): void {
  const server = createServer((req, res) => {
    if (req.url === "/health/live") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ status: "ok", service: "telegram-bot" }));
      return;
    }
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "not_found" }));
  });
  // "::" binds dual-stack; Railway's private network is IPv6-only.
  server.listen(port, "::", () => {
    log("health server listening", { port, enabled, configured });
  });
}

void main().catch((error) => {
  // eslint-disable-next-line no-console
  console.error(
    JSON.stringify({ level: "error", service: "telegram-bot", msg: "fatal", error: String(error) }),
  );
  process.exit(1);
});
