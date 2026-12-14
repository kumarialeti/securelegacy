import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Mail, CheckCircle2, AlertCircle } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { apiClient } from '../api/client';
import { translateApiError } from '../utils/apiError';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { t } = useTranslation();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiClient.post('/auth/forgot-password', { email: email.trim() });
      setResult(res.data);
    } catch (err) {
      setError(translateApiError(err));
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
        <h2 className="mt-5 text-2xl font-bold text-[#142B45]">{t('auth.forgotTitle')}</h2>
        <p className="mt-1.5 text-sm text-[#64748B]">{t('auth.forgotSubtitle')}</p>
      </div>

      <div className="mt-7 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="enterprise-card p-6 sm:p-8">
          {error && (
            <div className="mb-4 flex items-start gap-2.5 rounded border border-red-200 bg-red-50 p-3 text-sm text-[#DC2626]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {result ? (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-[#15803D]">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium">{t('auth.proceedReset')}</p>
                  {result.reset_token_preview && (
                    <p className="mt-2 font-mono text-xs text-[#142B45] break-all">
                      {t('auth.devResetToken')}: {result.reset_token_preview}
                    </p>
                  )}
                </div>
              </div>
              <Link to="/reset-password" className="enterprise-btn-primary w-full">
                {t('auth.proceedReset')}
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#263445] mb-1">{t('common.email')}</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="enterprise-input"
                  placeholder={t('auth.emailPlaceholder')}
                />
              </div>
              <button type="submit" disabled={submitting} className="enterprise-btn-primary w-full py-2.5">
                <Mail className="h-4 w-4" />
                <span>{submitting ? t('auth.sending') : t('auth.requestToken')}</span>
              </button>
            </form>
          )}

          <p className="mt-6 text-center text-xs text-[#64748B]">
            <Link to="/login" className="font-semibold text-[#315A78] hover:text-[#142B45]">
              {t('auth.backToLogin')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
