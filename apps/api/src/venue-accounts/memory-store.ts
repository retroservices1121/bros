import type { VenueAccountInput, VenueAccountStore, VenueAccountView } from "./store";

interface Row extends VenueAccountView {
  userId: string;
}

export function createInMemoryVenueAccountStore(
  now: () => Date = () => new Date(),
): VenueAccountStore {
  const rows = new Map<string, Row>();
  let seq = 0;
  const toView = (r: Row): VenueAccountView => {
    const { userId: _u, ...view } = r;
    return { ...view };
  };
  return {
    async list(userId) {
      return [...rows.values()].filter((r) => r.userId === userId).map(toView);
    },
    async get(userId, id) {
      const r = rows.get(id);
      return r && r.userId === userId ? toView(r) : null;
    },
    async create(userId, input: VenueAccountInput) {
      const id = `va_${++seq}`;
      const publicId = input.walletAddress ?? input.externalAccountId ?? "";
      const row: Row = {
        id,
        userId,
        venue: input.venue,
        displayName: input.displayName,
        publicAccountIdentifier: publicId,
        ...(input.walletAddress ? { walletAddress: input.walletAddress } : {}),
        ...(input.externalAccountId ? { externalAccountId: input.externalAccountId } : {}),
        connectionStatus: "CONNECTED",
        createdAt: now().toISOString(),
      };
      rows.set(id, row);
      return toView(row);
    },
    async delete(userId, id) {
      const r = rows.get(id);
      if (!r || r.userId !== userId) return false;
      rows.delete(id);
      return true;
    },
  };
}
