import React from 'react';
import { useTranslation } from 'react-i18next';

export function BrandLogo({ variant = 'dark', size = 'md', showTagline = false }) {
  const { t } = useTranslation();
  const iconSize = size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-10 w-10' : 'h-8 w-8';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-lg';
  const textColor = variant === 'light' ? 'text-white' : 'text-[#142B45]';
  const subColor = variant === 'light' ? 'text-slate-300' : 'text-[#64748B]';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${iconSize} flex items-center justify-center rounded-md border ${
          variant === 'light'
            ? 'border-white/15 bg-[#1E3C5E] text-white'
            : 'border-[#142B45]/15 bg-[#142B45] text-white'
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="h-4/6 w-4/6"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 2.5L4.5 5.5v6.2c0 4.6 3.2 8.7 7.5 9.8 4.3-1.1 7.5-5.2 7.5-9.8V5.5L12 2.5z" />
          <rect x="9" y="10.5" width="6" height="5" rx="1" stroke="#397F78" strokeWidth="1.9" />
          <path d="M10.5 10.5V9a1.5 1.5 0 0 1 3 0v1.5" stroke="#397F78" strokeWidth="1.9" />
        </svg>
      </div>
      <div className="flex flex-col leading-none">
        <span className={`${textSize} font-bold tracking-tight ${textColor}`}>
          LEGACY<span className="text-[#397F78]">GUARD</span>
        </span>
        {showTagline && (
          <span className={`mt-1 text-[11px] font-medium tracking-wide ${subColor}`}>
            {t('brand.tagline')}
          </span>
        )}
      </div>
    </div>
  );
}
