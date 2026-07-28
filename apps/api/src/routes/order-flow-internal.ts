import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { instrumentTypeSchema, venueSchema } from "@app/domain";
import { isOrderFlowError, type OrderFlowService } from "@app/signing";
import type { Env } from "@app/config";
import { verifyServiceSecret } from "./internal";
import { orderFlowStatus } from "./order-flow";

export interface IdentityResolver {
  resolveUserId(
    provider: "DISCORD" | "TELEGRAM",
    externalUserId: string,
  ): Promise<string | null>;
}

export interface OrderFlowInternalDeps {
  env: Env;
  flow: OrderFlowService;
  identity: IdentityResolver;
}

const body = z.object({
  provider: z.enum(["DISCORD", "TELEGRAM"]),
  externalUserId: z.string().min(1),
  draft: z.object({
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
    marketTitle: z.string().max(500).optional(),
    outcomeLabel: z.string().max(200).optional(),
  }),
});

/**
 * Bot-initiated order draft (README 3.3, 13.3, 14). A bot forwards the platform
 * user id + draft; the API resolves the linked account, creates a draft and a
 * secure signing request, and returns a website confirmation URL. The bot never
 * authorizes — only a website wallet signature can (README 3.3).
 */
export async function registerOrderFlowInternalRoutes(
  app: FastifyInstance,
  deps: OrderFlowInternalDeps,
): Promise<void> {
  const { env, flow, identity } = deps;

  app.post("/api/v1/internal/order-drafts", async (request, reply) => {
    if (!verifyServiceSecret(request, env)) {
      return reply.code(401).send({ error: "unauthorized" });
    }
    const parsed = body.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request" });

    const userId = await identity.resolveUserId(parsed.data.provider, parsed.data.externalUserId);
    if (!userId) return reply.code(404).send({ error: "not_linked" });

    const source = parsed.data.provider;
    try {
      const draft = await flow.createDraft(userId, { ...parsed.data.draft, source });
      const signing = await flow.createSigningRequest(userId, draft.id, {
        source,
        sourceUserId: parsed.data.externalUserId,
      });
      return reply.code(201).send({
        data: {
          draftId: draft.id,
          expiresAt: signing.expiresAt,
          confirmUrl: `${env.APP_URL}/trade/confirm/${signing.token}`,
          review: signing.review,
        },
      });
    } catch (error) {
      if (isOrderFlowError(error)) {
        return reply.code(orderFlowStatus(error.code)).send({ error: "order_flow", code: error.code });
      }
      request.log.error(error);
      return reply.code(500).send({ error: "internal_error" });
    }
  });
}
