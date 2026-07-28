import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { alertTypeSchema, enabledChannels, type Notifier } from "@app/alert-engine";
import { venueSchema } from "@app/domain";
import type { Env } from "@app/config";
import type { AuthContext } from "../auth-context";
import type { AlertStore } from "../alerts/store";
import { SESSION_COOKIE, verifyOrigin } from "./auth";

export interface AlertRouteDeps {
  env: Env;
  ctx: AuthContext;
  store: AlertStore;
  /** Used by POST /alerts/:id/test to exercise delivery routing. */
  notifier: Notifier;
}

const channelsSchema = z.object({
  web: z.boolean().default(true),
  discord: z.boolean().default(false),
  telegram: z.boolean().default(false),
});

const createBody = z.object({
  venue: venueSchema,
  externalMarketId: z.string().min(1),
  externalOutcomeId: z.string().optional(),
  type: alertTypeSchema,
  threshold: z.string().min(1),
  cooldownSeconds: z.number().int().min(1).max(86400).optional(),
  channels: channelsSchema,
  marketTitle: z.string().min(1).max(500),
  isEnabled: z.boolean().optional(),
});

const updateBody = z.object({
  threshold: z.string().min(1).optional(),
  cooldownSeconds: z.number().int().min(1).max(86400).optional(),
  isEnabled: z.boolean().optional(),
  channels: channelsSchema.optional(),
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

export async function registerAlertRoutes(app: FastifyInstance, deps: AlertRouteDeps): Promise<void> {
  const { env, ctx, store, notifier } = deps;

  app.get("/api/v1/alerts", async (request, reply) => {
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    return reply.send({ data: await store.list(userId) });
  });

  app.post("/api/v1/alerts", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const parsed = createBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request" });
    const created = await store.create(userId, parsed.data);
    return reply.code(201).send({ data: created });
  });

  app.patch<{ Params: { id: string } }>("/api/v1/alerts/:id", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const parsed = updateBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request" });
    const updated = await store.update(userId, request.params.id, parsed.data);
    if (!updated) return reply.code(404).send({ error: "not_found" });
    return reply.send({ data: updated });
  });

  app.delete<{ Params: { id: string } }>("/api/v1/alerts/:id", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const ok = await store.delete(userId, request.params.id);
    return reply.code(ok ? 200 : 404).send({ ok });
  });

  // Send a sample notification through the alert's channels to verify delivery.
  app.post<{ Params: { id: string } }>("/api/v1/alerts/:id/test", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const alert = await store.get(userId, request.params.id);
    if (!alert) return reply.code(404).send({ error: "not_found" });

    const channels = enabledChannels(alert.channels);
    await notifier.deliver({
      alert: {
        id: alert.id,
        userId,
        venue: alert.venue,
        externalMarketId: alert.externalMarketId,
        ...(alert.externalOutcomeId ? { externalOutcomeId: alert.externalOutcomeId } : {}),
        type: alert.type,
        threshold: alert.threshold,
        cooldownSeconds: alert.cooldownSeconds,
        isEnabled: alert.isEnabled,
        channels: alert.channels,
        ...(alert.marketTitle ? { marketTitle: alert.marketTitle } : {}),
      },
      channels,
      title: alert.marketTitle ?? "Test alert",
      body: `Test notification for ${alert.type} ${alert.threshold}`,
      triggeredAt: new Date().toISOString(),
    });
    return reply.send({ ok: true, channels });
  });
}
