import { bootstrapEnv } from "@app/config";
import { buildApp } from "./app";

async function main(): Promise<void> {
  const env = bootstrapEnv();
  const app = await buildApp({ env });

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info({ signal }, "Shutting down API");
    await app.close();
    process.exit(0);
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));

  try {
    // "::" binds dual-stack (IPv6 + IPv4-mapped). Railway's private network and
    // its healthchecks are IPv6-only, so "0.0.0.0" is unreachable there even
    // though the process is plainly listening.
    await app.listen({ port: env.API_PORT, host: "::" });
    app.log.info(`API listening on port ${env.API_PORT}`);
  } catch (error) {
    app.log.error(error);
    process.exit(1);
  }
}

void main();
