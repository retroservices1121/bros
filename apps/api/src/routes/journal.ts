import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Env } from "@app/config";
import type { AuthContext } from "../auth-context";
import type { JournalStore } from "../journal/store";
import { STRATEGY_TAGS } from "../journal/store";
import { verifyOrigin } from "./auth";
import { requireUser } from "./guard";

export interface JournalRouteDeps {
  env: Env;
  ctx: AuthContext;
  store: JournalStore;
}

const updateBody = z.object({
  strategyTag: z.enum(STRATEGY_TAGS).nullable().optional(),
  userNotes: z.string().max(2000).nullable().optional(),
});

export async function registerJournalRoutes(
  app: FastifyInstance,
  deps: JournalRouteDeps,
): Promise<void> {
  const { env, ctx, store } = deps;

  app.get("/api/v1/journal", async (request, reply) => {
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    return reply.send({ data: await store.list(userId, { limit: 200 }) });
  });

  // /trades is the same user trade history surfaced under a trading-oriented path.
  app.get("/api/v1/trades", async (request, reply) => {
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    return reply.send({ data: await store.list(userId, { limit: 200 }) });
  });

  app.get<{ Params: { id: string } }>("/api/v1/journal/:id", async (request, reply) => {
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const entry = await store.get(userId, request.params.id);
    if (!entry) return reply.code(404).send({ error: "not_found" });
    return reply.send({ data: entry });
  });

  app.patch<{ Params: { id: string } }>("/api/v1/journal/:id", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const parsed = updateBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request" });
    const updated = await store.update(userId, request.params.id, parsed.data);
    if (!updated) return reply.code(404).send({ error: "not_found" });
    return reply.send({ data: updated });
  });

  app.get("/api/v1/journal/tags", async (_request, reply) => {
    return reply.send({ data: STRATEGY_TAGS });
  });
}
