import { prisma } from "@app/database";
import type { NotificationStore, NotificationView } from "./store";

export function createPrismaNotificationStore(): NotificationStore {
  return {
    async list(userId, opts) {
      const rows = await prisma.notificationDelivery.findMany({
        where: { userId, ...(opts?.status ? { status: opts.status } : {}) },
        orderBy: { createdAt: "desc" },
        take: opts?.limit ?? 50,
      });
      return rows.map(
        (r): NotificationView => ({
          id: r.id,
          channel: r.channel,
          status: r.status,
          title: r.title,
          body: r.body,
          createdAt: r.createdAt.toISOString(),
          ...(r.readAt ? { readAt: r.readAt.toISOString() } : {}),
        }),
      );
    },
    async markRead(userId, id) {
      const result = await prisma.notificationDelivery.updateMany({
        where: { id, userId },
        data: { status: "READ", readAt: new Date() },
      });
      return result.count > 0;
    },
    async markAllRead(userId) {
      const result = await prisma.notificationDelivery.updateMany({
        where: { userId, status: { not: "READ" } },
        data: { status: "READ", readAt: new Date() },
      });
      return result.count;
    },
    async unreadCount(userId) {
      return prisma.notificationDelivery.count({ where: { userId, status: { not: "READ" } } });
    },
  };
}
