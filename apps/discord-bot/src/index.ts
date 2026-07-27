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
  const body = [linkCommand.toJSON()];
  if (env.DISCORD_GUILD_ID) {
    await rest.put(Routes.applicationGuildCommands(appId, env.DISCORD_GUILD_ID), { body });
  } else {
    await rest.put(Routes.applicationCommands(appId), { body });
  }
  log("slash commands registered", { guildScoped: Boolean(env.DISCORD_GUILD_ID) });

  const client = new Client({ intents: [GatewayIntentBits.Guilds] });

  client.once(Events.ClientReady, (c) => log("discord-bot ready", { user: c.user.tag }));

  client.on(Events.InteractionCreate, async (interaction) => {
    if (!interaction.isChatInputCommand() || interaction.commandName !== "link") return;
    const code = interaction.options.getString("code", true);
    const outcome = await internal.completeLink("DISCORD", code, interaction.user.id);
    const content = outcome.ok
      ? outcome.alreadyLinked
        ? "Your Discord is already linked. ✅"
        : "Discord linked to your Trading Terminal account. ✅"
      : linkErrorMessage(outcome.code);
    // Ephemeral: never leak personal linking status into a public channel.
    await interaction.reply({ content, flags: MessageFlags.Ephemeral });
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
