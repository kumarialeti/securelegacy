import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { UserPlus, RefreshCw, Ban, Users, AlertCircle } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import { SkeletonRow } from '../../components/Skeleton';
import { apiClient } from '../../api/client';
import { useToast } from '../../components/Toast';
import { translateApiError } from '../../utils/apiError';

export function BeneficiariesPage() {
  const [list, setList] = useState([]);
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    relationship_label: 'Spouse',
    personal_message: '',
    assigned_asset_ids: [],
    permission_scope: 'read_download',
  });
  const [submitting, setSubmitting] = useState(false);
  const { addToast } = useToast();
  const { t, i18n } = useTranslation();

  const load = async () => {
    setLoading(true);
    try {
      const [bRes, aRes] = await Promise.all([
        apiClient.get('/beneficiaries'),
        apiClient.get('/vault'),
      ]);
      setList(bRes.data);
      setAssets(aRes.data);
    } catch (err) {
      addToast(translateApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleAsset = (assetId) => {
    setForm((prev) => {
      const exists = prev.assigned_asset_ids.includes(assetId);
      return {
        ...prev,
        assigned_asset_ids: exists
          ? prev.assigned_asset_ids.filter((id) => id !== assetId)
          : [...prev.assigned_asset_ids, assetId],
      };
    });
  };

  const handleInvite = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiClient.post('/beneficiaries', form);
      if (res.data.email_delivery_status === 'Sent') {
        addToast(t('beneficiaries.inviteSent', { email: res.data.email }), 'success');
      } else {
        addToast(t('beneficiaries.inviteFailed'), 'error');
      }
      setOpen(false);
      setForm({
        full_name: '',
        email: '',
        relationship_label: 'Spouse',
        personal_message: '',
        assigned_asset_ids: [],
        permission_scope: 'read_download',
      });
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
    if (!window.confirm(t('beneficiaries.confirmRevoke', { name }))) return;
    try {
      await apiClient.post(`/beneficiaries/${id}/revoke`);
      addToast(t('beneficiaries.revokeSuccess'), 'success');
      load();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  return (
    <AppShell title={t('beneficiaries.title')} subtitle={t('beneficiaries.subtitle')}>
      <div className="mb-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-sm text-[#64748B]">{t('beneficiaries.desc')}</p>
        <button onClick={() => setOpen(true)} className="enterprise-btn-primary shrink-0">
          <UserPlus className="h-4 w-4" />
          <span>{t('beneficiaries.inviteBtn')}</span>
        </button>
      </div>

      <div className="enterprise-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F7F9FB] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <th className="px-4 py-3">{t('beneficiaries.colName')}</th>
                <th className="px-4 py-3">{t('beneficiaries.colEmail')}</th>
                <th className="px-4 py-3">{t('beneficiaries.colRel')}</th>
                <th className="px-4 py-3">{t('beneficiaries.colStatus')}</th>
                <th className="px-4 py-3">{t('beneficiaries.colExpires')}</th>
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
                    <Users className="h-8 w-8 text-[#64748B]/50 mx-auto" />
                    <p className="mt-2 text-sm font-medium text-[#263445]">{t('beneficiaries.emptyTitle')}</p>
                    <p className="mt-1 text-xs text-[#64748B]">{t('beneficiaries.emptyDesc')}</p>
                  </td>
                </tr>
              ) : (
                list.map((b) => (
                  <tr key={b.id} className="hover:bg-[#F7F9FB]/70">
                    <td className="px-4 py-3.5 font-medium text-[#142B45]">{b.full_name}</td>
                    <td className="px-4 py-3.5 text-xs text-[#263445]">{b.email}</td>
                    <td className="px-4 py-3.5 text-xs text-[#64748B]">{b.relationship_label}</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={b.invitation_status} />
                      {b.email_error && b.invitation_status === 'Email delivery failed' && (
                        <p className="mt-1 flex items-center gap-1 text-[11px] text-[#DC2626] max-w-[240px]">
                          <AlertCircle className="h-3 w-3 shrink-0" />
                          <span className="truncate" title={t('errors.smtpNotConfigured')}>{t('errors.smtpNotConfigured')}</span>
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#64748B]">
                      {b.expires_at
                        ? new Date(b.expires_at).toLocaleString(i18n.language)
                        : new Date(b.created_at).toLocaleDateString(i18n.language)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        {b.invitation_id && ['Pending', 'Expired', 'Email delivery failed'].includes(b.invitation_status) && (
                          <button
                            onClick={() => handleResend(b.invitation_id, b.email)}
                            className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#315A78] hover:bg-[#F7F9FB]"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            {t('beneficiaries.resend')}
                          </button>
                        )}
                        {b.invitation_status !== 'Revoked' && (
                          <button
                            onClick={() => handleRevoke(b.id, b.full_name)}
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
        title={t('beneficiaries.modalTitle')}
        description={t('beneficiaries.modalDesc')}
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
              <label className="block text-xs font-medium text-[#263445] mb-1">{t('beneficiaries.relationship')}</label>
              <input
                type="text"
                required
                value={form.relationship_label}
                onChange={(e) => setForm({ ...form, relationship_label: e.target.value })}
                className="enterprise-input"
                placeholder={t('beneficiaries.relPlaceholder')}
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

          {assets.length > 0 && (
            <div className="rounded border border-[#E2E8F0] bg-[#F7F9FB] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#142B45]">{t('beneficiaries.assignAssets')}</span>
                <select
                  value={form.permission_scope}
                  onChange={(e) => setForm({ ...form, permission_scope: e.target.value })}
                  className="rounded border border-[#E2E8F0] bg-white px-2 py-1 text-xs"
                >
                  <option value="read_download">{t('policies.scopeReadDownload')}</option>
                  <option value="read_only">{t('policies.scopeReadOnly')}</option>
                </select>
              </div>
              <div className="max-h-28 overflow-y-auto space-y-1">
                {assets.map((a) => (
                  <label key={a.id} className="flex items-center gap-2 text-xs text-[#263445] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.assigned_asset_ids.includes(a.id)}
                      onChange={() => toggleAsset(a.id)}
                    />
                    <span>{a.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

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
