import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import type { Env } from "@app/config";
import type { AuthContext } from "../auth-context";
import type { NotificationStore } from "../notifications/store";
import { SESSION_COOKIE, verifyOrigin } from "./auth";

export interface NotificationRouteDeps {
  env: Env;
  ctx: AuthContext;
  store: NotificationStore;
}

const listQuery = z.object({
  status: z.enum(["PENDING", "DELIVERED", "READ", "FAILED"]).optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
});

async function requireUser(
  request: FastifyRequest,
  reply: FastifyReply,
  ctx: AuthContext,
): Promise<string | null> {
  const token = request.cookies[SESSION_COOKIE];
  const session = token ? await ctx.auth.authenticate(token) : null;
  if (!session) {
    await reply.code(401).send({ error: "unauthorized" });
    return null;
  }
  return session.userId;
}

/** In-app notification feed (the WEB delivery channel, README 16). */
export async function registerNotificationRoutes(
  app: FastifyInstance,
  deps: NotificationRouteDeps,
): Promise<void> {
  const { env, ctx, store } = deps;

  app.get("/api/v1/notifications", async (request, reply) => {
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const parsed = listQuery.safeParse(request.query);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request" });
    const [data, unread] = await Promise.all([
      store.list(userId, parsed.data),
      store.unreadCount(userId),
    ]);
    return reply.send({ data, unread });
  });

  app.post<{ Params: { id: string } }>(
    "/api/v1/notifications/:id/read",
    async (request, reply) => {
      if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
      const userId = await requireUser(request, reply, ctx);
      if (!userId) return reply;
      const ok = await store.markRead(userId, request.params.id);
      return reply.code(ok ? 200 : 404).send({ ok });
    },
  );

  app.post("/api/v1/notifications/read-all", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const count = await store.markAllRead(userId);
    return reply.send({ ok: true, count });
  });
}
