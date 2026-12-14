import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldPlus, RefreshCw, Ban, ShieldCheck, AlertCircle } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import { SkeletonRow } from '../../components/Skeleton';
import { apiClient } from '../../api/client';
import { useToast } from '../../components/Toast';
import { translateApiError } from '../../utils/apiError';

export function TrusteesPage() {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    responsibility: 'Key Custodian',
    personal_message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const { addToast } = useToast();
  const { t } = useTranslation();

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/trustees');
      setList(res.data);
    } catch (err) {
      addToast(translateApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleInvite = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiClient.post('/trustees', form);
      if (res.data.email_delivery_status === 'Sent') {
        addToast(t('beneficiaries.inviteSent', { email: res.data.email }), 'success');
      } else {
        addToast(t('beneficiaries.inviteFailed'), 'error');
      }
      setOpen(false);
      setForm({ full_name: '', email: '', responsibility: 'Key Custodian', personal_message: '' });
      load();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async (invitationId, email) => {
    try {
      const res = await apiClient.post(`/invitations/${invitationId}/resend`);
      if (res.data.email_delivery_status === 'Sent') {
        addToast(t('beneficiaries.resendSuccess', { email }), 'success');
      } else {
        addToast(t('beneficiaries.inviteFailed'), 'error');
      }
      load();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  const handleRevoke = async (id, name) => {
    if (!window.confirm(t('trustees.confirmRevoke', { name }))) return;
    try {
      await apiClient.post(`/trustees/${id}/revoke`);
      addToast(t('trustees.revokeSuccess'), 'success');
      load();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  return (
    <AppShell title={t('trustees.title')} subtitle={t('trustees.subtitle')}>
      <div className="mb-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-sm text-[#64748B]">{t('trustees.desc')}</p>
        <button onClick={() => setOpen(true)} className="enterprise-btn-primary shrink-0">
          <ShieldPlus className="h-4 w-4" />
          <span>{t('trustees.inviteBtn')}</span>
        </button>
      </div>

      <div className="enterprise-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F7F9FB] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <th className="px-4 py-3">{t('trustees.colName')}</th>
                <th className="px-4 py-3">{t('trustees.colEmail')}</th>
                <th className="px-4 py-3">{t('trustees.colResp')}</th>
                <th className="px-4 py-3">{t('trustees.colShare')}</th>
                <th className="px-4 py-3">{t('trustees.colStatus')}</th>
                <th className="px-4 py-3 text-right">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {loading ? (
                <>
                  <SkeletonRow cols={6} />
                  <SkeletonRow cols={6} />
                </>
              ) : list.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center">
                    <ShieldCheck className="h-8 w-8 text-[#64748B]/50 mx-auto" />
                    <p className="mt-2 text-sm font-medium text-[#263445]">{t('trustees.emptyTitle')}</p>
                    <p className="mt-1 text-xs text-[#64748B]">{t('trustees.emptyDesc')}</p>
                  </td>
                </tr>
              ) : (
                list.map((tr) => (
                  <tr key={tr.id} className="hover:bg-[#F7F9FB]/70">
                    <td className="px-4 py-3.5 font-medium text-[#142B45]">{tr.full_name}</td>
                    <td className="px-4 py-3.5 text-xs text-[#263445]">{tr.email}</td>
                    <td className="px-4 py-3.5 text-xs text-[#64748B]">{tr.responsibility}</td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#315A78]">
                      {tr.share_index ? t('trustees.shareIndex', { index: tr.share_index }) : t('common.pending')}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={tr.invitation_status} />
                      {tr.email_error && tr.invitation_status === 'Email delivery failed' && (
                        <p className="mt-1 flex items-center gap-1 text-[11px] text-[#DC2626] max-w-[240px]">
                          <AlertCircle className="h-3 w-3 shrink-0" />
                          <span className="truncate" title={t('errors.smtpNotConfigured')}>{t('errors.smtpNotConfigured')}</span>
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        {tr.invitation_id && ['Pending', 'Expired', 'Email delivery failed'].includes(tr.invitation_status) && (
                          <button
                            onClick={() => handleResend(tr.invitation_id, tr.email)}
                            className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#315A78] hover:bg-[#F7F9FB]"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            {t('beneficiaries.resend')}
                          </button>
                        )}
                        {tr.invitation_status !== 'Revoked' && (
                          <button
                            onClick={() => handleRevoke(tr.id, tr.full_name)}
                            className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#DC2626] hover:bg-red-50"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            {t('beneficiaries.revoke')}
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
        open={open}
        onClose={() => setOpen(false)}
        title={t('trustees.modalTitle')}
        description={t('trustees.modalDesc')}
      >
        <form onSubmit={handleInvite} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#263445] mb-1">{t('common.fullName')}</label>
            <input
              type="text"
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="enterprise-input"
              placeholder={t('auth.namePlaceholder')}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#263445] mb-1">{t('beneficiaries.actualEmail')}</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="enterprise-input"
                placeholder={t('auth.emailPlaceholder')}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#263445] mb-1">{t('trustees.colResp')}</label>
              <input
                type="text"
                required
                value={form.responsibility}
                onChange={(e) => setForm({ ...form, responsibility: e.target.value })}
                className="enterprise-input"
                placeholder={t('trustees.respPlaceholder')}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#263445] mb-1">{t('beneficiaries.messageLabel')}</label>
            <textarea
              rows={2}
              value={form.personal_message}
              onChange={(e) => setForm({ ...form, personal_message: e.target.value })}
              className="enterprise-input"
              placeholder={t('beneficiaries.messagePlaceholder')}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="enterprise-btn-secondary">
              {t('common.cancel')}
            </button>
            <button type="submit" disabled={submitting} className="enterprise-btn-primary">
              {submitting ? t('beneficiaries.sendingInviteBtn') : t('beneficiaries.sendInviteBtn')}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
