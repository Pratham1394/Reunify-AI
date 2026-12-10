import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Eye,
  PackageCheck,
  Play,
  PlusCircle,
  Search,
  Sparkles,
} from 'lucide-react';
import { api, getCurrentUserId, setCurrentUserId } from './services/api';
import type { AgentRun, AppNotification, DashboardData, MatchItem, User } from './types';
import { Header, type NavTab } from './components/layout/Header';
import { ReportForm } from './components/items/ReportForm';
import { MatchCard } from './components/items/MatchCard';
import { VerificationModal } from './components/workflow/VerificationModal';
import { RecoveryModal } from './components/workflow/RecoveryModal';
import { AgentWorkflowPanel } from './components/workflow/AgentWorkflowPanel';
import { AdminPanel } from './components/workflow/AdminPanel';
import { NotificationPanel } from './components/workflow/NotificationPanel';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [users, setUsers] = useState<User[]>([]);
  const [currentUser, setCurrentUser] = useState<string>(getCurrentUserId());
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [agentRuns, setAgentRuns] = useState<AgentRun[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);

  const [verifyTarget, setVerifyTarget] = useState<MatchItem | null>(null);
  const [recoveryTarget, setRecoveryTarget] = useState<MatchItem | null>(null);
  const [demoBusy, setDemoBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('reunify-theme') : null;
    return saved === 'dark' ? 'dark' : 'light';
  });

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', theme === 'dark');
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('reunify-theme', theme);
    }
  }, [theme]);

  const refreshAll = useCallback(async () => {
    try {
      const [usersRes, dashRes, matchesRes, runsRes, notifRes] = await Promise.all([
        api.getUsers(),
        api.getDashboard(),
        api.getMatches(),
        api.getAgentRuns(),
        api.getNotifications(),
      ]);
      setUsers(usersRes.users);
      setDashboard(dashRes);
      setMatches(matchesRes.matches);
      setAgentRuns(runsRes.runs);
      setNotifications(notifRes.notifications);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach Reunify AI backend.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll, currentUser]);

  const handleSwitchUser = (userId: string) => {
    setCurrentUserId(userId);
    setCurrentUser(userId);
  };

  const handleFlagItem = async (itemId: string) => {
    await api.flagItem(itemId, 'Flagged by user for moderation');
    setBannerMsg('Report flagged for supervisor moderation.');
    await refreshAll();
  };

  const handleOneClickDemo = async () => {
    setDemoBusy(true);
    setBannerMsg(null);
    setErrorMsg(null);
    try {
      const res = await api.runOneClickDemo();
      await refreshAll();
      setBannerMsg(
        `One-Click Demo complete! Created a live Lost + Found MacBook pair and ran all AI agents (Top Match: ${res.pipelineResult.topScore ?? 92}%).`
      );
      setActiveTab('matches');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Demo run failed');
    } finally {
      setDemoBusy(false);
    }
  };

  const activeUserObj = users.find((u) => u.id === currentUser);
  const userRole = activeUserObj?.role ?? 'user';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        users={users}
        currentUserId={currentUser}
        onSwitchUser={handleSwitchUser}
        unreadNotifications={dashboard?.stats.unreadNotifications ?? 0}
        onToggleNotifications={() => setShowNotifications((s) => !s)}
        pendingClaimsCount={dashboard?.stats.pendingClaims ?? 0}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      />

      {showNotifications && (
        <NotificationPanel
          notifications={notifications}
          onMarkRead={async (id) => {
            await api.markNotificationRead(id);
            await refreshAll();
          }}
          onMarkAllRead={async () => {
            await api.markAllNotificationsRead();
            await refreshAll();
          }}
          onClose={() => setShowNotifications(false)}
        />
      )}

      <main id="main-content" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
        {errorMsg && (
          <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {bannerMsg && (
          <div role="status" className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>{bannerMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerMsg(null)}
              className="text-xs font-semibold text-emerald-800 hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            {/* Hero + One-Click Demo */}
            <section className="rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 p-6 text-white shadow-md">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-blue-100">
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      Vision Mode:{' '}
                      {dashboard?.visionMode === 'gemini_vision'
                        ? 'Gemini Vision API (Backend)'
                        : 'Perceptual Hash + RGB Color Histogram (Local Fallback)'}
                    </span>
                  </div>
                  <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
                    Reunify AI Operations Dashboard
                  </h1>
                  <p className="mt-1 max-w-2xl text-sm text-slate-200">
                    Multi-agent Lost &amp; Found platform with explainable matching, private ownership verification, and supervised recovery.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={handleOneClickDemo}
                    disabled={demoBusy}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 shadow hover:bg-amber-300 disabled:opacity-60"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    {demoBusy ? 'Running Demo...' : 'One-Click Demo'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('report-lost')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-white/25"
                  >
                    <PlusCircle className="h-4 w-4" aria-hidden="true" />
                    Report Lost
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('report-found')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-400"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Report Found
                  </button>
                </div>
              </div>
            </section>

            {/* Impact Statistics Cards */}
            <section aria-label="Impact dashboard metrics" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Impact &amp; Recovery Metrics
                </h2>
                <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  Data breakdown: {dashboard?.stats.liveItemsCount ?? 0} live report(s) · {dashboard?.stats.demoItemsCount ?? 0} sample/demo report(s)
                </span>
              </div>

              {loading ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6" aria-busy="true" aria-label="Loading metrics">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={idx} className="h-24 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
                  ))}
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
                  {[
                    { label: 'Lost Reports', value: dashboard?.stats.totalLost ?? 0, tone: 'text-rose-700 bg-rose-50 border-rose-200 dark:bg-rose-950/40 dark:border-rose-900 dark:text-rose-200' },
                    { label: 'Found Reports', value: dashboard?.stats.totalFound ?? 0, tone: 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-900 dark:text-emerald-200' },
                    { label: 'Potential Matches', value: dashboard?.stats.activeMatches ?? 0, tone: 'text-blue-700 bg-blue-50 border-blue-200 dark:bg-blue-950/40 dark:border-blue-900 dark:text-blue-200' },
                    { label: 'Pending Verification', value: dashboard?.stats.pendingClaims ?? 0, tone: 'text-amber-700 bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:border-amber-900 dark:text-amber-200' },
                    { label: 'Verified Recoveries', value: dashboard?.stats.verifiedRecoveries ?? dashboard?.stats.recoveredCount ?? 0, tone: 'text-teal-700 bg-teal-50 border-teal-200 dark:bg-teal-950/40 dark:border-teal-900 dark:text-teal-200' },
                    { label: 'Recovery Rate', value: `${dashboard?.stats.recoverySuccessRate ?? 0}%`, tone: 'text-indigo-700 bg-indigo-50 border-indigo-200 dark:bg-indigo-950/40 dark:border-indigo-900 dark:text-indigo-200' },
                  ].map((stat) => (
                    <div key={stat.label} className={`rounded-xl border p-4 shadow-xs transition-colors ${stat.tone}`}>
                      <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">{stat.label}</p>
                      <p className="mt-1 text-2xl font-bold">{stat.value}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Potential Matches + Agent Activity */}
            <div className="grid gap-6 lg:grid-cols-3">
              <section aria-labelledby="top-matches-heading" className="lg:col-span-2 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 id="top-matches-heading" className="flex items-center gap-2 text-lg font-bold text-slate-900">
                    <Sparkles className="h-5 w-5 text-blue-600" aria-hidden="true" />
                    Top Potential Matches
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('matches')}
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    View all ({matches.length})
                  </button>
                </div>

                {matches.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
                    No matches yet. Submit a Lost or Found report or click &quot;One-Click Demo&quot;.
                  </div>
                ) : (
                  matches.slice(0, 2).map((m) => (
                    <MatchCard
                      key={m.id}
                      match={m}
                      onVerify={(item) => setVerifyTarget(item)}
                      onOpenRecovery={(item) => setRecoveryTarget(item)}
                      onFlagItem={handleFlagItem}
                    />
                  ))
                )}
              </section>

              <aside className="space-y-6">
                <section aria-labelledby="recent-reports-heading" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <h2 id="recent-reports-heading" className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <PackageCheck className="h-4 w-4 text-slate-700" aria-hidden="true" />
                    Recent Reports
                  </h2>
                  <ul className="mt-3 divide-y divide-slate-100">
                    {(dashboard?.recentItems ?? []).slice(0, 5).map((item) => (
                      <li key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-900">{item.title}</p>
                          <p className="truncate text-[11px] text-slate-500">{item.location_name}</p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            item.type === 'lost' ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {item.type}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section aria-labelledby="live-agents-heading" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h2 id="live-agents-heading" className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <Activity className="h-4 w-4 text-blue-600" aria-hidden="true" />
                      Recent Agent Activity
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('agents')}
                      className="text-xs font-semibold text-blue-600 hover:underline"
                    >
                      All 8 Agents
                    </button>
                  </div>
                  <ul className="mt-3 space-y-2.5">
                    {(dashboard?.recentAgentRuns ?? []).slice(0, 5).map((run) => (
                      <li key={run.id} className="rounded-lg bg-slate-50 p-2.5 text-xs">
                        <span className="font-semibold text-slate-900">{run.agent_name}</span>
                        <p className="mt-0.5 text-slate-600 line-clamp-2">{run.summary}</p>
                      </li>
                    ))}
                  </ul>
                </section>
              </aside>
            </div>
          </div>
        )}

        {activeTab === 'report-lost' && (
          <ReportForm
            mode="lost"
            onSubmitted={async () => {
              await refreshAll();
            }}
          />
        )}

        {activeTab === 'report-found' && (
          <ReportForm
            mode="found"
            onSubmitted={async () => {
              await refreshAll();
            }}
          />
        )}

        {activeTab === 'matches' && (
          <section aria-labelledby="all-matches-heading" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div>
                <h1 id="all-matches-heading" className="flex items-center gap-2 text-xl font-bold text-slate-900">
                  <Search className="h-5 w-5 text-blue-600" aria-hidden="true" />
                  Explainable Match Ranking
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Ranked by weighted score: Description (35%), Vision (25%), Location (20%), and Time Proximity (20%).
                </p>
              </div>
            </div>

            {matches.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
                No matches found yet.
              </div>
            ) : (
              matches.map((m) => (
                <MatchCard
                  key={m.id}
                  match={m}
                  onVerify={(item) => setVerifyTarget(item)}
                  onOpenRecovery={(item) => setRecoveryTarget(item)}
                  onFlagItem={handleFlagItem}
                />
              ))
            )}
          </section>
        )}

        {activeTab === 'agents' && <AgentWorkflowPanel runs={agentRuns} />}

        {activeTab === 'admin' && (
          <AdminPanel
            userRole={userRole}
            onSwitchToAdmin={() => handleSwitchUser('user-sam')}
            onReviewed={refreshAll}
          />
        )}
      </main>

      {verifyTarget && (
        <VerificationModal
          match={verifyTarget}
          onClose={() => setVerifyTarget(null)}
          onCompleted={refreshAll}
        />
      )}

      {recoveryTarget && (
        <RecoveryModal
          match={recoveryTarget}
          userRole={userRole}
          onClose={() => setRecoveryTarget(null)}
          onUpdated={refreshAll}
        />
      )}
    </div>
  );
}

export default App;
