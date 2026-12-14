import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileCheck2, CheckCircle2, KeyRound, ShieldAlert } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import { SkeletonRow } from '../../components/Skeleton';
import { apiClient } from '../../api/client';
import { useToast } from '../../components/Toast';
import { translateApiError } from '../../utils/apiError';

export function ReleaseRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [verifyTarget, setVerifyTarget] = useState(null);
  const [evidence, setEvidence] = useState('');
  const [approved, setApproved] = useState(true);
  const { addToast } = useToast();
  const { t } = useTranslation();

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/releases');
      setRequests(res.data);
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
      await apiClient.post(`/releases/${verifyTarget.id}/verify`, {
        verification_method: 'identity_and_event_check',
        evidence_summary: evidence.trim(),
        approved,
      });
      addToast(approved ? t('releases.verifyPassed') : t('releases.verifyRejected'), 'success');
      setVerifyTarget(null);
      setEvidence('');
      load();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  const handleReconstructRelease = async (id) => {
    try {
      await apiClient.post(`/releases/${id}/reconstruct-and-release`);
      addToast(t('releases.releaseSuccess'), 'success');
      load();
    } catch (err) {
      addToast(translateApiError(err, 'errors.releaseBlocked'), 'error');
    }
  };

  return (
    <AppShell title={t('releases.title')} subtitle={t('releases.subtitle')}>
      <div className="mb-5 enterprise-card p-4 bg-[#F7F9FB]">
        <p className="text-xs font-semibold text-[#142B45]">{t('releases.gateTitle')}</p>
        <p className="mt-1 text-xs text-[#64748B]">{t('releases.gateSummary')}</p>
        <details className="mt-2">
          <summary className="cursor-pointer text-[11px] font-medium text-[#315A78] hover:text-[#142B45]">
            {t('releases.technicalDetails')}
          </summary>
          <p className="mt-1.5 font-mono text-xs text-[#315A78]">{t('releases.gateFormula')}</p>
        </details>
      </div>

      <div className="enterprise-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F7F9FB] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <th className="px-4 py-3">{t('releases.colAsset')}</th>
                <th className="px-4 py-3">{t('releases.colBen')}</th>
                <th className="px-4 py-3">{t('releases.colGates')}</th>
                <th className="px-4 py-3">{t('releases.colQuorum')}</th>
                <th className="px-4 py-3">{t('common.status')}</th>
                <th className="px-4 py-3 text-right">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {loading ? (
                <>
                  <SkeletonRow cols={6} />
                  <SkeletonRow cols={6} />
                </>
              ) : requests.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center">
                    <FileCheck2 className="h-8 w-8 text-[#64748B]/50 mx-auto" />
                    <p className="mt-2 text-sm font-medium text-[#263445]">{t('releases.emptyTitle')}</p>
                    <p className="mt-1 text-xs text-[#64748B]">{t('releases.emptyDesc')}</p>
                  </td>
                </tr>
              ) : (
                requests.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F7F9FB]/70">
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-[#142B45]">{r.asset_name}</p>
                      <p className="text-xs text-[#64748B] truncate max-w-[200px]">{r.reason}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs font-medium text-[#263445]">{r.beneficiary_name}</p>
                      <p className="text-[11px] text-[#64748B]">{r.beneficiary_email}</p>
                    </td>
                    <td className="px-4 py-3.5 text-[11px] space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className={`h-2 w-2 rounded-full ${r.trigger_satisfied ? 'bg-[#15803D]' : 'bg-slate-300'}`} />
                        <span>
                          {t('releases.gateTrigger', { state: r.trigger_satisfied ? t('status.Active') : t('status.Pending') })}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={`h-2 w-2 rounded-full ${r.verification_satisfied ? 'bg-[#15803D]' : 'bg-slate-300'}`} />
                        <span>
                          {t('releases.gateVerified', { state: r.verification_satisfied ? t('common.yes') : t('common.no') })}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#315A78]">
                      {r.received_approvals_count} / {r.required_approvals_k}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        {r.trigger_satisfied && !r.verification_satisfied && r.status !== 'Cancelled' && (
                          <button
                            onClick={() => setVerifyTarget(r)}
                            className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#315A78] hover:bg-[#F7F9FB]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {t('releases.verifyBtn')}
                          </button>
                        )}
                        {r.status === 'Approved' && (
                          <button
                            onClick={() => handleReconstructRelease(r.id)}
                            className="inline-flex items-center gap-1 rounded bg-[#397F78] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#2D6660]"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            {t('releases.reconstructBtn')}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={Boolean(verifyTarget)}
        onClose={() => setVerifyTarget(null)}
        title={t('releases.modalVerifyTitle')}
        description={t('releases.modalVerifyDesc')}
      >
        <form onSubmit={handleVerify} className="space-y-4">
          <div className="rounded border border-[#E2E8F0] bg-[#F7F9FB] p-3 text-xs text-[#263445] flex items-start gap-2">
            <ShieldAlert className="h-4 w-4 text-[#315A78] shrink-0 mt-0.5" />
            <span>
              {verifyTarget?.asset_name} · {verifyTarget?.beneficiary_name}
            </span>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#263445] mb-1">{t('releases.outcomeLabel')}</label>
            <select
              value={approved ? 'true' : 'false'}
              onChange={(e) => setApproved(e.target.value === 'true')}
              className="enterprise-input"
            >
              <option value="true">{t('releases.outcomePass')}</option>
              <option value="false">{t('releases.outcomeFail')}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#263445] mb-1">{t('releases.evidenceLabel')}</label>
            <textarea
              rows={3}
              required
              minLength={5}
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              className="enterprise-input"
              placeholder={t('releases.evidencePlaceholder')}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setVerifyTarget(null)} className="enterprise-btn-secondary">
              {t('common.cancel')}
            </button>
            <button type="submit" className="enterprise-btn-primary">
              {t('releases.submitVerify')}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
