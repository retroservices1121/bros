import { prisma, Prisma } from "@app/database";
import type {
  DraftStore,
  IdempotencyStore,
  ReceiptStore,
  SecureTokenStore,
} from "@app/signing";
import type { DraftRecord } from "@app/signing";
import type { AmountType, InstrumentType, OrderSide, OrderStatus, OrderType, Venue } from "@app/domain";

/* eslint-disable @typescript-eslint/no-explicit-any */

function rowToDraft(r: any): DraftRecord {
  const draft: DraftRecord = {
    id: r.id,
    userId: r.userId,
    venueAccountId: r.venueAccountId,
    venue: r.venue as Venue,
    instrumentType: r.instrumentType as InstrumentType,
    externalMarketId: r.externalMarketId,
    side: r.side as OrderSide,
    orderType: r.orderType as OrderType,
    amountType: r.amountType as AmountType,
    amount: r.amount,
    source: r.source as DraftRecord["source"],
    status: r.status as OrderStatus,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
  if (r.externalOutcomeId) draft.externalOutcomeId = r.externalOutcomeId;
  if (r.limitPrice) draft.limitPrice = r.limitPrice;
  if (r.leverage) draft.leverage = r.leverage;
  if (r.reduceOnly !== null) draft.reduceOnly = r.reduceOnly;
  if (r.takeProfit) draft.takeProfit = r.takeProfit;
  if (r.stopLoss) draft.stopLoss = r.stopLoss;
  if (r.sourceContextId) draft.sourceContextId = r.sourceContextId;
  if (r.marketTitle) draft.marketTitle = r.marketTitle;
  if (r.outcomeLabel) draft.outcomeLabel = r.outcomeLabel;
  if (r.reviewJson) draft.reviewSummary = r.reviewJson;
  if (r.priceSnapshot) draft.priceSnapshot = r.priceSnapshot;
  if (r.orderFingerprint) draft.orderFingerprint = r.orderFingerprint;
  if (r.signingPayloadJson) draft.signingPayload = r.signingPayloadJson;
  if (r.signingExpiresAt) draft.signingExpiresAt = r.signingExpiresAt.toISOString();
  return draft;
}

function draftToData(d: DraftRecord): any {
  return {
    id: d.id,
    userId: d.userId,
    venueAccountId: d.venueAccountId,
    venue: d.venue,
    instrumentType: d.instrumentType,
    externalMarketId: d.externalMarketId,
    externalOutcomeId: d.externalOutcomeId ?? null,
    side: d.side,
    orderType: d.orderType,
    amountType: d.amountType,
    amount: d.amount,
    limitPrice: d.limitPrice ?? null,
    leverage: d.leverage ?? null,
    reduceOnly: d.reduceOnly ?? null,
    takeProfit: d.takeProfit ?? null,
    stopLoss: d.stopLoss ?? null,
    source: d.source,
    sourceContextId: d.sourceContextId ?? null,
    marketTitle: d.marketTitle ?? null,
    outcomeLabel: d.outcomeLabel ?? null,
    status: d.status,
    reviewJson: d.reviewSummary
      ? (d.reviewSummary as unknown as Prisma.InputJsonValue)
      : Prisma.JsonNull,
    priceSnapshot: d.priceSnapshot ?? null,
    orderFingerprint: d.orderFingerprint ?? null,
    signingPayloadJson:
      d.signingPayload !== undefined && d.signingPayload !== null
        ? (d.signingPayload as Prisma.InputJsonValue)
        : Prisma.JsonNull,
    signingExpiresAt: d.signingExpiresAt ? new Date(d.signingExpiresAt) : null,
  };
}

export function createPrismaDraftStore(): DraftStore {
  return {
    async create(record) {
      await prisma.orderDraft.create({ data: draftToData(record) });
    },
    async get(id) {
      const row = await prisma.orderDraft.findUnique({ where: { id } });
      return row ? rowToDraft(row) : null;
    },
    async update(record) {
      const { id: _id, ...data } = draftToData(record);
      await prisma.orderDraft.update({ where: { id: record.id }, data });
    },
  };
}

export function createPrismaSecureTokenStore(): SecureTokenStore {
  return {
    async create(input) {
      await prisma.secureActionToken.create({
        data: {
          tokenHash: input.tokenHash,
          draftId: input.draftId,
          userId: input.userId,
          source: input.source,
          sourceUserId: input.sourceUserId ?? null,
          expiresAt: input.expiresAt,
        },
      });
    },
    async findByHash(tokenHash) {
      const row = await prisma.secureActionToken.findUnique({ where: { tokenHash } });
      if (!row) return null;
      return {
        draftId: row.draftId,
        userId: row.userId,
        source: row.source,
        ...(row.sourceUserId ? { sourceUserId: row.sourceUserId } : {}),
        expiresAt: row.expiresAt,
        consumedAt: row.consumedAt,
      };
    },
    async consume(tokenHash, at) {
      await prisma.secureActionToken.updateMany({
        where: { tokenHash, consumedAt: null },
        data: { consumedAt: at },
      });
    },
    async invalidateForDraft(draftId, at) {
      await prisma.secureActionToken.updateMany({
        where: { draftId, consumedAt: null },
        data: { consumedAt: at },
      });
    },
  };
}

export function createPrismaIdempotencyStore(): IdempotencyStore {
  return {
    async get(userId, key) {
      const row = await prisma.idempotencyRecord.findUnique({
        where: { userId_key: { userId, key } },
      });
      return row ? { requestHash: row.requestHash, receiptJson: row.receiptJson } : null;
    },
    async put(input) {
      await prisma.idempotencyRecord.create({
        data: {
          userId: input.userId,
          key: input.key,
          requestHash: input.requestHash,
          receiptJson: input.receiptJson as Prisma.InputJsonValue,
        },
      });
    },
  };
}

export function createPrismaReceiptStore(): ReceiptStore {
  return {
    async record(input) {
      await prisma.orderReceipt.create({
        data: {
          userId: input.userId,
          draftId: input.draftId,
          venue: input.venue,
          externalOrderId: input.externalOrderId,
          executionPrice: input.executionPrice ?? null,
          receiptJson: input.receiptJson as Prisma.InputJsonValue,
        },
      });
    },
  };
}
