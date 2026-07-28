import type { PrismaClient } from "@app/database";
import type { Venue } from "@app/domain";
import type { AlertQuery, AlertStateStore, Notifier } from "./ports";
import { alertTypeSchema, type AlertChannel, type AlertDefinition } from "./types";

/** Prisma-backed adapters for the alert engine (shared by API and worker). */

interface AlertRow {
  id: string;
  userId: string;
  venue: Venue | null;
  externalMarketId: string | null;
  externalOutcomeId: string | null;
  type: string;
  thresholdDecimal: string;
  cooldownSeconds: number;
  isEnabled: boolean;
  lastTriggeredAt: Date | null;
  channelWeb: boolean;
  channelDiscord: boolean;
  channelTelegram: boolean;
  marketReference?: { displayTitleSnapshot: string } | null;
}

function toDefinition(row: AlertRow): AlertDefinition | null {
  const type = alertTypeSchema.safeParse(row.type);
  if (!type.success || !row.venue || !row.externalMarketId) return null;
  const def: AlertDefinition = {
    id: row.id,
    userId: row.userId,
    venue: row.venue,
    externalMarketId: row.externalMarketId,
    type: type.data,
    threshold: row.thresholdDecimal,
    cooldownSeconds: row.cooldownSeconds,
    isEnabled: row.isEnabled,
    channels: { web: row.channelWeb, discord: row.channelDiscord, telegram: row.channelTelegram },
  };
  if (row.externalOutcomeId) def.externalOutcomeId = row.externalOutcomeId;
  if (row.lastTriggeredAt) def.lastTriggeredAt = row.lastTriggeredAt;
  if (row.marketReference?.displayTitleSnapshot) def.marketTitle = row.marketReference.displayTitleSnapshot;
  return def;
}

export function createPrismaAlertQuery(prisma: PrismaClient): AlertQuery {
  return {
    async findEnabledByMarket(venue: Venue, externalMarketId: string) {
      const rows = await prisma.alert.findMany({
        where: { isEnabled: true, venue, externalMarketId },
        include: { marketReference: { select: { displayTitleSnapshot: true } } },
      });
      return rows.map((r) => toDefinition(r as AlertRow)).filter((d): d is AlertDefinition => d !== null);
    },
    async listActiveMarkets() {
      const rows = await prisma.alert.findMany({
        where: { isEnabled: true, venue: { not: null }, externalMarketId: { not: null } },
        select: { venue: true, externalMarketId: true, externalOutcomeId: true },
        distinct: ["venue", "externalMarketId", "externalOutcomeId"],
      });
      return rows
        .filter((r) => r.venue && r.externalMarketId)
        .map((r) => ({
          venue: r.venue as Venue,
          externalMarketId: r.externalMarketId as string,
          ...(r.externalOutcomeId ? { externalOutcomeId: r.externalOutcomeId } : {}),
        }));
    },
  };
}

export function createPrismaAlertState(prisma: PrismaClient): AlertStateStore {
  return {
    async recordTrigger(input) {
      try {
        const trigger = await prisma.alertTrigger.create({
          data: {
            alertId: input.alertId,
            dedupeKey: input.dedupeKey,
            observedValue: input.observedValue ?? null,
            triggeredAt: input.triggeredAt,
          },
          select: { id: true },
        });
        return { inserted: true, triggerId: trigger.id };
      } catch (error) {
        // Unique violation on dedupeKey → a concurrent/restarted evaluator won.
        if (isUniqueViolation(error)) return { inserted: false };
        throw error;
      }
    },
    async markTriggered(alertId, at) {
      await prisma.alert.update({ where: { id: alertId }, data: { lastTriggeredAt: at } });
    },
  };
}

/**
 * Outbox notifier. Web deliveries are marked DELIVERED (read from the in-app
 * feed); Discord/Telegram deliveries are recorded PENDING for the delivery
 * worker to push. No live prices are stored — only notification content.
 */
export function createPrismaNotifier(prisma: PrismaClient): Notifier {
  return {
    async deliver(request) {
      const channelEnum: Record<AlertChannel, "WEB" | "DISCORD" | "TELEGRAM"> = {
        WEB: "WEB",
        DISCORD: "DISCORD",
        TELEGRAM: "TELEGRAM",
      };
      await prisma.notificationDelivery.createMany({
        data: request.channels.map((channel) => ({
          userId: request.alert.userId,
          alertTriggerId: request.triggerId ?? null,
          channel: channelEnum[channel],
          status: channel === "WEB" ? ("DELIVERED" as const) : ("PENDING" as const),
          title: request.title,
          body: request.body,
          deliveredAt: channel === "WEB" ? new Date(request.triggeredAt) : null,
        })),
      });
    },
  };
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}
