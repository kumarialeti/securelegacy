import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MailCheck, KeyRound, CheckCircle2, AlertCircle, Shield } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { translateApiError } from '../utils/apiError';

export function AcceptInvitationPage() {
  const [searchParams] = useSearchParams();
  const { token: paramToken } = useParams();
  const token = searchParams.get('token') || paramToken || '';

  const [inv, setInv] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [accepting, setAccepting] = useState(false);

  const { fetchMe, getDashboardRoute } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();

  useEffect(() => {
    const validate = async () => {
      if (!token) {
        setError(t('invite.missingToken'));
        setLoading(false);
        return;
      }
      try {
        const res = await apiClient.get(`/invitations/validate/${encodeURIComponent(token)}`);
        setInv(res.data);
      } catch (err) {
        setError(translateApiError(err, 'errors.invalidToken'));
      } finally {
        setLoading(false);
      }
    };
    validate();
  }, [token]);

  const handleRequestOtp = async () => {
    setError('');
    setSendingOtp(true);
    try {
      await apiClient.post('/invitations/verify-email/request', { token });
      setOtpSent(true);
      addToast(t('invite.verified'), 'success');
    } catch (err) {
      setError(translateApiError(err, 'errors.smtpNotConfigured'));
    } finally {
      setSendingOtp(false);
    }
  };

  const handleConfirmOtp = async (e) => {
    e.preventDefault();
    setError('');
    setVerifyingOtp(true);
    try {
      await apiClient.post('/invitations/verify-email/confirm', { token, otp: otp.trim() });
      setInv((prev) => ({ ...prev, email_verified: true }));
      addToast(t('invite.verified'), 'success');
    } catch (err) {
      setError(translateApiError(err, 'errors.otpInvalid'));
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleAccept = async (e) => {
    e.preventDefault();
    setError('');
    if (!inv?.existing_account && password !== confirmPassword) {
      setError(t('auth.passwordMismatch'));
      return;
    }
    setAccepting(true);
    try {
      const res = await apiClient.post('/invitations/accept', {
        token,
        password,
        full_name: inv.invited_name,
      });
      localStorage.setItem('lg_access_token', res.data.access_token);
      localStorage.setItem('lg_user', JSON.stringify(res.data.user));
      await fetchMe();
      const roleLabel = t(`roles.${res.data.user.role}`, { defaultValue: res.data.user.role });
      addToast(t('invite.welcomeToast', { role: roleLabel }), 'success');
      navigate(getDashboardRoute(res.data.user.role));
    } catch (err) {
      setError(translateApiError(err));
    } finally {
      setAccepting(false);
    }
  };

  const roleLabel = inv?.role ? t(`roles.${inv.role}`, { defaultValue: inv.role }) : '';

  return (
    <div className="min-h-screen bg-[#F7F9FB] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative">
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6">
        <LanguageSwitcher />
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-lg text-center">
        <Link to="/" className="inline-block">
          <BrandLogo variant="dark" size="lg" />
        </Link>
        <h2 className="mt-5 text-2xl font-bold text-[#142B45]">{t('invite.title')}</h2>
        <p className="mt-1.5 text-sm text-[#64748B]">{t('invite.subtitle')}</p>
      </div>

      <div className="mt-7 sm:mx-auto sm:w-full sm:max-w-lg">
        <div className="enterprise-card p-6 sm:p-8">
          {loading ? (
            <p className="text-center text-sm text-[#64748B]">{t('invite.validating')}</p>
          ) : !inv ? (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded border border-red-200 bg-red-50 p-3.5 text-sm text-[#DC2626]">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              <Link to="/" className="enterprise-btn-secondary w-full">{t('invite.returnHome')}</Link>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="rounded border border-[#E2E8F0] bg-[#F7F9FB] p-4 space-y-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#315A78]">
                    {t('invite.designation', { role: roleLabel })}
                  </span>
                  <span className="text-xs text-[#64748B]">
                    {t('invite.expiresAt', { date: new Date(inv.expires_at).toLocaleString(i18n.language) })}
                  </span>
                </div>
                <p className="text-[#142B45]">
                  {t('invite.invitedBy', { owner: inv.owner_name, name: inv.invited_name })}
                </p>
                <div>
                  <label className="block text-[11px] font-medium text-[#64748B]">{t('invite.lockedEmail')}</label>
                  <input
                    type="email"
                    disabled
                    value={inv.invited_email}
                    className="enterprise-input mt-1 bg-white/70 text-[#263445]"
                  />
                </div>
                {inv.personal_message && (
                  <p className="text-xs text-[#64748B] border-l-2 border-[#397F78] pl-2.5 italic">
                    “{inv.personal_message}”
                  </p>
                )}
              </div>

              {error && (
                <div className="flex items-start gap-2.5 rounded border border-red-200 bg-red-50 p-3 text-sm text-[#DC2626]">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="rounded border border-[#E2E8F0] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MailCheck className="h-4 w-4 text-[#397F78]" />
                    <span className="text-sm font-semibold text-[#142B45]">{t('invite.step1Title')}</span>
                  </div>
                  {inv.email_verified && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#15803D]">
                      <CheckCircle2 className="h-3.5 w-3.5" /> {t('invite.verified')}
                    </span>
                  )}
                </div>

                {!inv.email_verified && (
                  <>
                    <button
                      type="button"
                      onClick={handleRequestOtp}
                      disabled={sendingOtp}
                      className="enterprise-btn-secondary w-full"
                    >
                      {sendingOtp ? t('invite.sendingOtp') : otpSent ? t('invite.resendOtp') : t('invite.sendOtp')}
                    </button>

                    {otpSent && (
                      <form onSubmit={handleConfirmOtp} className="flex gap-2">
                        <input
                          type="text"
                          required
                          maxLength={6}
                          value={otp}
                          onChange={(e) => setOtp(e.target.value)}
                          placeholder={t('invite.otpPlaceholder')}
                          className="enterprise-input font-mono"
                        />
                        <button type="submit" disabled={verifyingOtp} className="enterprise-btn-accent shrink-0">
                          {verifyingOtp ? t('invite.verifyingBtn') : t('invite.verifyBtn')}
                        </button>
                      </form>
                    )}
                  </>
                )}
              </div>

              <form onSubmit={handleAccept} className="rounded border border-[#E2E8F0] p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-[#315A78]" />
                  <span className="text-sm font-semibold text-[#142B45]">
                    {inv.existing_account ? t('invite.step2TitleExisting') : t('invite.step2TitleNew')}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#263445] mb-1">{t('common.password')}</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    disabled={!inv.email_verified}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="enterprise-input"
                    placeholder={t('auth.minCharsPlaceholder')}
                  />
                </div>

                {!inv.existing_account && (
                  <div>
                    <label className="block text-xs font-medium text-[#263445] mb-1">{t('common.confirmPassword')}</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      disabled={!inv.email_verified}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="enterprise-input"
                      placeholder={t('auth.confirmPlaceholder')}
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!inv.email_verified || accepting}
                  className="enterprise-btn-primary w-full py-2.5"
                >
                  <Shield className="h-4 w-4" />
                  <span>{accepting ? t('invite.activatingBtn') : t('invite.acceptBtn', { role: roleLabel })}</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
