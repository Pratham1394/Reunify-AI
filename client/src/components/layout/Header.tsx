import { Bell, Bot, CheckCircle2, LayoutDashboard, Moon, PlusCircle, Search, ShieldCheck, Sun } from 'lucide-react';
import type { User } from '../../types';

export type NavTab = 'dashboard' | 'report-lost' | 'report-found' | 'matches' | 'agents' | 'admin';

interface HeaderProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  users: User[];
  currentUserId: string;
  onSwitchUser: (userId: string) => void;
  unreadNotifications: number;
  onToggleNotifications: () => void;
  pendingClaimsCount: number;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export function Header({
  activeTab,
  onSelectTab,
  users,
  currentUserId,
  onSwitchUser,
  unreadNotifications,
  onToggleNotifications,
  pendingClaimsCount,
  theme,
  onToggleTheme,
}: HeaderProps) {
  const navItems: Array<{ id: NavTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> },
    { id: 'report-lost', label: 'Report Lost', icon: <PlusCircle className="h-4 w-4" aria-hidden="true" /> },
    { id: 'report-found', label: 'Report Found', icon: <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> },
    { id: 'matches', label: 'Matches', icon: <Search className="h-4 w-4" aria-hidden="true" /> },
    { id: 'agents', label: 'Agent Workflow', icon: <Bot className="h-4 w-4" aria-hidden="true" /> },
    {
      id: 'admin',
      label: 'Admin Panel',
      icon: <ShieldCheck className="h-4 w-4" aria-hidden="true" />,
      badge: pendingClaimsCount > 0 ? pendingClaimsCount : undefined,
    },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur transition-colors dark:border-slate-800 dark:bg-slate-900/95">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-md focus:bg-blue-600 focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white font-bold shadow-sm">
            R
          </div>
          <div>
            <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">Reunify AI</span>
            <p className="text-xs text-slate-500 dark:text-slate-400">Explainable Lost &amp; Found Recovery</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2">
            <label htmlFor="role-switcher" className="text-xs font-medium text-slate-600 dark:text-slate-300 hidden sm:inline">
              Active User:
            </label>
            <select
              id="role-switcher"
              value={currentUserId}
              onChange={(e) => onSwitchUser(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 shadow-sm hover:border-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.role === 'supervisor' ? 'Admin' : 'User'})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-pressed={theme === 'dark'}
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-300 dark:hover:bg-slate-700"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
          </button>

          <button
            type="button"
            onClick={onToggleNotifications}
            aria-label={`Notifications, ${unreadNotifications} unread`}
            className="relative inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            {unreadNotifications > 0 && (
              <span className="absolute -right-1.5 -top-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[11px] font-bold text-white">
                {unreadNotifications}
              </span>
            )}
          </button>
        </div>
      </div>

      <nav aria-label="Primary navigation" className="border-t border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/60">
        <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-2 sm:px-6">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span
                    className={`ml-1 rounded-full px-1.5 py-0.5 text-xs font-semibold ${
                      isActive ? 'bg-white text-blue-700' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
