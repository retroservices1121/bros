import {
  Client,
  Events,
  GatewayIntentBits,
  MessageFlags,
  REST,
  Routes,
  SlashCommandBuilder,
} from "discord.js";
import { bootstrapEnv, createFeatureFlagService, resolveFeatureFlags } from "@app/config";
import { createInternalClient, linkErrorMessage } from "./internal-client";

/**
 * Discord bot service (README 13). Thin: it prepares drafts and links accounts,
 * but wallet-authorized actions ALWAYS redirect to secure website signing. It
 * never handles private keys and never writes to the database directly.
 *
 * Milestone 1: `/link CODE` connects a Discord identity to a website account by
 * forwarding the code to the API's internal endpoint. Personal replies are
 * always ephemeral (README 13.1).
 */
function log(msg: string, extra: Record<string, unknown> = {}): void {
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({ level: "info", service: "discord-bot", msg, ...extra }));
}

const linkCommand = new SlashCommandBuilder()
  .setName("link")
  .setDescription("Link your Discord account to your Trading Terminal website account")
  .addStringOption((opt) =>
    opt.setName("code").setDescription("The link code from the website").setRequired(true),
  );

const buyCommand = new SlashCommandBuilder()
  .setName("buy")
  .setDescription("Prepare a Polymarket buy order (you sign securely on the website)")
  .addStringOption((o) => o.setName("account").setDescription("Venue account id").setRequired(true))
  .addStringOption((o) => o.setName("market").setDescription("Market id").setRequired(true))
  .addStringOption((o) => o.setName("outcome").setDescription("Outcome id").setRequired(true))
  .addNumberOption((o) => o.setName("amount").setDescription("USD amount").setRequired(true))
  .addNumberOption((o) => o.setName("price").setDescription("Limit price (0-1)").setRequired(true));

async function main(): Promise<void> {
  const env = bootstrapEnv();
  const flags = createFeatureFlagService(resolveFeatureFlags(env));
  const enabled = flags.isEnabled("discord");
  const token = env.DISCORD_BOT_TOKEN;
  const appId = env.DISCORD_APPLICATION_ID;

  if (!enabled || !token || !appId) {
    log("idle: feature disabled or not configured", {
      enabled,
      configured: Boolean(token && appId),
    });
    keepAlive();
    return;
  }

  const internal = createInternalClient({
    baseUrl: env.API_INTERNAL_URL,
    secret: env.INTERNAL_SERVICE_SECRET,
  });

  // Register the slash command (guild-scoped if a guild id is set — instant).
  const rest = new REST({ version: "10" }).setToken(token);
  const body = [linkCommand.toJSON(), buyCommand.toJSON()];
  if (env.DISCORD_GUILD_ID) {
    await rest.put(Routes.applicationGuildCommands(appId, env.DISCORD_GUILD_ID), { body });
  } else {
    await rest.put(Routes.applicationCommands(appId), { body });
  }
  log("slash commands registered", { guildScoped: Boolean(env.DISCORD_GUILD_ID) });

  const client = new Client({ intents: [GatewayIntentBits.Guilds] });

  client.once(Events.ClientReady, (c) => log("discord-bot ready", { user: c.user.tag }));

  client.on(Events.InteractionCreate, async (interaction) => {
    if (!interaction.isChatInputCommand()) return;

    if (interaction.commandName === "link") {
      const code = interaction.options.getString("code", true);
      const outcome = await internal.completeLink("DISCORD", code, interaction.user.id);
      const content = outcome.ok
        ? outcome.alreadyLinked
          ? "Your Discord is already linked. ✅"
          : "Discord linked to your Trading Terminal account. ✅"
        : linkErrorMessage(outcome.code);
      await interaction.reply({ content, flags: MessageFlags.Ephemeral });
      return;
    }

    if (interaction.commandName === "buy") {
      const outcome = await internal.createOrderDraft(interaction.user.id, {
        venue: "POLYMARKET",
        venueAccountId: interaction.options.getString("account", true),
        instrumentType: "PREDICTION_BINARY",
        externalMarketId: interaction.options.getString("market", true),
        externalOutcomeId: interaction.options.getString("outcome", true),
        side: "BUY",
        orderType: "LIMIT",
        amountType: "USD",
        amount: String(interaction.options.getNumber("amount", true)),
        limitPrice: String(interaction.options.getNumber("price", true)),
      });
      const content = outcome.ok
        ? `Order prepared: ~${outcome.review.estimatedShares} shares, max loss $${outcome.review.maxLoss}.\n**Review & sign securely:** ${outcome.confirmUrl}\n\nThe order is only placed after you sign in your wallet on the website.`
        : outcome.status === 404
          ? "Link your account on the website first with /link."
          : "Could not prepare that order. Please try again.";
      // Ephemeral: never expose personal orders in a public channel (README 13.1).
      await interaction.reply({ content, flags: MessageFlags.Ephemeral });
      return;
    }
  });

  const shutdown = (signal: string): void => {
    log("shutdown", { signal });
    void client.destroy();
    process.exit(0);
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  await client.login(token);
}

function keepAlive(): void {
  const shutdown = (signal: string): void => {
    log("shutdown", { signal });
    process.exit(0);
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
  setInterval(() => {}, 60_000);
}

void main().catch((error) => {
  // eslint-disable-next-line no-console
  console.error(JSON.stringify({ level: "error", service: "discord-bot", msg: "fatal", error: String(error) }));
  process.exit(1);
});
