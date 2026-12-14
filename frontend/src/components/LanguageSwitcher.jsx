import React from 'react';
import { useTranslation } from 'react-i18next';
import { Globe } from 'lucide-react';

const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'te', label: 'తెలుగు' },
  { code: 'hi', label: 'हिन्दी' },
];

export function LanguageSwitcher({ variant = 'light', className = '' }) {
  const { i18n, t } = useTranslation();

  const selectClass =
    variant === 'dark'
      ? 'bg-[#1E3C5E] text-white border-white/20 focus:border-white/50'
      : 'bg-white text-[#263445] border-[#E2E8F0] focus:border-[#315A78]';

  return (
    <div className={`inline-flex items-center gap-1.5 ${className}`}>
      <Globe className={`h-3.5 w-3.5 shrink-0 ${variant === 'dark' ? 'text-slate-300' : 'text-[#64748B]'}`} />
      <select
        aria-label={t('common.language')}
        value={i18n.language}
        onChange={(e) => i18n.changeLanguage(e.target.value)}
        className={`rounded-md border px-2 py-1 text-xs font-medium focus:outline-none cursor-pointer ${selectClass}`}
      >
        {LANGUAGES.map((lang) => (
          <option key={lang.code} value={lang.code} className="bg-white text-[#263445]">
            {lang.label}
          </option>
        ))}
      </select>
    </div>
  );
}
