import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Lock, AlertCircle } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { translateApiError } from '../utils/apiError';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { login, getDashboardRoute } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const userData = await login(email.trim(), password);
      addToast(t('auth.signedInSuccess', { name: userData.full_name }), 'success');
      navigate(getDashboardRoute(userData.role));
    } catch (err) {
      setError(translateApiError(err, 'errors.invalidCredentials'));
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
        <h2 className="mt-5 text-2xl font-bold text-[#142B45]">{t('auth.loginTitle')}</h2>
        <p className="mt-1.5 text-sm text-[#64748B]">{t('auth.loginSubtitle')}</p>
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

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-[#263445]">{t('common.password')}</label>
                <Link to="/forgot-password" className="text-xs font-medium text-[#315A78] hover:text-[#142B45]">
                  {t('auth.forgotLink')}
                </Link>
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="enterprise-input"
                placeholder="••••••••••••"
              />
            </div>

            <button type="submit" disabled={submitting} className="enterprise-btn-primary w-full py-2.5">
              <Lock className="h-4 w-4" />
              <span>{submitting ? t('auth.signingIn') : t('auth.signIn')}</span>
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[#64748B]">
            {t('auth.needAccount')}{' '}
            <Link to="/register" className="font-semibold text-[#315A78] hover:text-[#142B45]">
              {t('auth.createAccountLink')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
