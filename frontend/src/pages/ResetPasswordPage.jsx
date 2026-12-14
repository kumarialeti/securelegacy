import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { KeyRound, AlertCircle } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { apiClient } from '../api/client';
import { useToast } from '../components/Toast';
import { translateApiError } from '../utils/apiError';

export function ResetPasswordPage() {
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { addToast } = useToast();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 8) {
      setError(t('auth.passwordMin'));
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.post('/auth/reset-password', { token: token.trim(), new_password: newPassword });
      addToast(t('auth.passwordResetSuccess'), 'success');
      navigate('/login');
    } catch (err) {
      setError(translateApiError(err, 'errors.invalidToken'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9FB] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative">
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6">
        <LanguageSwitcher />
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <Link to="/" className="inline-block">
          <BrandLogo variant="dark" size="lg" />
        </Link>
        <h2 className="mt-5 text-2xl font-bold text-[#142B45]">{t('auth.resetTitle')}</h2>
      </div>

      <div className="mt-7 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="enterprise-card p-6 sm:p-8">
          {error && (
            <div className="mb-4 flex items-start gap-2.5 rounded border border-red-200 bg-red-50 p-3 text-sm text-[#DC2626]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#263445] mb-1">{t('auth.resetTokenLabel')}</label>
              <input
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="enterprise-input font-mono"
                placeholder={t('auth.resetTokenPlaceholder')}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#263445] mb-1">{t('auth.newPasswordLabel')}</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="enterprise-input"
                placeholder={t('auth.minCharsPlaceholder')}
              />
            </div>

            <button type="submit" disabled={submitting} className="enterprise-btn-primary w-full py-2.5">
              <KeyRound className="h-4 w-4" />
              <span>{submitting ? t('auth.updating') : t('auth.updatePasswordBtn')}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
