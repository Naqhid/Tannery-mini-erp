import { useEffect, useState } from 'react';
import api from '../../../lib/api';
import ReportShell from '../../../components/reports/ReportShell';
import FilterSelect from '../../../components/reports/FilterSelect';
import { Column } from '../../../components/reports/ReportTable';
import { fmtDate, fmtQty } from '../../../lib/reportFormat';

interface Row extends Record<string, unknown> {
  id: number; pick_date: string; pick_no: string; dispatch_ref: string; customer_name: string; party_type: string | null;
  article: string; lot_no: string; piece_code: string; grade: string | null; sqft: number | null;
  rack_location: string | null; picked: string; status: string; dispatched_at: string | null;
}

export default function DispatchReport({ embedded, pickNo = '', onClearPick }: { embedded?: boolean; pickNo?: string; onClearPick?: () => void }) {
  const [status, setStatus] = useState('');
  const [party, setParty] = useState('');
  const [article, setArticle] = useState('');
  const [grade, setGrade] = useState('');
  const [parties, setParties] = useState<string[]>([]);
  const [articles, setArticles] = useState<string[]>([]);

  useEffect(() => {
    api<{ data: string[] }>('/reports/inventory/dispatch-parties').then(r => setParties(r.data || [])).catch(() => {});
    api<{ data: string[] }>('/reports/inventory/grading-articles').then(r => setArticles(r.data || [])).catch(() => {});
  }, []);

  const columns: Column<Row>[] = [
    { key: 'pick_date', header: 'Pick List Date', render: r => fmtDate(r.pick_date) },
    { key: 'pick_no', header: 'Pick List No', render: r => <span className="font-mono text-blue-700">{r.pick_no}</span> },
    { key: 'dispatch_ref', header: 'Dispatch Ref' },
    { key: 'customer_name', header: 'Party', render: r => <span className="font-medium text-gray-900">{r.customer_name}</span> },
    { key: 'article', header: 'Article' },
    { key: 'piece_code', header: 'Barcode / QR No', render: r => <span className="font-mono">{r.piece_code}</span> },
    { key: 'grade', header: 'Grade', render: r => r.grade || '' },
    { key: 'sqft', header: 'Sq.ft', align: 'right', render: r => (r.sqft == null ? '' : fmtQty(r.sqft)) },
    { key: 'rack_location', header: 'Rack Location', render: r => r.rack_location || '' },
    { key: 'picked', header: 'Picked' },
    { key: 'status', header: 'Status', render: r => (r.status === 'Open' ? <span className="text-amber-600 font-medium">Open</span> : 'Dispatched') },
    { key: 'dispatched_at', header: 'Dispatched On', render: r => (r.dispatched_at ? fmtDate(r.dispatched_at) : '') },
  ];

  return (
    <ReportShell<Row>
      title="Dispatch / Pick List Report"
      subtitle="Leathers allocated to each pick list with pick and dispatch status."
      endpoint="/reports/inventory/dispatch-report"
      columns={columns}
      datePreset="all"
      embedded={embedded}
      exportFileName="Dispatch_Pick_List_Report"
      extraParams={{ status, party, article, grade, pick_no: pickNo }}
      filterControls={
        <>
          {pickNo && (
            <span className="inline-flex items-center gap-2 px-3 py-1.5 text-sm rounded-full bg-blue-50 text-blue-700 border border-blue-200">
              Pick list: <span className="font-mono">{pickNo}</span>
              {onClearPick && <button onClick={onClearPick} className="text-blue-500 hover:text-blue-800" aria-label="Clear pick list filter">✕</button>}
            </span>
          )}
          <FilterSelect label="Status" value={status} onChange={setStatus} minWidth={120}
            options={[{ value: 'Open', label: 'Open' }, { value: 'Dispatched', label: 'Dispatched' }]} />
          <FilterSelect label="Party" value={party} onChange={setParty} options={parties.map(p => ({ value: p, label: p }))} />
          <FilterSelect label="Article" value={article} onChange={setArticle} options={articles.map(a => ({ value: a, label: a }))} />
          <FilterSelect label="Grade" value={grade} onChange={setGrade} minWidth={100} options={['A', 'B', 'C'].map(g => ({ value: g, label: g }))} />
        </>
      }
      footer={(_rows, totals) => totals && (
        <tr>
          <td className="px-4 py-3 text-sm" colSpan={7}>
            {totals.pick_lists} pick list(s) · {totals.total_pieces} pcs · Picked {totals.picked_count}
          </td>
          <td className="px-4 py-3 text-sm text-right">{fmtQty(totals.total_sqft)}</td>
          <td colSpan={4} />
        </tr>
      )}
    />
  );
}
