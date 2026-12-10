import type {
  AdminClaim,
  AgentRun,
  AppNotification,
  DashboardData,
  Item,
  MatchItem,
  RecoveryCase,
  User,
} from '../types';

let currentUserId = 'user-alex';

export function setCurrentUserId(userId: string) {
  currentUserId = userId;
}

export function getCurrentUserId(): string {
  return currentUserId;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set('x-user-id', currentUserId);
  if (!(init?.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, { ...init, headers });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

export const api = {
  getUsers: () => request<{ users: User[] }>('/api/users'),
  getDashboard: () => request<DashboardData>('/api/dashboard'),
  getItems: (type?: 'lost' | 'found') =>
    request<{ items: Item[] }>(type ? `/api/items?type=${type}` : '/api/items'),
  createItem: (formData: FormData) =>
    request<{ item: Item; pipelineResult: { matchesCreated: number; topScore: number | null } }>(
      '/api/items',
      { method: 'POST', body: formData }
    ),
  getMatches: () => request<{ matches: MatchItem[] }>('/api/matches'),
  verifyMatch: (matchId: string, answer: string) =>
    request<{
      verificationId: string;
      decision: 'AUTO_VERIFIED' | 'NEEDS_HUMAN_REVIEW' | 'REJECTED';
      confidence: number;
      message: string;
    }>(`/api/matches/${matchId}/verify`, {
      method: 'POST',
      body: JSON.stringify({ answer }),
    }),
  getAdminClaims: () => request<{ claims: AdminClaim[] }>('/api/admin/claims'),
  reviewClaim: (
    verificationId: string,
    payload: { decision: 'APPROVED' | 'REJECTED'; reviewNotes?: string; pickupLocation?: string }
  ) =>
    request<{ ok: boolean; decision: string }>(`/api/admin/claims/${verificationId}/review`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  scheduleRecovery: (
    matchId: string,
    payload: { pickupLocation: string; scheduledAt: string; notes?: string }
  ) =>
    request<{ recoveryCase: RecoveryCase }>(`/api/recovery/${matchId}/schedule`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  confirmHandover: (matchId: string, payload: { handoffCode: string; role: 'owner' | 'staff' }) =>
    request<{ recoveryCase: RecoveryCase; matchStatus: string }>(`/api/recovery/${matchId}/confirm`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getNotifications: () => request<{ notifications: AppNotification[] }>('/api/notifications'),
  markNotificationRead: (id: string) =>
    request<{ ok: boolean }>(`/api/notifications/${id}/read`, { method: 'PATCH' }),
  markAllNotificationsRead: () =>
    request<{ ok: boolean }>('/api/notifications/read-all', { method: 'POST' }),
  getAgentRuns: () => request<{ runs: AgentRun[] }>('/api/agents/runs'),
  flagItem: (itemId: string, reason: string) =>
    request<{ ok: boolean }>(`/api/items/${itemId}/flag`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  getFlaggedItems: () => request<{ items: Item[] }>('/api/admin/flagged'),
  clearItemFlag: (itemId: string) =>
    request<{ ok: boolean }>(`/api/admin/items/${itemId}/clear-flag`, { method: 'POST' }),
  runOneClickDemo: () =>
    request<{ ok: boolean; lostId: string; foundId: string; pipelineResult: { matchesCreated: number; topScore: number | null } }>(
      '/api/demo/one-click',
      { method: 'POST' }
    ),
};
