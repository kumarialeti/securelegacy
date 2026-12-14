import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollText, ShieldCheck, Search, AlertCircle } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { StatusBadge } from '../../components/StatusBadge';
import { SkeletonRow } from '../../components/Skeleton';
import { apiClient } from '../../api/client';
import { useToast } from '../../components/Toast';
import { translateApiError } from '../../utils/apiError';

export function AuditLogsPage({ navItems }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [chainResult, setChainResult] = useState(null);
  const { addToast } = useToast();
  const { t, i18n } = useTranslation();

  const loadLogs = async () => {
    setLoading(true);
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (statusFilter !== 'All') params.status = statusFilter;
      const res = await apiClient.get('/audit', { params });
      setLogs(res.data);
    } catch (err) {
      addToast(translateApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, [statusFilter]);

  const handleVerifyChain = async () => {
    try {
      const res = await apiClient.get('/audit/verify');
      setChainResult(res.data);
      const msg = res.data.valid
        ? t('audit.chainValid', { count: res.data.total_entries })
        : t('audit.chainInvalid', { seq: res.data.broken_sequence });
      addToast(msg, res.data.valid ? 'success' : 'error');
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  return (
    <AppShell title={t('audit.title')} subtitle={t('audit.subtitle')} navItems={navItems}>
      <div className="enterprise-card p-4 mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadLogs()}
              placeholder={t('audit.searchPlaceholder')}
              className="enterprise-input pl-9"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="enterprise-input w-auto"
          >
            <option value="All">{t('audit.allStatuses')}</option>
            <option value="Success">{t('status.Success')}</option>
            <option value="Failed">{t('status.Failed')}</option>
            <option value="Denied">{t('status.Denied')}</option>
          </select>
          <button onClick={loadLogs} className="enterprise-btn-secondary">
            {t('common.apply')}
          </button>
        </div>

        <button onClick={handleVerifyChain} className="enterprise-btn-accent shrink-0">
          <ShieldCheck className="h-4 w-4" />
          <span>{t('audit.verifyChainBtn')}</span>
        </button>
      </div>

      {chainResult && (
        <div
          className={`mb-5 flex items-center gap-2.5 rounded-md border p-3.5 text-sm ${
            chainResult.valid
              ? 'border-emerald-200 bg-emerald-50 text-[#15803D]'
              : 'border-red-200 bg-red-50 text-[#DC2626]'
          }`}
        >
          {chainResult.valid ? <ShieldCheck className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
          <span>
            {chainResult.valid
              ? t('audit.chainValid', { count: chainResult.total_entries })
              : t('audit.chainInvalid', { seq: chainResult.broken_sequence })}
          </span>
        </div>
      )}

      <div className="enterprise-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F7F9FB] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <th className="px-4 py-3">{t('audit.colTimestamp')}</th>
                <th className="px-4 py-3">{t('audit.colUser')}</th>
                <th className="px-4 py-3">{t('audit.colAction')}</th>
                <th className="px-4 py-3">{t('audit.colResource')}</th>
                <th className="px-4 py-3">{t('common.status')}</th>
                <th className="px-4 py-3">{t('audit.colRef')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {loading ? (
                <>
                  <SkeletonRow cols={6} />
                  <SkeletonRow cols={6} />
                  <SkeletonRow cols={6} />
                </>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center">
                    <ScrollText className="h-8 w-8 text-[#64748B]/50 mx-auto" />
                    <p className="mt-2 text-sm font-medium text-[#263445]">{t('audit.emptyTitle')}</p>
                  </td>
                </tr>
              ) : (
                logs.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F7F9FB]/70">
                    <td className="px-4 py-3 text-xs text-[#64748B] whitespace-nowrap">
                      {new Date(r.created_at).toLocaleString(i18n.language)}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#263445]">{r.actor_email}</td>
                    <td className="px-4 py-3 text-xs font-medium text-[#142B45]">
                      {t(`auditActions.${r.action}`, { defaultValue: r.action })}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#263445]">{r.resource}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#64748B]">
                      #{r.sequence_num} · {r.event_reference}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
