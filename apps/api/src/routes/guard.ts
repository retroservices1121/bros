import type { FastifyReply, FastifyRequest } from "fastify";
import type { AuthContext } from "../auth-context";
import { SESSION_COOKIE } from "./auth";

/** Resolve the authenticated user id or send 401. Returns null when unauthorized. */
export async function requireUser(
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
