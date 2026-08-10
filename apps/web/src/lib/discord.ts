/**
 * Discord invite link for the bot.
 *
 * Prefers an explicit invite URL; otherwise builds the standard OAuth2 URL from
 * the application id. Scopes: `bot` + `applications.commands`; permission 2048
 * is Send Messages, which is all /link and /buy need (both reply ephemerally).
 */
const APP_ID = process.env.NEXT_PUBLIC_DISCORD_APPLICATION_ID;
const EXPLICIT = process.env.NEXT_PUBLIC_DISCORD_INVITE_URL;

export const DISCORD_INVITE_URL: string | undefined =
  EXPLICIT ??
  (APP_ID
    ? `https://discord.com/oauth2/authorize?client_id=${APP_ID}&scope=bot+applications.commands&permissions=2048`
    : undefined);
