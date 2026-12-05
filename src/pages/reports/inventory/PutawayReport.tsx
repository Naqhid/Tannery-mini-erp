import { useEffect, useState } from 'react';
import api from '../../../lib/api';
import ReportShell from '../../../components/reports/ReportShell';
import FilterSelect from '../../../components/reports/FilterSelect';
import { Column } from '../../../components/reports/ReportTable';
import { fmtDate, fmtQty } from '../../../lib/reportFormat';

interface Row extends Record<string, unknown> {
  id: number; stored_at: string | null; article: string; piece_code: string; lot_no: string; supplier_name: string;
  grade: string | null; sqft: number | null; rack_location: string | null; status: string; dispatched: number;
}

export default function PutawayReport({ embedded }: { embedded?: boolean }) {
  const [status, setStatus] = useState('');
  const [grade, setGrade] = useState('');
  const [article, setArticle] = useState('');
  const [rack, setRack] = useState('');
  const [articles, setArticles] = useState<string[]>([]);
  const [racks, setRacks] = useState<string[]>([]);

  useEffect(() => {
    api<{ data: string[] }>('/reports/inventory/grading-articles').then(r => setArticles(r.data || [])).catch(() => {});
    api<{ data: string[] }>('/reports/inventory/putaway-racks').then(r => setRacks(r.data || [])).catch(() => {});
  }, []);

  const columns: Column<Row>[] = [
    { key: 'stored_at', header: 'Put-away Date', render: r => (r.stored_at ? fmtDate(r.stored_at) : '') },
    { key: 'article', header: 'Article', render: r => <span className="font-medium text-gray-900">{r.article}</span> },
    { key: 'piece_code', header: 'Barcode / QR No', render: r => <span className="font-mono text-blue-700">{r.piece_code}</span> },
    { key: 'lot_no', header: 'GRN / Lot No' },
    { key: 'supplier_name', header: 'Supplier' },
    { key: 'grade', header: 'Grade', render: r => r.grade || '' },
    { key: 'sqft', header: 'Sq.ft', align: 'right', render: r => (r.sqft == null ? '' : fmtQty(r.sqft)) },
    { key: 'rack_location', header: 'Rack Location', render: r => r.rack_location || '' },
    { key: 'dispatched', header: 'Dispatched (0/1)', align: 'right', render: r => (r.dispatched ? 1 : 0) },
    { key: 'status', header: 'Status', render: r => (!r.rack_location
      ? <span className="text-amber-600 font-medium">Awaiting put-away</span>
      : r.status === 'Dispatched' ? 'Dispatched' : 'In stock') },
  ];

  return (
    <ReportShell<Row>
      title="Put-away Report"
      subtitle="Date-wise and item-wise leather put-away with rack location."
      endpoint="/reports/inventory/putaway-report"
      columns={columns}
      datePreset="all"
      embedded={embedded}
      exportFileName="Putaway_Report"
      extraParams={{ status, grade, article, rack }}
      filterControls={
        <>
          <FilterSelect label="Show" value={status} onChange={setStatus} allLabel="All put-away"
            options={[
              { value: 'in_stock', label: 'In stock' },
              { value: 'dispatched', label: 'Dispatched' },
              { value: 'pending', label: 'Pending put-away' },
            ]} />
          <FilterSelect label="Article" value={article} onChange={setArticle} options={articles.map(a => ({ value: a, label: a }))} />
          <FilterSelect label="Grade" value={grade} onChange={setGrade} minWidth={100} options={['A', 'B', 'C'].map(g => ({ value: g, label: g }))} />
          <FilterSelect label="Rack" value={rack} onChange={setRack} minWidth={110} options={racks.map(r => ({ value: r, label: r }))} />
        </>
      }
      footer={(_rows, totals) => totals && (
        <tr>
          <td className="px-4 py-3 text-sm" colSpan={5}>Total {totals.total_pieces} pcs</td>
          <td className="px-4 py-3 text-sm">A {totals.a_count} · B {totals.b_count} · C {totals.c_count}</td>
          <td className="px-4 py-3 text-sm text-right">{fmtQty(totals.total_sqft)}</td>
          <td colSpan={3} />
        </tr>
      )}
    />
  );
}
