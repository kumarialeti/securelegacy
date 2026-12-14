import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileText, Download, Send, KeyRound, Bell, Settings, LayoutDashboard } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import { apiClient } from '../../api/client';
import { useToast } from '../../components/Toast';
import { translateApiError } from '../../utils/apiError';
import { NotificationsPage } from '../owner/NotificationsPage';
import { SettingsPage } from '../owner/SettingsPage';

export const BENEFICIARY_NAV = [
  { to: '/beneficiary', labelKey: 'nav.benOverview', icon: LayoutDashboard },
  { to: '/beneficiary/notifications', labelKey: 'nav.notifications', icon: Bell },
  { to: '/beneficiary/settings', labelKey: 'nav.profileSettings', icon: Settings },
];

export function BeneficiaryDashboard({ view = 'main' }) {
  if (view === 'notifications') return <NotificationsPage navItems={BENEFICIARY_NAV} />;
  if (view === 'settings') return <SettingsPage navItems={BENEFICIARY_NAV} />;
  return <BeneficiaryMainView />;
}

function BeneficiaryMainView() {
  const [assigned, setAssigned] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reqTarget, setReqTarget] = useState(null);
  const [reason, setReason] = useState('');
  const { addToast } = useToast();
  const { t, i18n } = useTranslation();

  const load = async () => {
    setLoading(true);
    try {
      const [aRes, rRes] = await Promise.all([
        apiClient.get('/beneficiaries/portal/assigned'),
        apiClient.get('/releases'),
      ]);
      setAssigned(aRes.data);
      setRequests(rRes.data);
    } catch (err) {
      addToast(translateApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleRequestRelease = async (e) => {
    e.preventDefault();
    try {
      await apiClient.post('/releases', {
        asset_id: reqTarget.asset_id,
        reason: reason.trim() || 'Requesting access under configured legacy policy',
      });
      addToast(t('beneficiary.reqSubmitted'), 'success');
      setReqTarget(null);
      setReason('');
      load();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  const handleReconstructAndRelease = async (reqId) => {
    try {
      await apiClient.post(`/releases/${reqId}/reconstruct-and-release`);
      addToast(t('releases.releaseSuccess'), 'success');
      load();
    } catch (err) {
      addToast(translateApiError(err, 'errors.releaseBlocked'), 'error');
    }
  };

  const handleDownloadReleased = async (reqId, assetName) => {
    try {
      const res = await apiClient.get(`/releases/${reqId}/download`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = assetName;
      a.click();
      window.URL.revokeObjectURL(url);
      addToast(t('beneficiary.accessedToast', { name: assetName }), 'success');
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  const releasedList = requests.filter((r) => r.status === 'Released');
  const pendingList = requests.filter((r) => r.status !== 'Released');

  return (
    <AppShell title={t('beneficiary.title')} subtitle={t('beneficiary.subtitle')} navItems={BENEFICIARY_NAV}>
      <div className="grid gap-4 sm:grid-cols-3 mb-6">
        <div className="enterprise-card p-5">
          <p className="text-xs font-medium text-[#64748B]">{t('beneficiary.assignedCount')}</p>
          <p className="mt-2 text-2xl font-bold text-[#142B45]">{assigned.length}</p>
        </div>
        <div className="enterprise-card p-5">
          <p className="text-xs font-medium text-[#64748B]">{t('beneficiary.pendingCount')}</p>
          <p className="mt-2 text-2xl font-bold text-[#142B45]">{pendingList.length}</p>
        </div>
        <div className="enterprise-card p-5">
          <p className="text-xs font-medium text-[#64748B]">{t('beneficiary.releasedCount')}</p>
          <p className="mt-2 text-2xl font-bold text-[#15803D]">{releasedList.length}</p>
        </div>
      </div>

      <div className="enterprise-card overflow-hidden mb-6">
        <div className="border-b border-[#E2E8F0] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[#142B45]">{t('beneficiary.assignedTitle')}</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F7F9FB] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <th className="px-4 py-3">{t('beneficiary.colDoc')}</th>
                <th className="px-4 py-3">{t('beneficiary.colOwner')}</th>
                <th className="px-4 py-3">{t('beneficiary.colScope')}</th>
                <th className="px-4 py-3">{t('beneficiary.colWindow')}</th>
                <th className="px-4 py-3">{t('common.status')}</th>
                <th className="px-4 py-3 text-right">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-[#64748B]">{t('common.loading')}</td>
                </tr>
              ) : assigned.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-xs text-[#64748B]">{t('beneficiary.noAssigned')}</td>
                </tr>
              ) : (
                assigned.map((item) => (
                  <tr key={item.policy_id} className="hover:bg-[#F7F9FB]/70">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-[#315A78]" />
                        <div>
                          <p className="font-medium text-[#142B45]">{item.asset_name}</p>
                          <p className="text-xs text-[#64748B]">
                            {t(`vault.categories.${item.category}`, { defaultValue: item.category })}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#263445]">{item.owner_name}</td>
                    <td className="px-4 py-3.5 text-xs text-[#315A78]">
                      {item.permission_scope === 'read_only' ? t('policies.scopeReadOnly') : t('policies.scopeReadDownload')}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#64748B]">{t('common.days', { count: item.access_duration_days })}</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={item.release_status} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {item.release_status === 'Released' && item.release_request_id ? (
                        <button
                          onClick={() => handleDownloadReleased(item.release_request_id, item.asset_name)}
                          className="enterprise-btn-accent text-xs py-1.5 px-3"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {t('beneficiary.accessDoc')}
                        </button>
                      ) : item.release_status === 'Approved' && item.release_request_id ? (
                        <button
                          onClick={() => handleReconstructAndRelease(item.release_request_id)}
                          className="enterprise-btn-primary text-xs py-1.5 px-3"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          {t('beneficiary.finalizeRelease')}
                        </button>
                      ) : (
                        <button
                          onClick={() => setReqTarget(item)}
                          className="enterprise-btn-secondary text-xs py-1.5 px-3"
                        >
                          <Send className="h-3.5 w-3.5" />
                          {t('beneficiary.requestRelease')}
                        </button>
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
        <div className="border-b border-[#E2E8F0] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[#142B45]">{t('beneficiary.historyTitle')}</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F7F9FB] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <th className="px-4 py-3">{t('releases.colAsset')}</th>
                <th className="px-4 py-3">{t('releases.colQuorum')}</th>
                <th className="px-4 py-3">{t('common.status')}</th>
                <th className="px-4 py-3">{t('beneficiary.colExpires')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {requests.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-[#64748B]">{t('beneficiary.noRequests')}</td>
                </tr>
              ) : (
                requests.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-medium text-[#142B45]">{r.asset_name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#315A78]">
                      {r.received_approvals_count} / {r.required_approvals_k}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-[#64748B]">
                      {r.access_expires_at ? new Date(r.access_expires_at).toLocaleDateString(i18n.language) : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={Boolean(reqTarget)} onClose={() => setReqTarget(null)} title={t('beneficiary.modalReqTitle')}>
        <form onSubmit={handleRequestRelease} className="space-y-4">
          <p className="text-xs text-[#64748B]">{t('beneficiary.modalReqDesc', { asset: reqTarget?.asset_name })}</p>
          <div>
            <label className="block text-xs font-medium text-[#263445] mb-1">{t('beneficiary.reasonLabel')}</label>
            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="enterprise-input"
              placeholder={t('beneficiary.reasonPlaceholder')}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReqTarget(null)} className="enterprise-btn-secondary">
              {t('common.cancel')}
            </button>
            <button type="submit" className="enterprise-btn-primary">
              {t('beneficiary.submitReq')}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
