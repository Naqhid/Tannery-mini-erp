interface AuditRecord {
  created_by_name?: string | null;
  created_at?: string | null;
  updated_by_name?: string | null;
  updated_at?: string | null;
}

const fmt = (v?: string | null) => {
  if (!v) return '';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

/** "Created by X on <date> · Updated by Y on <date>" for detail / form pages. */
export default function AuditInfo({ record, className = '' }: { record?: AuditRecord | null; className?: string }) {
  if (!record || (!record.created_by_name && !record.updated_by_name)) return null;
  return (
    <div className={`flex flex-wrap gap-x-5 gap-y-1 text-xs text-gray-500 ${className}`}>
      {record.created_by_name && (
        <span>Created by <b className="text-gray-700">{record.created_by_name}</b>{fmt(record.created_at) && ` on ${fmt(record.created_at)}`}</span>
      )}
      {record.updated_by_name && (
        <span>Last updated by <b className="text-gray-700">{record.updated_by_name}</b>{fmt(record.updated_at) && ` on ${fmt(record.updated_at)}`}</span>
      )}
    </div>
  );
}
