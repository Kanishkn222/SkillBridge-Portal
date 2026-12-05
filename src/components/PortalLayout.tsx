import React, { useState } from 'react';
import { GraduationCap, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

interface PortalLayoutProps {
  workspaceTitle: string;
  navItems: NavItem[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  primaryAction?: React.ReactNode;
  children: React.ReactNode;
}

const ROLE_LABEL: Record<UserRole, string> = {
  student: 'Student Portal',
  recruiter: 'Recruiter Portal',
  admin: 'Placement Officer',
};

const SWITCH_ROLE_OPTIONS: Array<{ value: UserRole; label: string }> = [
  { value: 'student', label: 'Student' },
  { value: 'recruiter', label: 'Recruiter' },
  { value: 'admin', label: 'Placement Officer' },
];

export const PortalLayout: React.FC<PortalLayoutProps> = ({
  workspaceTitle,
  navItems,
  activeTab,
  onSelectTab,
  primaryAction,
  children,
}) => {
  const { user, switchRole, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [switchingRole, setSwitchingRole] = useState(false);
  const [switchError, setSwitchError] = useState<string | null>(null);

  const activeNav = navItems.find((item) => item.id === activeTab);

  const handleSelect = (id: string) => {
    onSelectTab(id);
    setMobileMenuOpen(false);
  };

  const handleRoleSwitch = async (nextRole: UserRole) => {
    if (!user || switchingRole || nextRole === user.role) return;
    setSwitchingRole(true);
    setSwitchError(null);
    try {
      await switchRole(nextRole);
      setMobileMenuOpen(false);
    } catch (err) {
      setSwitchError(err instanceof Error ? err.message : 'Unable to switch role.');
    } finally {
      setSwitchingRole(false);
    }
  };

  const renderDemoBadge = () =>
    user?.isDemoMode ? (
      <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 rounded whitespace-nowrap">
        Demo mode
      </span>
    ) : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-20">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200">
          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
            <GraduationCap className="w-4.5 h-4.5" aria-hidden="true" />
          </div>
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            SkillBridge
          </span>
        </div>

        <div className="px-4 pt-5 pb-2">
          <div className="px-2 flex items-center gap-1.5 flex-wrap">
            <p className="text-xs font-medium text-slate-500">
              {user ? ROLE_LABEL[user.role] : workspaceTitle}
            </p>
            {renderDemoBadge()}
          </div>
        </div>

        <nav aria-label="Workspace navigation" className="flex-1 px-3 space-y-1">
          {navItems.map((item) => {
            const isActive = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className={isActive ? 'text-blue-600' : 'text-slate-400'}>{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-3">
          <div>
            <p className="text-sm font-semibold text-slate-900 truncate">{user?.name}</p>
            <p className="text-xs text-slate-500 truncate">{user?.email}</p>
          </div>
          <div>
            <label
              htmlFor="sidebar-switch-role"
              className="block text-[11px] font-semibold text-slate-500 mb-1"
            >
              Switch Role
            </label>
            <select
              id="sidebar-switch-role"
              value={user?.role ?? 'student'}
              disabled={switchingRole}
              onChange={(e) => handleRoleSwitch(e.target.value as UserRole)}
              className="w-full px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-60"
            >
              {SWITCH_ROLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            {switchError && (
              <p className="mt-1 text-[11px] text-red-600" role="alert">
                {switchError}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-md bg-blue-600 text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4" aria-hidden="true" />
            </div>
            <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
              SkillBridge
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap shrink-0"
        >
          Sign Out
        </button>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[80vw] bg-white h-full flex flex-col border-r border-slate-200 z-50">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
              <span className="text-base font-bold text-slate-900">SkillBridge</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <div className="px-4 pt-4 pb-2 flex items-center gap-1.5 flex-wrap">
              <p className="text-xs font-medium text-slate-500">
                {user ? ROLE_LABEL[user.role] : workspaceTitle}
              </p>
              {renderDemoBadge()}
            </div>
            <nav aria-label="Mobile workspace navigation" className="flex-1 px-3 space-y-1">
              {navItems.map((item) => {
                const isActive = item.id === activeTab;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span className={isActive ? 'text-blue-600' : 'text-slate-400'}>
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 bg-slate-50 space-y-3">
              <div>
                <p className="text-sm font-semibold text-slate-900 truncate">{user?.name}</p>
                <p className="text-xs text-slate-500 truncate">{user?.email}</p>
              </div>
              <div>
                <label
                  htmlFor="mobile-switch-role"
                  className="block text-[11px] font-semibold text-slate-500 mb-1"
                >
                  Switch Role
                </label>
                <select
                  id="mobile-switch-role"
                  value={user?.role ?? 'student'}
                  disabled={switchingRole}
                  onChange={(e) => handleRoleSwitch(e.target.value as UserRole)}
                  className="w-full px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-60"
                >
                  {SWITCH_ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={logout}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Desktop Top Header */}
        <header className="hidden lg:flex h-16 bg-white border-b border-slate-200 px-8 items-center justify-between gap-8 sticky top-0 z-10">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="text-slate-500 whitespace-nowrap">{workspaceTitle}</span>
            <span className="text-slate-300" aria-hidden="true">
              /
            </span>
            <h1 className="font-semibold text-slate-900 truncate">
              {activeNav?.label ?? workspaceTitle}
            </h1>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            {primaryAction}
            <div className="text-right">
              <p className="text-sm font-medium text-slate-900 whitespace-nowrap">{user?.name}</p>
              <div className="flex items-center justify-end gap-1.5">
                <p className="text-xs text-slate-500 whitespace-nowrap">
                  {user ? ROLE_LABEL[user.role] : ''}
                </p>
                {renderDemoBadge()}
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
