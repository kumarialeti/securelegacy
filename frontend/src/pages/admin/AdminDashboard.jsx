import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Users, ShieldAlert, Activity, Lock, LayoutDashboard, ScrollText } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { StatusBadge } from '../../components/StatusBadge';
import { apiClient } from '../../api/client';
import { useToast } from '../../components/Toast';
import { translateApiError } from '../../utils/apiError';
import { AuditLogsPage } from '../owner/AuditLogsPage';

export const ADMIN_NAV = [
  { to: '/admin', labelKey: 'nav.adminOverview', icon: LayoutDashboard },
  { to: '/admin/audit', labelKey: 'nav.audit', icon: ScrollText },
];

export function AdminDashboard({ view = 'main' }) {
  if (view === 'audit') return <AuditLogsPage navItems={ADMIN_NAV} />;
  return <AdminMainView />;
}

function AdminMainView() {
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const { addToast } = useToast();
  const { t } = useTranslation();

  const load = async () => {
    setLoading(true);
    try {
      const [ovRes, uRes, eRes] = await Promise.all([
        apiClient.get('/admin/overview'),
        apiClient.get('/admin/users'),
        apiClient.get('/admin/security-events'),
      ]);
      setOverview(ovRes.data);
      setUsers(uRes.data);
      setEvents(eRes.data);
    } catch (err) {
      addToast(translateApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleStatus = async (u) => {
    const nextStatus = u.status === 'Active' ? 'Suspended' : 'Active';
    try {
      await apiClient.put(`/admin/users/${u.id}/status`, { status: nextStatus });
      addToast(t('admin.statusUpdated', { email: u.email, status: t(`status.${nextStatus}`) }), 'success');
      load();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  return (
    <AppShell title={t('admin.title')} subtitle={t('admin.subtitle')} navItems={ADMIN_NAV}>
      <div className="mb-5 rounded-md border border-[#E2E8F0] bg-white p-3.5 text-xs text-[#263445] flex items-center gap-2.5">
        <Lock className="h-4 w-4 text-[#397F78] shrink-0" />
        <span>
          <strong>{t('admin.isolationTitle')}</strong> {t('admin.isolationBody')}
        </span>
      </div>

      {!loading && overview && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
            <div className="enterprise-card p-5">
              <div className="flex justify-between">
                <span className="text-xs font-medium text-[#64748B]">{t('admin.registeredUsers')}</span>
                <Users className="h-4 w-4 text-[#315A78]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#142B45]">{overview.total_users}</p>
              <p className="mt-1 text-xs text-[#64748B]">
                {t('admin.usersSub', { active: overview.active_users, suspended: overview.suspended_users })}
              </p>
            </div>
            <div className="enterprise-card p-5">
              <div className="flex justify-between">
                <span className="text-xs font-medium text-[#64748B]">{t('admin.encryptedAssets')}</span>
                <Lock className="h-4 w-4 text-[#397F78]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#142B45]">{overview.total_encrypted_assets}</p>
              <p className="mt-1 text-xs text-[#64748B]">{overview.system_health.encryption_engine}</p>
            </div>
            <div className="enterprise-card p-5">
              <div className="flex justify-between">
                <span className="text-xs font-medium text-[#64748B]">{t('admin.securityAlerts')}</span>
                <ShieldAlert className="h-4 w-4 text-[#D97706]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#142B45]">{overview.security_alerts_count}</p>
              <p className="mt-1 text-xs text-[#64748B]">{t('admin.alertsSub')}</p>
            </div>
            <div className="enterprise-card p-5">
              <div className="flex justify-between">
                <span className="text-xs font-medium text-[#64748B]">{t('admin.systemHealth')}</span>
                <Activity className="h-4 w-4 text-[#15803D]" />
              </div>
              <p className="mt-2 text-sm font-bold text-[#15803D]">{overview.system_health.database}</p>
              <p className="mt-1 text-xs text-[#64748B]">
                {t('admin.auditChainLabel', { state: overview.system_health.audit_chain })}
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="enterprise-card overflow-hidden lg:col-span-7">
              <div className="border-b border-[#E2E8F0] px-5 py-3.5">
                <h2 className="text-sm font-semibold text-[#142B45]">{t('admin.accountsTitle')}</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F7F9FB] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      <th className="px-4 py-3">{t('admin.colUser')}</th>
                      <th className="px-4 py-3">{t('common.role')}</th>
                      <th className="px-4 py-3">{t('common.status')}</th>
                      <th className="px-4 py-3 text-right">{t('common.actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-sm">
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#142B45]">{u.full_name}</p>
                          <p className="text-xs text-[#64748B]">{u.email}</p>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-[#315A78]">
                          {t(`roles.${u.role}`, { defaultValue: u.role })}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={u.status} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          {u.role !== 'Admin' && (
                            <button
                              onClick={() => toggleStatus(u)}
                              className="rounded border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#263445] hover:bg-[#F7F9FB]"
                            >
                              {u.status === 'Active' ? t('admin.suspend') : t('admin.activate')}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="enterprise-card overflow-hidden lg:col-span-5">
              <div className="border-b border-[#E2E8F0] px-5 py-3.5">
                <h2 className="text-sm font-semibold text-[#142B45]">{t('admin.monitorTitle')}</h2>
              </div>
              <ul className="divide-y divide-[#E2E8F0] max-h-[420px] overflow-y-auto">
                {events.length === 0 ? (
                  <li className="p-6 text-center text-xs text-[#64748B]">{t('admin.noAlerts')}</li>
                ) : (
                  events.map((ev) => (
                    <li key={ev.id} className="p-3.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#142B45]">
                          {t(`auditActions.${ev.action}`, { defaultValue: ev.action })}
                        </p>
                        <p className="truncate text-xs text-[#64748B]">{ev.actor_email} · {ev.resource}</p>
                      </div>
                      <StatusBadge status={ev.status} />
                    </li>
                  ))
                )}
              </ul>
            </div>
          </div>
        </>
      )}
    </AppShell>
  );
}
