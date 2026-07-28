import { VenueError } from "@app/domain";

/** Minimal fetch surface, injectable so tests avoid the network. */
export interface HttpResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  text(): Promise<string>;
}

export type FetchLike = (
  url: string,
  init?: { headers?: Record<string, string>; signal?: AbortSignal },
) => Promise<HttpResponse>;

export const globalFetch: FetchLike = (url, init) =>
  fetch(url, init) as unknown as Promise<HttpResponse>;

export interface HttpGetOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  /** Endpoint classification used only for error context/logging. */
  endpointClass?: string;
}

/**
 * GET JSON with timeout and normalized {@link VenueError} mapping (README 31).
 * Never includes credentials in error context.
 */
export async function httpGetJson(
  fetchImpl: FetchLike,
  url: string,
  options: HttpGetOptions = {},
): Promise<unknown> {
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? 8000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      signal: controller.signal,
      ...(options.headers ? { headers: options.headers } : {}),
    });
    if (!res.ok) {
      throw mapHttpError(res.status, options.endpointClass);
    }
    return await res.json();
  } catch (error) {
    if (error instanceof VenueError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new VenueError("VENUE_UNAVAILABLE", "Polymarket request timed out", {
        venue: "POLYMARKET",
        ...(options.endpointClass ? { endpointClass: options.endpointClass } : {}),
      });
    }
    throw new VenueError("VENUE_UNAVAILABLE", "Polymarket request failed", {
      venue: "POLYMARKET",
      ...(options.endpointClass ? { endpointClass: options.endpointClass } : {}),
    });
  } finally {
    clearTimeout(timer);
  }
}

function mapHttpError(status: number, endpointClass?: string): VenueError {
  const ctx = {
    venue: "POLYMARKET" as const,
    httpStatus: status,
    ...(endpointClass ? { endpointClass } : {}),
  };
  if (status === 404) return new VenueError("MARKET_NOT_FOUND", "Not found", ctx);
  if (status === 429) return new VenueError("RATE_LIMITED", "Rate limited by venue", ctx);
  if (status >= 500) return new VenueError("VENUE_UNAVAILABLE", "Venue error", ctx);
  return new VenueError("UNKNOWN", `Unexpected status ${status}`, ctx);
}
