import { useEffect, useState } from 'react';
import api from '../../../lib/api';
import ReportShell from '../../../components/reports/ReportShell';
import FilterSelect from '../../../components/reports/FilterSelect';
import { Column } from '../../../components/reports/ReportTable';
import { fmtDate, fmtQty } from '../../../lib/reportFormat';

interface Row extends Record<string, unknown> {
  id: number; piece_code: string; receipt_date: string; lot_no: string; supplier_name: string; article: string;
  grade: string | null; sqft: number | null; graded_at: string | null; rack_location: string | null; status: string;
}

const GRADE_LABEL: Record<string, string> = { A: 'A', B: 'B', C: 'C', D: 'D (Rejected)' };

export default function GradingReport({ embedded }: { embedded?: boolean }) {
  const [status, setStatus] = useState('');
  const [grade, setGrade] = useState('');
  const [article, setArticle] = useState('');
  const [articles, setArticles] = useState<string[]>([]);

  useEffect(() => {
    api<{ data: string[] }>('/reports/inventory/grading-articles').then(r => setArticles(r.data || [])).catch(() => {});
  }, []);

  const columns: Column<Row>[] = [
    { key: 'piece_code', header: 'Barcode / QR No', render: r => <span className="font-mono text-blue-700">{r.piece_code}</span> },
    { key: 'receipt_date', header: 'Receipt Date', render: r => fmtDate(r.receipt_date) },
    { key: 'lot_no', header: 'GRN / Lot No' },
    { key: 'supplier_name', header: 'Supplier' },
    { key: 'article', header: 'Article', render: r => <span className="font-medium text-gray-900">{r.article}</span> },
    { key: 'grade', header: 'Grade', render: r => (r.grade ? GRADE_LABEL[r.grade] || r.grade : '') },
    { key: 'sqft', header: 'Sq.ft', align: 'right', render: r => (r.sqft == null ? '' : fmtQty(r.sqft)) },
    { key: 'graded_at', header: 'Graded On', render: r => (r.graded_at ? fmtDate(r.graded_at) : '') },
    { key: 'rack_location', header: 'Rack Location', render: r => r.rack_location || '' },
    { key: 'status', header: 'Status', render: r => (r.grade ? r.status : <span className="text-amber-600 font-medium">Pending grading</span>) },
  ];

  return (
    <ReportShell<Row>
      title="Grading Report"
      subtitle="Every leather barcode with its grade. Grade, sq.ft and graded date stay blank until inspection is done."
      endpoint="/reports/inventory/grading-report"
      columns={columns}
      datePreset="all"
      embedded={embedded}
      exportFileName="Grading_Report"
      extraParams={{ status, grade, article }}
      filterControls={
        <>
          <FilterSelect label="Show" value={status} onChange={setStatus} allLabel="All items"
            options={[{ value: 'pending', label: 'Pending items' }, { value: 'graded', label: 'Graded items' }]} />
          <FilterSelect label="Grade" value={grade} onChange={setGrade} minWidth={110}
            options={['A', 'B', 'C', 'D'].map(g => ({ value: g, label: GRADE_LABEL[g] }))} />
          <FilterSelect label="Article" value={article} onChange={setArticle} options={articles.map(a => ({ value: a, label: a }))} />
        </>
      }
      footer={(_rows, totals) => totals && (
        <tr>
          <td className="px-4 py-3 text-sm" colSpan={5}>
            Total {totals.total_pieces} pcs · Pending {totals.pending_count}
          </td>
          <td className="px-4 py-3 text-sm">A {totals.a_count} · B {totals.b_count} · C {totals.c_count} · D {totals.d_count}</td>
          <td className="px-4 py-3 text-sm text-right">{fmtQty(totals.total_sqft)}</td>
          <td colSpan={3} />
        </tr>
      )}
    />
  );
}
