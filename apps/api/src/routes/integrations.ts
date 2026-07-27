import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { Env } from "@app/config";
import type { AuthContext } from "../auth-context";
import { SESSION_COOKIE, verifyOrigin } from "./auth";

export interface IntegrationRouteDeps {
  env: Env;
  ctx: AuthContext;
}

/** Resolve the authenticated user or send 401. */
async function requireUser(
  request: FastifyRequest,
  reply: FastifyReply,
  ctx: AuthContext,
): Promise<string | null> {
  const token = request.cookies[SESSION_COOKIE];
  if (!token) {
    await reply.code(401).send({ error: "unauthorized" });
    return null;
  }
  const session = await ctx.auth.authenticate(token);
  if (!session) {
    await reply.code(401).send({ error: "unauthorized" });
    return null;
  }
  return session.userId;
}

export async function registerIntegrationRoutes(
  app: FastifyInstance,
  deps: IntegrationRouteDeps,
): Promise<void> {
  const { env, ctx } = deps;

  app.post("/api/v1/integrations/discord/link-token", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const { code, expiresAt } = await ctx.link.issueLinkCode(userId, "DISCORD");
    return reply.send({ code, expiresAt, instructions: "Run /link CODE in Discord." });
  });

  app.post("/api/v1/integrations/telegram/link-token", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const { code, expiresAt } = await ctx.link.issueLinkCode(userId, "TELEGRAM");
    return reply.send({
      token: code,
      expiresAt,
      instructions: "Open the bot and send /start TOKEN.",
    });
  });
}
