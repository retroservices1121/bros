import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { venueSchema } from "@app/domain";
import type { Env } from "@app/config";
import type { AuthContext } from "../auth-context";
import type { VenueAccountStore } from "../venue-accounts/store";
import { verifyOrigin } from "./auth";
import { requireUser } from "./guard";

export interface VenueAccountRouteDeps {
  env: Env;
  ctx: AuthContext;
  store: VenueAccountStore;
}

const createBody = z
  .object({
    venue: venueSchema,
    displayName: z.string().min(1).max(120),
    walletAddress: z.string().min(1).optional(),
    externalAccountId: z.string().min(1).optional(),
  })
  .refine((v) => v.walletAddress || v.externalAccountId, {
    message: "walletAddress or externalAccountId is required",
  });

export async function registerVenueAccountRoutes(
  app: FastifyInstance,
  deps: VenueAccountRouteDeps,
): Promise<void> {
  const { env, ctx, store } = deps;

  app.get("/api/v1/venue-accounts", async (request, reply) => {
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    return reply.send({ data: await store.list(userId) });
  });

  app.post("/api/v1/venue-accounts", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const parsed = createBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request" });
    return reply.code(201).send({ data: await store.create(userId, parsed.data) });
  });

  app.get<{ Params: { id: string } }>("/api/v1/venue-accounts/:id", async (request, reply) => {
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const account = await store.get(userId, request.params.id);
    if (!account) return reply.code(404).send({ error: "not_found" });
    return reply.send({ data: account });
  });

  app.delete<{ Params: { id: string } }>("/api/v1/venue-accounts/:id", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const ok = await store.delete(userId, request.params.id);
    return reply.code(ok ? 200 : 404).send({ ok });
  });
}
