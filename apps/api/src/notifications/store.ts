export type NotificationChannel = "WEB" | "DISCORD" | "TELEGRAM";
export type NotificationStatus = "PENDING" | "DELIVERED" | "READ" | "FAILED";

export interface NotificationView {
  id: string;
  channel: NotificationChannel;
  status: NotificationStatus;
  title: string;
  body: string;
  createdAt: string;
  readAt?: string;
}

export interface NotificationListOptions {
  status?: NotificationStatus;
  limit?: number;
}

export interface NotificationStore {
  list(userId: string, opts?: NotificationListOptions): Promise<NotificationView[]>;
  markRead(userId: string, id: string): Promise<boolean>;
  markAllRead(userId: string): Promise<number>;
  unreadCount(userId: string): Promise<number>;
}
