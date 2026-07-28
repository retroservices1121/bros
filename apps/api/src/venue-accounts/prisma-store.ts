import { prisma } from "@app/database";
import type { Venue } from "@app/domain";
import type { VenueAccountInput, VenueAccountStore, VenueAccountView } from "./store";

interface Row {
  id: string;
  venue: Venue;
  displayName: string;
  publicAccountIdentifier: string;
  walletAddress: string | null;
  externalAccountId: string | null;
  connectionStatus: "CONNECTED" | "DISCONNECTED" | "PENDING" | "ERROR";
  createdAt: Date;
}

function toView(r: Row): VenueAccountView {
  return {
    id: r.id,
    venue: r.venue,
    displayName: r.displayName,
    publicAccountIdentifier: r.publicAccountIdentifier,
    ...(r.walletAddress ? { walletAddress: r.walletAddress } : {}),
    ...(r.externalAccountId ? { externalAccountId: r.externalAccountId } : {}),
    connectionStatus: r.connectionStatus,
    createdAt: r.createdAt.toISOString(),
  };
}

export function createPrismaVenueAccountStore(): VenueAccountStore {
  return {
    async list(userId) {
      const rows = await prisma.linkedVenueAccount.findMany({
        where: { userId, disconnectedAt: null },
        orderBy: { createdAt: "asc" },
      });
      return rows.map((r) => toView(r as Row));
    },
    async get(userId, id) {
      const row = await prisma.linkedVenueAccount.findFirst({ where: { id, userId } });
      return row ? toView(row as Row) : null;
    },
    async create(userId, input: VenueAccountInput) {
      const publicId = input.walletAddress ?? input.externalAccountId ?? "";
      const row = await prisma.linkedVenueAccount.create({
        data: {
          userId,
          venue: input.venue,
          displayName: input.displayName,
          publicAccountIdentifier: publicId,
          walletAddress: input.walletAddress ?? null,
          externalAccountId: input.externalAccountId ?? null,
          connectionStatus: "CONNECTED",
        },
      });
      return toView(row as Row);
    },
    async delete(userId, id) {
      const result = await prisma.linkedVenueAccount.updateMany({
        where: { id, userId, disconnectedAt: null },
        data: { disconnectedAt: new Date(), connectionStatus: "DISCONNECTED" },
      });
      return result.count > 0;
    },
  };
}
