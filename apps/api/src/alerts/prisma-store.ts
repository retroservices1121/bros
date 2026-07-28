import { prisma } from "@app/database";
import type { AlertType } from "@app/alert-engine";
import { alertTypeSchema } from "@app/alert-engine";
import type { Venue } from "@app/domain";
import { operatorForType, type AlertCreateInput, type AlertStore, type AlertUpdateInput, type AlertView } from "./store";

interface PrismaAlertRow {
  id: string;
  venue: Venue | null;
  externalMarketId: string | null;
  externalOutcomeId: string | null;
  type: string;
  thresholdDecimal: string;
  cooldownSeconds: number;
  isEnabled: boolean;
  channelWeb: boolean;
  channelDiscord: boolean;
  channelTelegram: boolean;
  lastTriggeredAt: Date | null;
  createdAt: Date;
  marketReference?: { displayTitleSnapshot: string } | null;
}

function toView(row: PrismaAlertRow): AlertView {
  const type = (alertTypeSchema.safeParse(row.type).success ? row.type : "PRICE_ABOVE") as AlertType;
  const view: AlertView = {
    id: row.id,
    venue: (row.venue ?? "POLYMARKET") as Venue,
    externalMarketId: row.externalMarketId ?? "",
    type,
    threshold: row.thresholdDecimal,
    cooldownSeconds: row.cooldownSeconds,
    isEnabled: row.isEnabled,
    channels: { web: row.channelWeb, discord: row.channelDiscord, telegram: row.channelTelegram },
    createdAt: row.createdAt.toISOString(),
  };
  if (row.externalOutcomeId) view.externalOutcomeId = row.externalOutcomeId;
  if (row.marketReference?.displayTitleSnapshot) view.marketTitle = row.marketReference.displayTitleSnapshot;
  if (row.lastTriggeredAt) view.lastTriggeredAt = row.lastTriggeredAt.toISOString();
  return view;
}

const INCLUDE = { marketReference: { select: { displayTitleSnapshot: true } } } as const;

export function createPrismaAlertStore(): AlertStore {
  return {
    async list(userId) {
      const rows = await prisma.alert.findMany({
        where: { userId },
        include: INCLUDE,
        orderBy: { createdAt: "desc" },
      });
      return rows.map((r) => toView(r as PrismaAlertRow));
    },

    async get(userId, id) {
      const row = await prisma.alert.findFirst({ where: { id, userId }, include: INCLUDE });
      return row ? toView(row as PrismaAlertRow) : null;
    },

    async create(userId, input: AlertCreateInput) {
      // Upsert a stable market reference to hold the title snapshot.
      const existingRef = await prisma.marketReference.findFirst({
        where: {
          venue: input.venue,
          externalMarketId: input.externalMarketId,
          externalOutcomeId: input.externalOutcomeId ?? null,
        },
        select: { id: true },
      });
      const marketReferenceId =
        existingRef?.id ??
        (
          await prisma.marketReference.create({
            data: {
              venue: input.venue,
              externalMarketId: input.externalMarketId,
              externalOutcomeId: input.externalOutcomeId ?? null,
              displayTitleSnapshot: input.marketTitle,
            },
            select: { id: true },
          })
        ).id;

      const row = await prisma.alert.create({
        data: {
          userId,
          marketReferenceId,
          venue: input.venue,
          externalMarketId: input.externalMarketId,
          externalOutcomeId: input.externalOutcomeId ?? null,
          type: input.type,
          operator: operatorForType(input.type),
          thresholdDecimal: input.threshold,
          cooldownSeconds: input.cooldownSeconds ?? 60,
          isEnabled: input.isEnabled ?? true,
          channelWeb: input.channels.web,
          channelDiscord: input.channels.discord,
          channelTelegram: input.channels.telegram,
        },
        include: INCLUDE,
      });
      return toView(row as PrismaAlertRow);
    },

    async update(userId, id, patch: AlertUpdateInput) {
      const owned = await prisma.alert.findFirst({ where: { id, userId }, select: { id: true } });
      if (!owned) return null;
      const row = await prisma.alert.update({
        where: { id },
        data: {
          ...(patch.threshold !== undefined ? { thresholdDecimal: patch.threshold } : {}),
          ...(patch.cooldownSeconds !== undefined ? { cooldownSeconds: patch.cooldownSeconds } : {}),
          ...(patch.isEnabled !== undefined ? { isEnabled: patch.isEnabled } : {}),
          ...(patch.channels
            ? {
                channelWeb: patch.channels.web,
                channelDiscord: patch.channels.discord,
                channelTelegram: patch.channels.telegram,
              }
            : {}),
        },
        include: INCLUDE,
      });
      return toView(row as PrismaAlertRow);
    },

    async delete(userId, id) {
      const result = await prisma.alert.deleteMany({ where: { id, userId } });
      return result.count > 0;
    },
  };
}
