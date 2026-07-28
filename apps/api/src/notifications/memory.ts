import type { Notifier } from "@app/alert-engine";
import type {
  NotificationChannel,
  NotificationStatus,
  NotificationStore,
  NotificationView,
} from "./store";

interface Row {
  id: string;
  userId: string;
  channel: NotificationChannel;
  status: NotificationStatus;
  title: string;
  body: string;
  createdAt: string;
  readAt?: string;
}

/**
 * In-memory notifications backend for tests: a Notifier (write) and a
 * NotificationStore (read) sharing one array — mirrors the outbox model.
 */
export function createInMemoryNotifications(now: () => Date = () => new Date()): {
  notifier: Notifier;
  store: NotificationStore;
  rows: Row[];
} {
  const rows: Row[] = [];
  let seq = 0;

  const notifier: Notifier = {
    async deliver(request) {
      for (const channel of request.channels) {
        rows.push({
          id: `ntf_${++seq}`,
          userId: request.alert.userId,
          channel,
          status: channel === "WEB" ? "DELIVERED" : "PENDING",
          title: request.title,
          body: request.body,
          createdAt: now().toISOString(),
        });
      }
    },
  };

  const toView = (r: Row): NotificationView => ({
    id: r.id,
    channel: r.channel,
    status: r.status,
    title: r.title,
    body: r.body,
    createdAt: r.createdAt,
    ...(r.readAt ? { readAt: r.readAt } : {}),
  });

  const store: NotificationStore = {
    async list(userId, opts) {
      let out = rows.filter((r) => r.userId === userId);
      if (opts?.status) out = out.filter((r) => r.status === opts.status);
      out = out.slice().reverse();
      if (opts?.limit) out = out.slice(0, opts.limit);
      return out.map(toView);
    },
    async markRead(userId, id) {
      const r = rows.find((x) => x.id === id && x.userId === userId);
      if (!r) return false;
      r.status = "READ";
      r.readAt = now().toISOString();
      return true;
    },
    async markAllRead(userId) {
      let count = 0;
      for (const r of rows) {
        if (r.userId === userId && r.status !== "READ") {
          r.status = "READ";
          r.readAt = now().toISOString();
          count += 1;
        }
      }
      return count;
    },
    async unreadCount(userId) {
      return rows.filter((r) => r.userId === userId && r.status !== "READ").length;
    },
  };

  return { notifier, store, rows };
}
