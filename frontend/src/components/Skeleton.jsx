import React from 'react';

export function SkeletonRow({ cols = 5 }) {
  return (
    <tr className="animate-pulse border-b border-[#E2E8F0]">
      {Array.from({ length: cols }).map((_, idx) => (
        <td key={idx} className="px-4 py-3.5">
          <div className="h-3.5 rounded bg-slate-200/80 w-4/5" />
        </td>
      ))}
    </tr>
  );
}

export function SkeletonCard() {
  return (
    <div className="enterprise-card p-5 animate-pulse">
      <div className="h-3 w-24 rounded bg-slate-200" />
      <div className="mt-3 h-7 w-16 rounded bg-slate-200" />
      <div className="mt-2 h-3 w-32 rounded bg-slate-100" />
    </div>
  );
}
