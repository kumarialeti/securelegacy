import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Shield, UserCheck } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../api/client';
import { useToast } from '../../components/Toast';
import { translateApiError } from '../../utils/apiError';

export function SettingsPage({ navItems }) {
  const { user, fetchMe } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [saving, setSaving] = useState(false);
  const { addToast } = useToast();
  const { t } = useTranslation();

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.put('/auth/me', { full_name: fullName.trim() });
      await fetchMe();
      addToast(t('settings.profileUpdated'), 'success');
    } catch (err) {
      addToast(translateApiError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const translatedRole = user?.role ? t(`roles.${user.role}`, { defaultValue: user.role }) : '';

  return (
    <AppShell title={t('settings.title')} subtitle={t('settings.subtitle')} navItems={navItems}>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="enterprise-card p-6">
          <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
            <UserCheck className="h-4 w-4 text-[#397F78]" />
            <h2 className="text-base font-semibold text-[#142B45]">{t('settings.profileTitle')}</h2>
          </div>
          <form onSubmit={handleSave} className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#263445] mb-1">{t('common.fullName')}</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="enterprise-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#263445] mb-1">{t('common.email')}</label>
              <input type="email" disabled value={user?.email || ''} className="enterprise-input bg-slate-50 text-[#64748B]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#263445] mb-1">{t('common.role')}</label>
              <input type="text" disabled value={translatedRole} className="enterprise-input bg-slate-50 text-[#64748B]" />
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs font-medium text-[#263445]">{t('settings.languagePref')}</span>
              <LanguageSwitcher />
            </div>
            <button type="submit" disabled={saving} className="enterprise-btn-primary">
              {saving ? t('settings.saving') : t('settings.saveProfile')}
            </button>
          </form>
        </div>

        <div className="enterprise-card p-6">
          <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
            <Shield className="h-4 w-4 text-[#397F78]" />
            <h2 className="text-base font-semibold text-[#142B45]">{t('settings.securitySummary')}</h2>
          </div>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between border-b border-[#E2E8F0] pb-2">
              <dt className="text-[#64748B]">{t('settings.passwordHashing')}</dt>
              <dd className="font-mono font-medium text-[#142B45]">Argon2id</dd>
            </div>
            <div className="flex justify-between border-b border-[#E2E8F0] pb-2">
              <dt className="text-[#64748B]">{t('settings.documentCipher')}</dt>
              <dd className="font-mono font-medium text-[#142B45]">AES-256-GCM</dd>
            </div>
            <div className="flex justify-between border-b border-[#E2E8F0] pb-2">
              <dt className="text-[#64748B]">{t('settings.keySplitting')}</dt>
              <dd className="font-mono font-medium text-[#142B45]">{t('landing.security.specSplitVal')}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#64748B]">{t('settings.auditIntegrity')}</dt>
              <dd className="font-mono font-medium text-[#142B45]">SHA-256 Hash Chain</dd>
            </div>
          </dl>
        </div>
      </div>
    </AppShell>
  );
}
