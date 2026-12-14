import i18n from '../i18n';

export function translateApiError(err, fallbackKey = 'errors.generic') {
  if (!err?.response) {
    return i18n.t('errors.network');
  }
  const status = err.response.status;
  const detail = String(err.response.data?.detail || '').toLowerCase();

  if (detail.includes('invalid email or password')) return i18n.t('errors.invalidCredentials');
  if (detail.includes('suspended')) return i18n.t('errors.accountSuspended');
  if (detail.includes('already exists') && detail.includes('account')) return i18n.t('errors.emailExists');
  if (detail.includes('invitation already exists')) return i18n.t('errors.duplicateInvite');
  if (detail.includes('verification code') || detail.includes('otp')) return i18n.t('errors.otpInvalid');
  if (detail.includes('smtp')) return i18n.t('errors.smtpNotConfigured');
  if (detail.includes('release conditions')) return i18n.t('errors.releaseBlocked');
  if (detail.includes('token')) return i18n.t('errors.invalidToken');

  if (status === 401) return i18n.t('errors.unauthorized');
  if (status === 403) return i18n.t('errors.forbidden');
  if (status === 404) return i18n.t('errors.notFound');

  return i18n.t(fallbackKey);
}
