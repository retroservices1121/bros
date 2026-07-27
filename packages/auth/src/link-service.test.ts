import { describe, expect, it } from "vitest";
import { LinkService } from "./link-service";
import type { Clock } from "./ports";
import {
  createInMemoryAuditSink,
  createInMemoryLinkTokenStore,
  createInMemoryUserStore,
} from "./testing";

function makeService(clock: Clock) {
  const linkTokens = createInMemoryLinkTokenStore();
  const users = createInMemoryUserStore();
  const audit = createInMemoryAuditSink();
  const service = new LinkService(
    { linkTokens, users, audit, clock },
    { pepper: "test-pepper", linkTtlMs: 10 * 60 * 1000 },
  );
  return { service, users, audit };
}

describe("LinkService — bot account linking", () => {
  it("issues a code and links a Discord identity", async () => {
    const clock: Clock = { now: () => new Date("2026-01-01T00:00:00.000Z") };
    const { service, users } = makeService(clock);

    const { code } = await service.issueLinkCode("user_42", "DISCORD");
    const result = await service.completeLink("DISCORD", code, "discord-user-999");

    expect(result.userId).toBe("user_42");
    expect(result.alreadyLinked).toBe(false);
    expect(await users.findUserIdByIdentity("DISCORD", "discord-user-999")).toBe("user_42");
  });

  it("is case-insensitive and trims the code", async () => {
    const clock: Clock = { now: () => new Date("2026-01-01T00:00:00.000Z") };
    const { service } = makeService(clock);
    const { code } = await service.issueLinkCode("user_1", "TELEGRAM");
    const result = await service.completeLink("TELEGRAM", `  ${code.toLowerCase()} `, "tg-1");
    expect(result.userId).toBe("user_1");
  });

  it("rejects a reused code", async () => {
    const clock: Clock = { now: () => new Date("2026-01-01T00:00:00.000Z") };
    const { service } = makeService(clock);
    const { code } = await service.issueLinkCode("user_1", "DISCORD");
    await service.completeLink("DISCORD", code, "d-1");
    await expect(service.completeLink("DISCORD", code, "d-1")).rejects.toMatchObject({
      code: "LINK_TOKEN_CONSUMED",
    });
  });

  it("rejects an expired code", async () => {
    let current = new Date("2026-01-01T00:00:00.000Z");
    const clock: Clock = { now: () => current };
    const { service } = makeService(clock);
    const { code } = await service.issueLinkCode("user_1", "DISCORD");
    current = new Date(current.getTime() + 11 * 60 * 1000);
    await expect(service.completeLink("DISCORD", code, "d-1")).rejects.toMatchObject({
      code: "LINK_TOKEN_EXPIRED",
    });
  });

  it("rejects the wrong provider for a code", async () => {
    const clock: Clock = { now: () => new Date("2026-01-01T00:00:00.000Z") };
    const { service } = makeService(clock);
    const { code } = await service.issueLinkCode("user_1", "DISCORD");
    await expect(service.completeLink("TELEGRAM", code, "tg-1")).rejects.toMatchObject({
      code: "LINK_TOKEN_NOT_FOUND",
    });
  });

  it("rejects linking an identity already owned by another user", async () => {
    const clock: Clock = { now: () => new Date("2026-01-01T00:00:00.000Z") };
    const { service, users } = makeService(clock);
    await users.linkIdentity("user_owner", "DISCORD", "shared-discord");
    const { code } = await service.issueLinkCode("user_other", "DISCORD");
    await expect(service.completeLink("DISCORD", code, "shared-discord")).rejects.toMatchObject({
      code: "IDENTITY_ALREADY_LINKED",
    });
  });
});
