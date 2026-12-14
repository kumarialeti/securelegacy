import React from 'react';
import { useTranslation } from 'react-i18next';

const STATUS_STYLES = {
  Locked: 'bg-slate-100 text-[#263445] border-slate-200',
  'Trigger Pending': 'bg-amber-50 text-[#D97706] border-amber-200',
  'Verification Pending': 'bg-amber-50 text-[#D97706] border-amber-200',
  'Trustee Approval Pending': 'bg-sky-50 text-[#315A78] border-sky-200',
  Approved: 'bg-teal-50 text-[#397F78] border-teal-200',
  Released: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  Rejected: 'bg-red-50 text-[#DC2626] border-red-200',
  Cancelled: 'bg-slate-100 text-[#64748B] border-slate-200',
  Encrypted: 'bg-teal-50 text-[#397F78] border-teal-200',
  Active: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  Verified: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  Pending: 'bg-amber-50 text-[#D97706] border-amber-200',
  Invited: 'bg-sky-50 text-[#315A78] border-sky-200',
  Accepted: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  Expired: 'bg-slate-100 text-[#64748B] border-slate-200',
  'Email delivery failed': 'bg-red-50 text-[#DC2626] border-red-200',
  Revoked: 'bg-red-50 text-[#DC2626] border-red-200',
  Suspended: 'bg-red-50 text-[#DC2626] border-red-200',
  Success: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  Failed: 'bg-red-50 text-[#DC2626] border-red-200',
};

export function StatusBadge({ status, className = '' }) {
  const { t } = useTranslation();
  const style = STATUS_STYLES[status] || 'bg-slate-100 text-[#64748B] border-slate-200';
  const label = t(`status.${status}`, { defaultValue: status });
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${style} ${className}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}
