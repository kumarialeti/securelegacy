import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Lock,
  Users,
  ShieldCheck,
  Clock,
  FileCheck2,
  CheckCircle2,
  Upload,
  Activity,
  ArrowRight,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { StatusBadge } from '../../components/StatusBadge';
import { SkeletonCard } from '../../components/Skeleton';
import { apiClient } from '../../api/client';
import { useToast } from '../../components/Toast';
import { translateApiError } from '../../utils/apiError';

export function OwnerOverview() {
  const [overview, setOverview] = useState(null);
  const [recentLogs, setRecentLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [checkingIn, setCheckingIn] = useState(false);
  const { addToast } = useToast();
  const { t, i18n } = useTranslation();

  const loadData = async () => {
    try {
      const [ovRes, logRes] = await Promise.all([
        apiClient.get('/auth/owner-overview'),
        apiClient.get('/audit?limit=6'),
      ]);
      setOverview(ovRes.data);
      setRecentLogs(logRes.data);
    } catch (err) {
      addToast(translateApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleQuickCheckIn = async () => {
    setCheckingIn(true);
    try {
      await apiClient.post('/triggers/check-in', { note: 'Quick check-in from Owner Overview' });
      addToast(t('owner.checkInSuccess'), 'success');
      await loadData();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    } finally {
      setCheckingIn(false);
    }
  };

  return (
    <AppShell
      title={t('owner.overviewTitle')}
      subtitle={t('owner.overviewSubtitle')}
      unreadCount={overview?.unread_notifications || 0}
    >
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="enterprise-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">{t('owner.totalAssets')}</span>
                <Lock className="h-4 w-4 text-[#397F78]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#142B45]">{overview?.total_assets ?? 0}</p>
              <p className="mt-1 text-xs text-[#64748B]">{t('owner.totalAssetsSub')}</p>
            </div>

            <div className="enterprise-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">{t('owner.activeBeneficiaries')}</span>
                <Users className="h-4 w-4 text-[#315A78]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#142B45]">{overview?.active_beneficiaries ?? 0}</p>
              <p className="mt-1 text-xs text-[#64748B]">{t('owner.activeBeneficiariesSub')}</p>
            </div>

            <div className="enterprise-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">{t('owner.registeredTrustees')}</span>
                <ShieldCheck className="h-4 w-4 text-[#397F78]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#142B45]">{overview?.registered_trustees ?? 0}</p>
              <p className="mt-1 text-xs text-[#64748B]">{t('owner.registeredTrusteesSub')}</p>
            </div>

            <div className="enterprise-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">{t('owner.pendingApprovals')}</span>
                <FileCheck2 className="h-4 w-4 text-[#D97706]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#142B45]">{overview?.pending_approvals ?? 0}</p>
              <p className="mt-1 text-xs text-[#64748B]">{t('owner.pendingApprovalsSub')}</p>
            </div>
          </div>

          <div className="mt-6 grid gap-5 lg:grid-cols-12">
            <div className="enterprise-card p-5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
                <div>
                  <h2 className="text-sm font-semibold text-[#142B45]">{t('owner.securityTriggerTitle')}</h2>
                  <p className="text-xs text-[#64748B]">
                    {t('owner.lastCheckIn', {
                      date: overview?.last_check_in_at
                        ? new Date(overview.last_check_in_at).toLocaleString(i18n.language)
                        : t('common.notRecorded'),
                    })}
                  </p>
                </div>
                <StatusBadge status={overview?.trigger_status === 'Triggered' ? 'Trigger Pending' : 'Active'} />
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="rounded border border-[#E2E8F0] bg-[#F7F9FB] p-3.5">
                  <p className="text-xs font-medium text-[#64748B]">{t('owner.cryptoPosture')}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[#142B45]">
                    <CheckCircle2 className="h-4 w-4 text-[#15803D] shrink-0" />
                    <span>{t('owner.cryptoPostureValue')}</span>
                  </p>
                </div>
                <div className="rounded border border-[#E2E8F0] bg-[#F7F9FB] p-3.5">
                  <p className="text-xs font-medium text-[#64748B]">{t('owner.upcomingRelease')}</p>
                  <p className="mt-1 text-sm font-semibold text-[#142B45]">
                    {overview?.scheduled_release_at
                      ? new Date(overview.scheduled_release_at).toLocaleDateString(i18n.language)
                      : t('owner.inactivityMonitored')}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-3">
                <button onClick={handleQuickCheckIn} disabled={checkingIn} className="enterprise-btn-accent">
                  <Clock className="h-4 w-4" />
                  <span>{checkingIn ? t('owner.recording') : t('owner.confirmCheckIn')}</span>
                </button>
                <Link to="/owner/vault" className="enterprise-btn-primary">
                  <Upload className="h-4 w-4" />
                  <span>{t('owner.uploadAssetBtn')}</span>
                </Link>
                <Link to="/owner/policies" className="enterprise-btn-secondary">
                  <span>{t('owner.configurePolicyBtn')}</span>
                </Link>
              </div>
            </div>

            <div className="enterprise-card p-5 lg:col-span-5">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-[#397F78]" />
                  <h2 className="text-sm font-semibold text-[#142B45]">{t('owner.recentTimeline')}</h2>
                </div>
                <Link to="/owner/audit" className="inline-flex items-center gap-1 text-xs font-medium text-[#315A78] hover:text-[#142B45]">
                  <span>{t('owner.fullLog')}</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>

              {recentLogs.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#64748B]">{t('owner.noRecentEvents')}</p>
              ) : (
                <ul className="mt-3 divide-y divide-[#E2E8F0]">
                  {recentLogs.map((log) => (
                    <li key={log.id} className="py-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#263445]">
                          {t(`auditActions.${log.action}`, { defaultValue: log.action })}
                        </p>
                        <p className="truncate text-[11px] text-[#64748B]">{log.resource}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <StatusBadge status={log.status} />
                        <p className="mt-1 text-[10px] text-[#64748B]">
                          {new Date(log.created_at).toLocaleTimeString(i18n.language)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </AppShell>
  );
}
