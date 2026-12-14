import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { UserPlus, AlertCircle } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { translateApiError } from '../utils/apiError';

export function RegisterPage() {
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    confirm_password: '',
    role: 'Owner',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { register } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password.length < 8) {
      setError(t('auth.passwordMin'));
      return;
    }
    if (form.password !== form.confirm_password) {
      setError(t('auth.passwordMismatch'));
      return;
    }
    setSubmitting(true);
    try {
      await register({
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
      });
      addToast(t('auth.accountCreatedSuccess'), 'success');
      navigate('/login');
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
        <h2 className="mt-5 text-2xl font-bold text-[#142B45]">{t('auth.registerTitle')}</h2>
        <p className="mt-1.5 text-sm text-[#64748B]">{t('auth.registerSubtitle')}</p>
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

            <div>
              <label className="block text-xs font-medium text-[#263445] mb-1">{t('common.email')}</label>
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
              <label className="block text-xs font-medium text-[#263445] mb-1">{t('auth.accountRole')}</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="enterprise-input"
              >
                <option value="Owner">{t('roles.ownerOption')}</option>
                <option value="Beneficiary">{t('roles.beneficiaryOption')}</option>
                <option value="Trustee">{t('roles.trusteeOption')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#263445] mb-1">{t('common.password')}</label>
              <input
                type="password"
                required
                minLength={8}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="enterprise-input"
                placeholder={t('auth.minCharsPlaceholder')}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#263445] mb-1">{t('common.confirmPassword')}</label>
              <input
                type="password"
                required
                value={form.confirm_password}
                onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
                className="enterprise-input"
                placeholder={t('auth.confirmPlaceholder')}
              />
            </div>

            <button type="submit" disabled={submitting} className="enterprise-btn-primary w-full py-2.5">
              <UserPlus className="h-4 w-4" />
              <span>{submitting ? t('auth.creatingAccount') : t('auth.createAccountBtn')}</span>
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[#64748B]">
            {t('auth.alreadyRegistered')}{' '}
            <Link to="/login" className="font-semibold text-[#315A78] hover:text-[#142B45]">
              {t('auth.signIn')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
