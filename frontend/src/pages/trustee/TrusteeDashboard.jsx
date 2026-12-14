import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldCheck, CheckCircle2, XCircle, KeyRound, Bell, Settings, LayoutDashboard } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import { apiClient } from '../../api/client';
import { useToast } from '../../components/Toast';
import { translateApiError } from '../../utils/apiError';
import { NotificationsPage } from '../owner/NotificationsPage';
import { SettingsPage } from '../owner/SettingsPage';

export const TRUSTEE_NAV = [
  { to: '/trustee', labelKey: 'nav.trOverview', icon: LayoutDashboard },
  { to: '/trustee/notifications', labelKey: 'nav.notifications', icon: Bell },
  { to: '/trustee/settings', labelKey: 'nav.profileSettings', icon: Settings },
];

export function TrusteeDashboard({ view = 'main' }) {
  if (view === 'notifications') return <NotificationsPage navItems={TRUSTEE_NAV} />;
  if (view === 'settings') return <SettingsPage navItems={TRUSTEE_NAV} />;
  return <TrusteeMainView />;
}

function TrusteeMainView() {
  const [data, setData] = useState({ appointments: [], requests: [], approvals: [], shares_count: 0 });
  const [loading, setLoading] = useState(true);
  const [verifyReq, setVerifyReq] = useState(null);
  const [evidence, setEvidence] = useState('');
  const { addToast } = useToast();
  const { t, i18n } = useTranslation();

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/trustees/portal/requests');
      setData(res.data);
    } catch (err) {
      addToast(translateApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleVerify = async (e) => {
    e.preventDefault();
    try {
      await apiClient.post(`/releases/${verifyReq.id}/verify`, {
        verification_method: 'trustee_event_verification',
        evidence_summary: evidence.trim(),
        approved: true,
      });
      addToast(t('releases.verifyPassed'), 'success');
      setVerifyReq(null);
      setEvidence('');
      load();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  const handleDecision = async (reqId, decision) => {
    try {
      await apiClient.post(`/releases/${reqId}/trustee-decision`, {
        decision,
        comment: `Trustee ${decision.toLowerCase()} via dashboard`,
      });
      addToast(decision === 'Approved' ? t('trustee.approvedToast') : t('trustee.rejectedToast'), 'success');
      load();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  return (
    <AppShell title={t('trustee.title')} subtitle={t('trustee.subtitle')} navItems={TRUSTEE_NAV}>
      <div className="grid gap-4 sm:grid-cols-3 mb-6">
        <div className="enterprise-card p-5">
          <p className="text-xs font-medium text-[#64748B]">{t('trustee.appointmentsCount')}</p>
          <p className="mt-2 text-2xl font-bold text-[#142B45]">{data.appointments.length}</p>
        </div>
        <div className="enterprise-card p-5">
          <p className="text-xs font-medium text-[#64748B]">{t('trustee.sharesCount')}</p>
          <p className="mt-2 text-2xl font-bold text-[#397F78]">{data.shares_count}</p>
          <p className="mt-1 text-[11px] text-[#64748B]">{t('trustee.sharesNote')}</p>
        </div>
        <div className="enterprise-card p-5">
          <p className="text-xs font-medium text-[#64748B]">{t('trustee.decisionsCount')}</p>
          <p className="mt-2 text-2xl font-bold text-[#142B45]">{data.approvals.length}</p>
        </div>
      </div>

      <div className="enterprise-card overflow-hidden mb-6">
        <div className="border-b border-[#E2E8F0] px-5 py-3.5 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#397F78]" />
          <h2 className="text-sm font-semibold text-[#142B45]">{t('trustee.requestsTitle')}</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F7F9FB] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <th className="px-4 py-3">{t('trustee.colOwner')}</th>
                <th className="px-4 py-3">{t('trustee.colAsset')}</th>
                <th className="px-4 py-3">{t('trustee.colTriggerVer')}</th>
                <th className="px-4 py-3">{t('trustee.colQuorum')}</th>
                <th className="px-4 py-3">{t('common.status')}</th>
                <th className="px-4 py-3 text-right">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-[#64748B]">{t('common.loading')}</td>
                </tr>
              ) : data.requests.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-xs text-[#64748B]">{t('trustee.noRequests')}</td>
                </tr>
              ) : (
                data.requests.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F7F9FB]/70">
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-[#142B45]">{r.owner_name}</p>
                      <p className="text-xs text-[#64748B]">{r.owner_email}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-[#263445]">{r.asset_name}</td>
                    <td className="px-4 py-3.5 text-xs text-[#64748B]">
                      {t('releases.gateTrigger', { state: r.trigger_satisfied ? t('status.Active') : t('status.Pending') })} ·{' '}
                      {t('releases.gateVerified', { state: r.verification_satisfied ? t('common.yes') : t('common.no') })}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#315A78]">
                      {r.received_approvals_count} / {r.required_approvals_k}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {r.my_decision ? (
                        <StatusBadge status={r.my_decision} />
                      ) : r.trigger_satisfied && !r.verification_satisfied ? (
                        <button onClick={() => setVerifyReq(r)} className="enterprise-btn-secondary text-xs py-1 px-2.5">
                          {t('trustee.verifyEvent')}
                        </button>
                      ) : r.verification_satisfied && r.status === 'Trustee Approval Pending' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => handleDecision(r.id, 'Approved')}
                            className="inline-flex items-center gap-1 rounded bg-[#397F78] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#2D6660]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {t('trustee.approveShare')}
                          </button>
                          <button
                            onClick={() => handleDecision(r.id, 'Rejected')}
                            className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-[#DC2626] hover:bg-red-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            {t('trustee.reject')}
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-[#64748B]">{t('trustee.awaitingTrigger')}</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="enterprise-card overflow-hidden">
        <div className="border-b border-[#E2E8F0] px-5 py-3.5 flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#315A78]" />
          <h2 className="text-sm font-semibold text-[#142B45]">{t('trustee.historyTitle')}</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F7F9FB] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <th className="px-4 py-3">{t('trustee.colReqId')}</th>
                <th className="px-4 py-3">{t('trustee.colDecision')}</th>
                <th className="px-4 py-3">{t('trustee.colContributed')}</th>
                <th className="px-4 py-3">{t('trustee.colTimestamp')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {data.approvals.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-[#64748B]">{t('trustee.noDecisions')}</td>
                </tr>
              ) : (
                data.approvals.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3 font-mono text-xs text-[#142B45]">{a.release_request_id.slice(0, 8)}...</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={a.decision} />
                    </td>
                    <td className="px-4 py-3 text-xs text-[#263445]">
                      {a.share_contributed ? t('trustee.yesSealed') : t('common.no')}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#64748B]">
                      {new Date(a.decided_at).toLocaleString(i18n.language)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={Boolean(verifyReq)} onClose={() => setVerifyReq(null)} title={t('trustee.modalVerifyTitle')}>
        <form onSubmit={handleVerify} className="space-y-4">
          <p className="text-xs text-[#64748B]">{t('trustee.modalVerifyDesc', { owner: verifyReq?.owner_name })}</p>
          <textarea
            rows={3}
            required
            minLength={5}
            value={evidence}
            onChange={(e) => setEvidence(e.target.value)}
            className="enterprise-input"
            placeholder={t('releases.evidencePlaceholder')}
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setVerifyReq(null)} className="enterprise-btn-secondary">
              {t('common.cancel')}
            </button>
            <button type="submit" className="enterprise-btn-primary">
              {t('trustee.confirmVerify')}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
