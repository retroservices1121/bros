import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { AuthError } from "@app/auth";
import type { Env } from "@app/config";
import type { AuthContext } from "../auth-context";

export const SESSION_COOKIE = "tt_session";
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

const nonceBody = z.object({
  walletAddress: z.string().min(1),
  chainId: z.number().int().positive(),
});

const verifyBody = z.object({
  walletAddress: z.string().min(1),
  chainId: z.number().int().positive(),
  nonce: z.string().min(1),
  signature: z.string().min(1),
});

export interface AuthRouteDeps {
  env: Env;
  ctx: AuthContext;
}

export async function registerAuthRoutes(app: FastifyInstance, deps: AuthRouteDeps): Promise<void> {
  const { env, ctx } = deps;

  app.post("/api/v1/auth/wallet/nonce", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const parsed = nonceBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request" });

    try {
      const result = await ctx.auth.issueWalletNonce({
        walletAddress: parsed.data.walletAddress,
        chainId: parsed.data.chainId,
        domain: ctx.domain,
      });
      return reply.send({
        message: result.message,
        nonce: result.nonce,
        expiresAt: result.expiresAt,
      });
    } catch {
      return reply.code(400).send({ error: "invalid_address" });
    }
  });

  app.post("/api/v1/auth/wallet/verify", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const parsed = verifyBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request" });

    try {
      const result = await ctx.auth.verifyWallet({
        walletAddress: parsed.data.walletAddress,
        chainId: parsed.data.chainId,
        nonce: parsed.data.nonce,
        signature: parsed.data.signature,
        correlationId: request.id,
        ...(request.headers["user-agent"]
          ? { userAgent: String(request.headers["user-agent"]) }
          : {}),
      });
      setSessionCookie(reply, result.sessionToken, env);
      return reply.send({ userId: result.userId, isNewUser: result.isNewUser });
    } catch (error) {
      if (error instanceof AuthError) {
        return reply.code(401).send({ error: "auth_failed", code: error.code });
      }
      request.log.error(error);
      return reply.code(500).send({ error: "internal_error" });
    }
  });

  app.get("/api/v1/auth/session", async (request, reply) => {
    const token = request.cookies[SESSION_COOKIE];
    if (!token) return reply.send({ authenticated: false });
    const session = await ctx.auth.authenticate(token);
    if (!session) return reply.send({ authenticated: false });
    return reply.send({ authenticated: true, userId: session.userId });
  });

  app.post("/api/v1/auth/logout", async (request, reply) => {
    const token = request.cookies[SESSION_COOKIE];
    if (token) await ctx.auth.logout(token);
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return reply.send({ ok: true });
  });
}

function setSessionCookie(reply: FastifyReply, token: string, env: Env): void {
  reply.setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

/**
 * Origin-based CSRF protection (README 23). When an Origin header is present it
 * must match APP_URL. Absent Origin (server-to-server, tests) is allowed here;
 * combined with SameSite=strict cookies this blocks cross-site form posts.
 */
function verifyOrigin(request: FastifyRequest, env: Env): boolean {
  const origin = request.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(env.APP_URL).origin;
  } catch {
    return false;
  }
}

export { verifyOrigin };
