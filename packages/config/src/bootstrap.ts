import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { config as loadDotenvFile } from "dotenv";
import { loadEnv, type Env } from "./env";

/**
 * Locate the monorepo-root `.env` by walking up from a starting directory.
 * Returns undefined if none is found (e.g. in production, where Railway injects
 * real environment variables and no file exists).
 */
export function findEnvFile(startDir: string = process.cwd()): string | undefined {
  let dir = startDir;
  // Walk up to the filesystem root.
  for (;;) {
    const candidate = join(dir, ".env");
    if (existsSync(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

/**
 * Load the root `.env` (if present) WITHOUT overriding real environment
 * variables, then validate. Use this in service entrypoints. In production the
 * file is typically absent and real env vars are validated directly.
 */
export function bootstrapEnv(): Env {
  if (process.env.NODE_ENV !== "production") {
    const envFile = findEnvFile();
    if (envFile) {
      // override:false — never clobber variables already set by the platform.
      loadDotenvFile({ path: envFile, override: false });
    }
  }
  return loadEnv();
}
