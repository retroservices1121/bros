import { timingSafeEqual } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { AuthError } from "@app/auth";
import type { Env } from "@app/config";
import type { AuthContext } from "../auth-context";

export interface InternalRouteDeps {
  env: Env;
  ctx: AuthContext;
}

const completeLinkBody = z.object({
  provider: z.enum(["DISCORD", "TELEGRAM"]),
  code: z.string().min(1),
  externalUserId: z.string().min(1),
});

/**
 * Internal service endpoints, called by the bot services (README 22). Protected
 * by a shared service secret. Bots forward the link code + platform user id here
 * to complete account linking — bots never touch the database directly.
 */
export async function registerInternalRoutes(
  app: FastifyInstance,
  deps: InternalRouteDeps,
): Promise<void> {
  const { env, ctx } = deps;

  app.post("/api/v1/internal/integrations/complete", async (request, reply) => {
    if (!verifyServiceSecret(request, env)) {
      return reply.code(401).send({ error: "unauthorized" });
    }
    const parsed = completeLinkBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request" });

    try {
      const result = await ctx.link.completeLink(
        parsed.data.provider,
        parsed.data.code,
        parsed.data.externalUserId,
        request.id,
      );
      return reply.send({ ok: true, userId: result.userId, alreadyLinked: result.alreadyLinked });
    } catch (error) {
      if (error instanceof AuthError) {
        return reply.code(400).send({ error: "link_failed", code: error.code });
      }
      request.log.error(error);
      return reply.code(500).send({ error: "internal_error" });
    }
  });
}

function verifyServiceSecret(request: FastifyRequest, env: Env): boolean {
  const provided = request.headers["x-internal-secret"];
  if (typeof provided !== "string" || provided.length === 0) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(env.INTERNAL_SERVICE_SECRET);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export { verifyServiceSecret };
