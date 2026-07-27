import type { FastifyInstance } from "fastify";
import type { Env } from "@app/config";

export interface HealthDeps {
  env: Env;
  databaseProbe: () => Promise<boolean>;
}

/**
 * README 29 — Liveness and readiness.
 *   /health/live  : process is up.
 *   /health/ready : process initialized, DB reachable, env loaded.
 * Readiness must NOT fail solely because an optional venue API is down.
 */
export async function registerHealthRoutes(
  app: FastifyInstance,
  deps: HealthDeps,
): Promise<void> {
  app.get("/health/live", async () => ({ status: "ok", service: "api" }));

  app.get("/health/ready", async (_request, reply) => {
    const databaseReady = await deps.databaseProbe();
    const ready = databaseReady;

    const body = {
      status: ready ? "ok" : "degraded",
      checks: {
        processInitialized: true,
        environmentLoaded: true,
        databaseReachable: databaseReady,
      },
    };

    reply.code(ready ? 200 : 503);
    return body;
  });
}
