import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Clock, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { StatusBadge } from '../../components/StatusBadge';
import { apiClient } from '../../api/client';
import { useToast } from '../../components/Toast';
import { translateApiError } from '../../utils/apiError';

export function CheckInTriggersPage() {
  const [config, setConfig] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    trigger_type: 'inactivity',
    inactivity_days: 30,
    reminder_interval_days: 7,
    scheduled_release_at: '',
    required_trustee_k: 2,
  });
  const { addToast } = useToast();
  const { t, i18n } = useTranslation();

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/triggers');
      const cfg = res.data.configuration;
      setConfig(cfg);
      setHistory(res.data.check_in_history);
      setForm({
        trigger_type: cfg.trigger_type,
        inactivity_days: cfg.inactivity_days,
        reminder_interval_days: cfg.reminder_interval_days,
        scheduled_release_at: cfg.scheduled_release_at ? cfg.scheduled_release_at.slice(0, 16) : '',
        required_trustee_k: cfg.required_trustee_k,
      });
    } catch (err) {
      addToast(translateApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    try {
      await apiClient.put('/triggers', {
        ...form,
        inactivity_days: Number(form.inactivity_days),
        reminder_interval_days: Number(form.reminder_interval_days),
        required_trustee_k: Number(form.required_trustee_k),
        scheduled_release_at: form.scheduled_release_at ? new Date(form.scheduled_release_at).toISOString() : null,
      });
      addToast(t('triggers.saveSuccess'), 'success');
      load();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  const handleCheckIn = async () => {
    try {
      await apiClient.post('/triggers/check-in', { note: 'Manual dashboard check-in' });
      addToast(t('owner.checkInSuccess'), 'success');
      load();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  const handleActivate = async () => {
    if (!window.confirm(t('triggers.confirmActivate'))) return;
    try {
      await apiClient.post('/triggers/activate');
      addToast(t('triggers.activateSuccess'), 'info');
      load();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  const handleCancel = async () => {
    try {
      await apiClient.post('/triggers/cancel');
      addToast(t('triggers.cancelSuccess'), 'success');
      load();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  return (
    <AppShell title={t('triggers.title')} subtitle={t('triggers.subtitle')}>
      <div className="mb-5 rounded-md border border-amber-200 bg-amber-50 p-4 text-xs text-[#263445] flex items-start gap-2.5">
        <AlertTriangle className="h-4 w-4 text-[#D97706] shrink-0 mt-0.5" />
        <span>
          <strong>{t('triggers.safeguardTitle')}</strong> {t('triggers.safeguardBody')}
        </span>
      </div>

      {!loading && config && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="enterprise-card p-6 lg:col-span-7">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
              <div>
                <h2 className="text-base font-semibold text-[#142B45]">{t('triggers.configTitle')}</h2>
                <p className="text-xs text-[#64748B]">
                  {t('owner.lastCheckIn', { date: new Date(config.last_check_in_at).toLocaleString(i18n.language) })}
                </p>
              </div>
              <StatusBadge status={config.status === 'Triggered' ? 'Trigger Pending' : config.status === 'Cancelled' ? 'Cancelled' : 'Active'} />
            </div>

            <form onSubmit={handleSaveConfig} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#263445] mb-1">{t('triggers.modeLabel')}</label>
                  <select
                    value={form.trigger_type}
                    onChange={(e) => setForm({ ...form, trigger_type: e.target.value })}
                    className="enterprise-input"
                  >
                    <option value="inactivity">{t('triggers.modeInactivity')}</option>
                    <option value="scheduled">{t('triggers.modeScheduled')}</option>
                    <option value="verified_event">{t('triggers.modeVerified')}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#263445] mb-1">{t('triggers.quorumLabel')}</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={form.required_trustee_k}
                    onChange={(e) => setForm({ ...form, required_trustee_k: e.target.value })}
                    className="enterprise-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#263445] mb-1">{t('triggers.inactivityDaysLabel')}</label>
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    value={form.inactivity_days}
                    onChange={(e) => setForm({ ...form, inactivity_days: e.target.value })}
                    className="enterprise-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#263445] mb-1">{t('triggers.reminderDaysLabel')}</label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={form.reminder_interval_days}
                    onChange={(e) => setForm({ ...form, reminder_interval_days: e.target.value })}
                    className="enterprise-input"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#263445] mb-1">{t('triggers.scheduledDateLabel')}</label>
                <input
                  type="datetime-local"
                  value={form.scheduled_release_at}
                  onChange={(e) => setForm({ ...form, scheduled_release_at: e.target.value })}
                  className="enterprise-input"
                />
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <button type="submit" className="enterprise-btn-primary">
                  {t('triggers.saveRules')}
                </button>
                <button type="button" onClick={handleCheckIn} className="enterprise-btn-accent">
                  <CheckCircle2 className="h-4 w-4" />
                  {t('triggers.confirmCheckIn')}
                </button>
                <button type="button" onClick={handleActivate} className="enterprise-btn-secondary">
                  <Clock className="h-4 w-4" />
                  {t('triggers.initiateTrigger')}
                </button>
                <button
                  type="button"
                  onClick={handleCancel}
                  className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3.5 py-2 text-sm font-medium text-[#DC2626] hover:bg-red-50"
                >
                  <XCircle className="h-4 w-4" />
                  {t('triggers.cancelTrigger')}
                </button>
              </div>
            </form>
          </div>

          <div className="enterprise-card p-6 lg:col-span-5">
            <h2 className="text-base font-semibold text-[#142B45] border-b border-[#E2E8F0] pb-3">
              {t('triggers.historyTitle')}
            </h2>
            {history.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#64748B]">{t('triggers.noHistory')}</p>
            ) : (
              <ul className="mt-3 divide-y divide-[#E2E8F0]">
                {history.map((h) => (
                  <li key={h.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#263445]">{h.note}</p>
                      <p className="text-[11px] text-[#64748B]">{h.check_in_method}</p>
                    </div>
                    <span className="text-[11px] text-[#64748B] shrink-0">
                      {new Date(h.checked_in_at).toLocaleString(i18n.language)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
