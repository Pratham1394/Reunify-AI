import type Database from 'better-sqlite3';
import crypto from 'node:crypto';

export type NotificationType =
  | 'MATCH_ALERT'
  | 'VERIFICATION_UPDATE'
  | 'ADMIN_REVIEW'
  | 'RECOVERY_UPDATE'
  | 'SYSTEM';

export function createNotification(
  db: Database.Database,
  params: {
    userId: string;
    matchId?: string | null;
    itemId?: string | null;
    type: NotificationType;
    title: string;
    message: string;
  }
): string {
  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO notifications (id, user_id, match_id, item_id, type, title, message, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(
    id,
    params.userId,
    params.matchId ?? null,
    params.itemId ?? null,
    params.type,
    params.title,
    params.message,
    new Date().toISOString()
  );
  return id;
}
