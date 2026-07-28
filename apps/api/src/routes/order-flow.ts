import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { instrumentTypeSchema, venueSchema } from "@app/domain";
import {
  isOrderFlowError,
  type OrderFlowError,
  type OrderFlowService,
} from "@app/signing";
import type { Env } from "@app/config";
import type { AuthContext } from "../auth-context";
import { verifyOrigin } from "./auth";
import { requireUser } from "./guard";

export interface OrderFlowRouteDeps {
  env: Env;
  ctx: AuthContext;
  flow: OrderFlowService;
}

const draftFields = {
  venue: venueSchema,
  venueAccountId: z.string().min(1),
  instrumentType: instrumentTypeSchema,
  externalMarketId: z.string().min(1),
  externalOutcomeId: z.string().optional(),
  side: z.enum(["BUY", "SELL", "LONG", "SHORT"]),
  orderType: z.enum(["MARKET", "LIMIT", "GTC", "GTD", "FOK", "FAK"]),
  amountType: z.enum(["USD", "SHARES", "COLLATERAL", "POSITION_NOTIONAL"]),
  amount: z.string().min(1),
  limitPrice: z.string().optional(),
  leverage: z.string().optional(),
  reduceOnly: z.boolean().optional(),
  takeProfit: z.string().optional(),
  stopLoss: z.string().optional(),
  marketTitle: z.string().max(500).optional(),
  outcomeLabel: z.string().max(200).optional(),
};

const createBody = z.object(draftFields);
const patchBody = z.object(draftFields).partial();
const submitBody = z.object({
  token: z.string().min(1),
  signedPayload: z.unknown(),
  idempotencyKey: z.string().min(1).max(200),
});

export function orderFlowStatus(code: OrderFlowError["code"]): number {
  switch (code) {
    case "DRAFT_NOT_FOUND":
      return 404;
    case "VALIDATION_ERROR":
    case "SIGNATURE_INVALID":
      return 400;
    case "TOKEN_NOT_FOUND":
    case "TOKEN_MISMATCH":
      return 404;
    case "TOKEN_EXPIRED":
    case "TOKEN_CONSUMED":
      return 410;
    case "INVALID_STATE":
    case "IDEMPOTENCY_CONFLICT":
    case "PRICE_MOVED":
      return 409;
    case "BLOCKED_BY_RISK":
      return 403;
    default:
      return 400;
  }
}

async function run<T>(reply: FastifyReply, fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch (error) {
    if (isOrderFlowError(error)) {
      await reply.code(orderFlowStatus(error.code)).send({ error: "order_flow", code: error.code });
      return undefined;
    }
    reply.log.error(error);
    await reply.code(500).send({ error: "internal_error" });
    return undefined;
  }
}

export async function registerOrderFlowRoutes(
  app: FastifyInstance,
  deps: OrderFlowRouteDeps,
): Promise<void> {
  const { env, ctx, flow } = deps;

  app.post("/api/v1/order-drafts", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const parsed = createBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request" });
    const data = await run(reply, () => flow.createDraft(userId, { ...parsed.data, source: "WEB" }));
    if (data) return reply.code(201).send({ data });
    return reply;
  });

  app.get<{ Params: { id: string } }>("/api/v1/order-drafts/:id", async (request, reply) => {
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const data = await run(reply, () => flow.getDraft(userId, request.params.id));
    if (data) return reply.send({ data });
    return reply;
  });

  app.patch<{ Params: { id: string } }>("/api/v1/order-drafts/:id", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const parsed = patchBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request" });
    const data = await run(reply, () => flow.editDraft(userId, request.params.id, parsed.data));
    if (data) return reply.send({ data });
    return reply;
  });

  app.post<{ Params: { id: string } }>("/api/v1/order-drafts/:id/review", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const data = await run(reply, () => flow.reviewDraft(userId, request.params.id));
    if (data) return reply.send({ data });
    return reply;
  });

  app.post<{ Params: { id: string } }>(
    "/api/v1/order-drafts/:id/create-signing-request",
    async (request, reply) => {
      if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
      const userId = await requireUser(request, reply, ctx);
      if (!userId) return reply;
      const data = await run(reply, () => flow.createSigningRequest(userId, request.params.id));
      if (data) {
        return reply.send({
          data: {
            ...data,
            confirmUrl: `${env.APP_URL}/trade/confirm/${data.token}`,
          },
        });
      }
      return reply;
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/v1/order-drafts/:id/submit-signed",
    async (request, reply) => {
      if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
      const userId = await requireUser(request, reply, ctx);
      if (!userId) return reply;
      const parsed = submitBody.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: "invalid_request" });
      const data = await run(reply, () =>
        flow.submitSigned(userId, parsed.data.token, parsed.data.signedPayload, parsed.data.idempotencyKey),
      );
      if (data) return reply.send({ data });
      return reply;
    },
  );

  app.get<{ Params: { token: string } }>(
    "/api/v1/order-drafts/by-token/:token",
    async (request, reply) => {
      const userId = await requireUser(request, reply, ctx);
      if (!userId) return reply;
      const data = await run(reply, () => flow.loadByToken(userId, request.params.token));
      if (data) return reply.send({ data });
      return reply;
    },
  );

  app.post<{ Params: { id: string } }>("/api/v1/orders/:id/cancel-request", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const data = await run(reply, () => flow.cancelDraft(userId, request.params.id));
    if (data) return reply.send({ data });
    return reply;
  });
}
