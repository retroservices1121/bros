import type { AlertCreateInput, AlertStore, AlertUpdateInput, AlertView } from "./store";

interface Row extends AlertView {
  userId: string;
}

/** In-memory AlertStore for tests / DB-free dev. */
export function createInMemoryAlertStore(now: () => Date = () => new Date()): AlertStore {
  const rows = new Map<string, Row>();
  let seq = 0;

  const toView = (r: Row): AlertView => {
    const { userId: _userId, ...view } = r;
    return { ...view, channels: { ...view.channels } };
  };

  return {
    async list(userId) {
      return [...rows.values()].filter((r) => r.userId === userId).map(toView);
    },
    async get(userId, id) {
      const r = rows.get(id);
      return r && r.userId === userId ? toView(r) : null;
    },
    async create(userId, input: AlertCreateInput) {
      const id = `alert_${++seq}`;
      const row: Row = {
        id,
        userId,
        venue: input.venue,
        externalMarketId: input.externalMarketId,
        ...(input.externalOutcomeId ? { externalOutcomeId: input.externalOutcomeId } : {}),
        type: input.type,
        threshold: input.threshold,
        cooldownSeconds: input.cooldownSeconds ?? 60,
        isEnabled: input.isEnabled ?? true,
        channels: { ...input.channels },
        marketTitle: input.marketTitle,
        createdAt: now().toISOString(),
      };
      rows.set(id, row);
      return toView(row);
    },
    async update(userId, id, patch: AlertUpdateInput) {
      const r = rows.get(id);
      if (!r || r.userId !== userId) return null;
      if (patch.threshold !== undefined) r.threshold = patch.threshold;
      if (patch.cooldownSeconds !== undefined) r.cooldownSeconds = patch.cooldownSeconds;
      if (patch.isEnabled !== undefined) r.isEnabled = patch.isEnabled;
      if (patch.channels) r.channels = { ...patch.channels };
      return toView(r);
    },
    async delete(userId, id) {
      const r = rows.get(id);
      if (!r || r.userId !== userId) return false;
      rows.delete(id);
      return true;
    },
  };
}
