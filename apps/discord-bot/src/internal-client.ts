/**
 * Thin client for the API's internal service endpoints. The bot never touches
 * the database or holds keys — it forwards link codes to the API (README 35.13).
 */
export interface InternalClientConfig {
  baseUrl: string;
  secret: string;
}

export type CompleteLinkOutcome =
  | { ok: true; userId: string; alreadyLinked: boolean }
  | { ok: false; code?: string; status: number };

export function createInternalClient(config: InternalClientConfig) {
  return {
    async completeLink(
      provider: "DISCORD" | "TELEGRAM",
      code: string,
      externalUserId: string,
    ): Promise<CompleteLinkOutcome> {
      const res = await fetch(`${config.baseUrl}/api/v1/internal/integrations/complete`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-internal-secret": config.secret,
        },
        body: JSON.stringify({ provider, code, externalUserId }),
      });
      if (res.ok) {
        const data = (await res.json()) as { userId: string; alreadyLinked: boolean };
        return { ok: true, userId: data.userId, alreadyLinked: data.alreadyLinked };
      }
      let errCode: string | undefined;
      try {
        errCode = ((await res.json()) as { code?: string }).code;
      } catch {
        errCode = undefined;
      }
      return { ok: false, status: res.status, ...(errCode ? { code: errCode } : {}) };
    },
  };
}

/** Map an internal link error code to a friendly, non-technical message. */
export function linkErrorMessage(code: string | undefined): string {
  switch (code) {
    case "LINK_TOKEN_NOT_FOUND":
      return "That code was not found. Generate a fresh one on the website.";
    case "LINK_TOKEN_EXPIRED":
      return "That code has expired. Generate a new one on the website.";
    case "LINK_TOKEN_CONSUMED":
      return "That code was already used. Generate a new one on the website.";
    case "IDENTITY_ALREADY_LINKED":
      return "This account is already linked to a different user.";
    default:
      return "Could not link right now. Please try again.";
  }
}
