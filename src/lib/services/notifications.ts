import 'server-only';
import type { Notification } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { syncInventoryAlerts } from '@/lib/services/alerts';
import type { NotificationCounts, NotificationDTO, NotificationSeverity } from '@/types/stoqo';

export function serializeNotification(notification: Notification): NotificationDTO {
  return {
    id: notification.id,
    type: notification.type,
    severity: notification.severity as NotificationSeverity,
    title: notification.title,
    message: notification.message,
    link: notification.link,
    productId: notification.productId,
    orderId: notification.orderId,
    readAt: notification.readAt?.toISOString() ?? null,
    createdAt: notification.createdAt.toISOString(),
  };
}

export function countNotifications(items: Pick<Notification, 'severity' | 'readAt'>[]): NotificationCounts {
  return {
    total: items.length,
    unread: items.filter((item) => !item.readAt).length,
    critical: items.filter((item) => item.severity === 'CRITICAL').length,
    warning: items.filter((item) => item.severity === 'WARNING').length,
    success: items.filter((item) => item.severity === 'SUCCESS').length,
    info: items.filter((item) => item.severity === 'INFO').length,
  };
}

export interface NotificationsPayload {
  items: NotificationDTO[];
  counts: NotificationCounts;
}

export async function getNotificationsForUser(userId: string): Promise<NotificationsPayload> {
  await syncInventoryAlerts();
  const rows = await prisma.notification.findMany({
    where: { userId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 120,
  });
  return {
    items: rows.map(serializeNotification),
    counts: countNotifications(rows),
  };
}

export async function markNotificationRead(userId: string, id: string): Promise<{ unread: number }> {
  const existing = await prisma.notification.findFirst({ where: { id, userId }, select: { id: true, readAt: true } });
  if (!existing) return { unread: await countUnread(userId) };
  if (!existing.readAt) {
    await prisma.notification.update({ where: { id }, data: { readAt: new Date() } });
  }
  return { unread: await countUnread(userId) };
}

export async function markAllNotificationsRead(userId: string): Promise<{ unread: number }> {
  await prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
  return { unread: 0 };
}

export async function countUnread(userId: string): Promise<number> {
  return prisma.notification.count({ where: { userId, readAt: null } });
}
