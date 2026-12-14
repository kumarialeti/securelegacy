import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  LayoutDashboard,
  Lock,
  Users,
  ShieldCheck,
  FileKey2,
  Clock,
  FileCheck2,
  ScrollText,
  Bell,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronRight,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { LanguageSwitcher } from './LanguageSwitcher';
import { useAuth } from '../context/AuthContext';

const OWNER_NAV = [
  { to: '/owner/overview', labelKey: 'nav.overview', icon: LayoutDashboard },
  { to: '/owner/vault', labelKey: 'nav.vault', icon: Lock },
  { to: '/owner/beneficiaries', labelKey: 'nav.beneficiaries', icon: Users },
  { to: '/owner/trustees', labelKey: 'nav.trustees', icon: ShieldCheck },
  { to: '/owner/policies', labelKey: 'nav.policies', icon: FileKey2 },
  { to: '/owner/triggers', labelKey: 'nav.triggers', icon: Clock },
  { to: '/owner/releases', labelKey: 'nav.releases', icon: FileCheck2 },
  { to: '/owner/audit', labelKey: 'nav.audit', icon: ScrollText },
  { to: '/owner/notifications', labelKey: 'nav.notifications', icon: Bell },
  { to: '/owner/settings', labelKey: 'nav.settings', icon: Settings },
];

export function AppShell({ title, subtitle, navItems, children, unreadCount = 0 }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const items = navItems || OWNER_NAV;
  const translatedRole = user?.role ? t(`roles.${user.role}`, { defaultValue: user.role }) : '';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-[#142B45] text-white">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <BrandLogo variant="light" size="sm" />
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white"
          aria-label={t('common.close')}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-4 py-3 border-b border-white/10">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          {t('brand.workspace', { role: translatedRole })}
        </p>
        <p className="mt-0.5 truncate text-sm font-medium text-white">{user?.full_name}</p>
        <p className="truncate text-xs text-slate-300">{user?.email}</p>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {items.map((item) => {
          const Icon = item.icon;
          const label = item.labelKey ? t(item.labelKey) : item.label;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#397F78] text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{label}</span>
              </span>
              {item.to.includes('notifications') && unreadCount > 0 && (
                <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                  {unreadCount}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3">
        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>{t('common.signOut')}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F9FB] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:fixed lg:inset-y-0 lg:left-0 z-30">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#142B45]/50" onClick={() => setMobileOpen(false)} />
          <div className="relative w-64 max-w-xs h-full z-10">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-2 border-b border-[#E2E8F0] bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-md border border-[#E2E8F0] p-1.5 text-[#263445] hover:bg-[#F7F9FB]"
              aria-label="Menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
                <span>{t('brand.navBreadcrumb')}</span>
                <ChevronRight className="h-3 w-3" />
                <span className="font-medium text-[#315A78]">{translatedRole}</span>
              </div>
              <h1 className="truncate text-base sm:text-lg font-semibold text-[#142B45]">{title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {subtitle && (
              <span className="hidden xl:inline-block text-xs text-[#64748B] border-r border-[#E2E8F0] pr-3">
                {subtitle}
              </span>
            )}
            <LanguageSwitcher />
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded border border-[#E2E8F0] bg-[#F7F9FB] px-2.5 py-1 text-xs font-medium text-[#142B45]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#15803D]" />
              {translatedRole}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
