import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { venueSchema } from "@app/domain";
import type { Env } from "@app/config";
import type { AuthContext } from "../auth-context";
import type { WatchlistStore } from "../watchlists/store";
import { SESSION_COOKIE, verifyOrigin } from "./auth";

export interface WatchlistRouteDeps {
  env: Env;
  ctx: AuthContext;
  store: WatchlistStore;
}

const createBody = z.object({ name: z.string().min(1).max(120) });

const addItemBody = z.object({
  venue: venueSchema,
  externalMarketId: z.string().min(1),
  externalOutcomeId: z.string().optional(),
  displayTitleSnapshot: z.string().min(1).max(500),
  outcomeLabelSnapshot: z.string().max(200).optional(),
  canonicalUrl: z.string().url().optional(),
  note: z.string().max(1000).optional(),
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

export async function registerWatchlistRoutes(
  app: FastifyInstance,
  deps: WatchlistRouteDeps,
): Promise<void> {
  const { env, ctx, store } = deps;

  app.get("/api/v1/watchlists", async (request, reply) => {
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    return reply.send({ data: await store.listWatchlists(userId) });
  });

  app.post("/api/v1/watchlists", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const parsed = createBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request" });
    return reply.code(201).send({ data: await store.createWatchlist(userId, parsed.data.name) });
  });

  app.get<{ Params: { id: string } }>("/api/v1/watchlists/:id", async (request, reply) => {
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const wl = await store.getWatchlist(userId, request.params.id);
    if (!wl) return reply.code(404).send({ error: "not_found" });
    return reply.send({ data: wl });
  });

  app.delete<{ Params: { id: string } }>("/api/v1/watchlists/:id", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const ok = await store.deleteWatchlist(userId, request.params.id);
    return reply.code(ok ? 200 : 404).send({ ok });
  });

  app.post<{ Params: { id: string } }>("/api/v1/watchlists/:id/items", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const parsed = addItemBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request" });
    const { note, ...ref } = parsed.data;
    const result = await store.addItem(userId, request.params.id, ref, note);
    if (!result) return reply.code(404).send({ error: "not_found" });
    return reply.code(201).send({ data: result });
  });

  app.delete<{ Params: { id: string; itemId: string } }>(
    "/api/v1/watchlists/:id/items/:itemId",
    async (request, reply) => {
      if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
      const userId = await requireUser(request, reply, ctx);
      if (!userId) return reply;
      const ok = await store.removeItem(userId, request.params.id, request.params.itemId);
      return reply.code(ok ? 200 : 404).send({ ok });
    },
  );
}
