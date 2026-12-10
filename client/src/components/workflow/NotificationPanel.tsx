import { Bell, CheckCheck, X } from 'lucide-react';
import type { AppNotification } from '../../types';

interface NotificationPanelProps {
  notifications: AppNotification[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onClose: () => void;
}

export function NotificationPanel({
  notifications,
  onMarkRead,
  onMarkAllRead,
  onClose,
}: NotificationPanelProps) {
  return (
    <aside
      aria-label="Notifications"
      aria-live="polite"
      className="fixed right-4 top-20 z-40 w-full max-w-sm rounded-xl border border-slate-200 bg-white p-4 shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-blue-600" aria-hidden="true" />
          <h2 className="text-sm font-bold text-slate-900">Notifications</h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800"
          >
            <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Mark all read
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="rounded p-1 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">
        {notifications.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">You&apos;re all caught up.</p>
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              className={`rounded-lg border p-3 text-xs ${
                n.is_read ? 'border-slate-100 bg-slate-50 text-slate-600' : 'border-blue-200 bg-blue-50/70 text-slate-900'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold">{n.title}</p>
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => onMarkRead(n.id)}
                    className="shrink-0 text-[11px] font-medium text-blue-700 hover:underline"
                  >
                    Mark read
                  </button>
                )}
              </div>
              <p className="mt-1">{n.message}</p>
              <time className="mt-1 block text-[10px] text-slate-500">
                {new Date(n.created_at).toLocaleString()}
              </time>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
