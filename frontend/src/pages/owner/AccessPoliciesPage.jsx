import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileKey2, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import { SkeletonRow } from '../../components/Skeleton';
import { apiClient } from '../../api/client';
import { useToast } from '../../components/Toast';
import { translateApiError } from '../../utils/apiError';

export function AccessPoliciesPage() {
  const [policies, setPolicies] = useState([]);
  const [assets, setAssets] = useState([]);
  const [beneficiaries, setBeneficiaries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    asset_id: '',
    beneficiary_id: '',
    permission_scope: 'read_download',
    release_at: '',
    access_duration_days: 30,
  });
  const { addToast } = useToast();
  const { t, i18n } = useTranslation();

  const loadAll = async () => {
    setLoading(true);
    try {
      const [pRes, aRes, bRes] = await Promise.all([
        apiClient.get('/policies'),
        apiClient.get('/vault'),
        apiClient.get('/beneficiaries'),
      ]);
      setPolicies(pRes.data);
      setAssets(aRes.data);
      setBeneficiaries(bRes.data.filter((b) => b.invitation_status !== 'Revoked'));
    } catch (err) {
      addToast(translateApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await apiClient.post('/policies', {
        asset_id: form.asset_id,
        beneficiary_id: form.beneficiary_id,
        permission_scope: form.permission_scope,
        release_at: form.release_at ? new Date(form.release_at).toISOString() : null,
        access_duration_days: Number(form.access_duration_days),
      });
      addToast(t('policies.createSuccess'), 'success');
      setOpen(false);
      loadAll();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  const toggleActive = async (p) => {
    try {
      await apiClient.put(`/policies/${p.id}`, { is_active: !p.is_active });
      addToast(t('policies.toggleSuccess', { state: !p.is_active ? t('status.Active') : t('status.Cancelled') }), 'success');
      loadAll();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm(t('policies.confirmDelete'))) return;
    try {
      await apiClient.delete(`/policies/${id}`);
      addToast(t('policies.deleteSuccess'), 'success');
      loadAll();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  return (
    <AppShell title={t('policies.title')} subtitle={t('policies.subtitle')}>
      <div className="mb-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-sm text-[#64748B]">{t('policies.desc')}</p>
        <button
          onClick={() => {
            setForm((prev) => ({
              ...prev,
              asset_id: assets[0]?.id || '',
              beneficiary_id: beneficiaries[0]?.id || '',
            }));
            setOpen(true);
          }}
          className="enterprise-btn-primary shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>{t('policies.assignBtn')}</span>
        </button>
      </div>

      <div className="enterprise-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F7F9FB] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <th className="px-4 py-3">{t('policies.colDoc')}</th>
                <th className="px-4 py-3">{t('policies.colBen')}</th>
                <th className="px-4 py-3">{t('policies.colScope')}</th>
                <th className="px-4 py-3">{t('policies.colWindow')}</th>
                <th className="px-4 py-3">{t('policies.colDuration')}</th>
                <th className="px-4 py-3">{t('common.status')}</th>
                <th className="px-4 py-3 text-right">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {loading ? (
                <>
                  <SkeletonRow cols={7} />
                  <SkeletonRow cols={7} />
                </>
              ) : policies.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center">
                    <FileKey2 className="h-8 w-8 text-[#64748B]/50 mx-auto" />
                    <p className="mt-2 text-sm font-medium text-[#263445]">{t('policies.emptyTitle')}</p>
                    <p className="mt-1 text-xs text-[#64748B]">{t('policies.emptyDesc')}</p>
                  </td>
                </tr>
              ) : (
                policies.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F7F9FB]/70">
                    <td className="px-4 py-3.5 font-medium text-[#142B45]">{p.asset_name}</td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs font-medium text-[#263445]">{p.beneficiary_name}</p>
                      <p className="text-[11px] text-[#64748B]">{p.beneficiary_email}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#315A78]">
                      {p.permission_scope === 'read_only' ? t('policies.scopeReadOnly') : t('policies.scopeReadDownload')}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#64748B]">
                      {p.release_at ? new Date(p.release_at).toLocaleDateString(i18n.language) : t('policies.uponTrigger')}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#263445]">{t('common.days', { count: p.access_duration_days })}</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={p.is_active ? 'Active' : 'Cancelled'} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => toggleActive(p)}
                          className="rounded border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#263445] hover:bg-[#F7F9FB]"
                        >
                          {p.is_active ? t('policies.pause') : t('policies.activate')}
                        </button>
                        <button
                          onClick={() => handleDelete(p.id)}
                          className="rounded border border-[#E2E8F0] p-1.5 text-[#DC2626] hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={t('policies.modalTitle')}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#263445] mb-1">{t('policies.selectDoc')}</label>
            <select
              required
              value={form.asset_id}
              onChange={(e) => setForm({ ...form, asset_id: e.target.value })}
              className="enterprise-input"
            >
              <option value="">{t('policies.selectDocOpt')}</option>
              {assets.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#263445] mb-1">{t('policies.selectBen')}</label>
            <select
              required
              value={form.beneficiary_id}
              onChange={(e) => setForm({ ...form, beneficiary_id: e.target.value })}
              className="enterprise-input"
            >
              <option value="">{t('policies.selectBenOpt')}</option>
              {beneficiaries.map((b) => (
                <option key={b.id} value={b.id}>{b.full_name} ({b.email})</option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#263445] mb-1">{t('policies.colScope')}</label>
              <select
                value={form.permission_scope}
                onChange={(e) => setForm({ ...form, permission_scope: e.target.value })}
                className="enterprise-input"
              >
                <option value="read_download">{t('policies.scopeReadDownload')}</option>
                <option value="read_only">{t('policies.scopeReadOnly')}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#263445] mb-1">{t('policies.durationLabel')}</label>
              <input
                type="number"
                min={1}
                max={3650}
                value={form.access_duration_days}
                onChange={(e) => setForm({ ...form, access_duration_days: e.target.value })}
                className="enterprise-input"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#263445] mb-1">{t('policies.earliestDate')}</label>
            <input
              type="datetime-local"
              value={form.release_at}
              onChange={(e) => setForm({ ...form, release_at: e.target.value })}
              className="enterprise-input"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="enterprise-btn-secondary">
              {t('common.cancel')}
            </button>
            <button type="submit" className="enterprise-btn-primary">
              {t('policies.savePolicy')}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
