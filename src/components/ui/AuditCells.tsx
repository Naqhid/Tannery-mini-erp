import React from 'react';

export function hasAuditNames(rows: any[]): boolean {
  return Array.isArray(rows) && rows.some(r => r && (r.created_by_name != null || r.updated_by_name != null));
}

export function AuditTh({ show, className = '' }: { show: boolean; className?: string }) {
  if (!show) return null;
  return (
    <>
      <th className={className}>Created By</th>
      <th className={className}>Updated By</th>
    </>
  );
}

export function AuditTd({ show, row, className = '' }: { show: boolean; row: any; className?: string }) {
  if (!show) return null;
  return (
    <>
      <td className={className}>
        <span className="text-xs text-gray-600">{row?.created_by_name || '—'}</span>
      </td>
      <td className={className}>
        <span className="text-xs text-gray-600">{row?.updated_by_name || '—'}</span>
      </td>
    </>
  );
}
