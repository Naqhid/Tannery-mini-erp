import { useEffect, useState } from 'react';
import api from '../../../lib/api';
import ReportShell from '../../../components/reports/ReportShell';
import FilterSelect from '../../../components/reports/FilterSelect';
import { Column } from '../../../components/reports/ReportTable';
import { fmtNum, fmtQty, fmtDate } from '../../../lib/reportFormat';

interface Row extends Record<string, unknown> {
  id: number; material_code: string; material_name: string; group_name: string;
  warehouse_name: string; uom: string; primary_uom: string; secondary_uom: string | null; secondary_qty: number | null; closing_qty: number;
  a_grade_qty: number; b_grade_qty: number; c_grade_qty: number; balance_to_grading: number;
  avg_rate: number; stock_value: number;
}

export default function WarehouseClosingStockReport({ embedded }: { embedded?: boolean }) {
  const [warehouse, setWarehouse] = useState('');
  const [whType, setWhType] = useState('');
  const [group, setGroup] = useState('');
  const [origin, setOrigin] = useState('');
  // Grade quantities count only non-dispatched leathers (dispatched = 0) by default.
  const [dispatched, setDispatched] = useState('0');
  const [opts, setOpts] = useState<{ warehouses: { id: number; name: string }[]; groups: { id: number; name: string }[] }>({ warehouses: [], groups: [] });

  useEffect(() => {
    api<{ data: { warehouses: { id: number; name: string }[]; groups: { id: number; name: string }[] } }>('/reports/inventory/filters')
      .then(r => setOpts({ warehouses: r.data.warehouses || [], groups: r.data.groups || [] })).catch(() => {});
  }, []);

  const columns: Column<Row>[] = [
    { key: 'material_code', header: 'Item Code', render: r => <span className="font-mono text-blue-700">{r.material_code}</span> },
    { key: 'material_name', header: 'Item', render: r => <span className="font-medium text-gray-900">{r.material_name}</span> },
    { key: 'group_name', header: 'Item Group' },
    { key: 'warehouse_name', header: 'Warehouse' },
    { key: 'primary_uom', header: 'Primary UOM' },
    { key: 'secondary_uom', header: 'Secondary UOM', render: r => (r.secondary_uom as string) || '—' },
    { key: 'closing_qty', header: 'Closing Qty (Primary)', align: 'right', render: r => fmtQty(r.closing_qty) },
    { key: 'secondary_qty', header: 'Closing Qty (Secondary)', align: 'right', render: r => (r.secondary_qty == null ? '—' : fmtQty(r.secondary_qty as number)) },
    { key: 'a_grade_qty', header: 'A Grade Qty', align: 'right', render: r => fmtQty(r.a_grade_qty) },
    { key: 'b_grade_qty', header: 'B Grade Qty', align: 'right', render: r => fmtQty(r.b_grade_qty) },
    { key: 'c_grade_qty', header: 'C Grade Qty', align: 'right', render: r => fmtQty(r.c_grade_qty) },
    { key: 'balance_to_grading', header: 'Balance to Grading', align: 'right', render: r => <span className="font-semibold">{fmtQty(r.balance_to_grading)}</span> },
    { key: 'avg_rate', header: 'Average Rate', align: 'right', render: r => fmtNum(r.avg_rate) },
    { key: 'stock_value', header: 'Stock Value', align: 'right', render: r => <span className="font-semibold">{fmtNum(r.stock_value)}</span> },
  ];

  // Finished Goods: articles and quantities come from Daily Production.
  const isFg = whType === 'Finished Goods';
  const fgColumns: Column<Row>[] = [
    { key: 'production_date', header: 'Date', render: r => fmtDate(r.production_date as string) },
    { key: 'transaction_no', header: 'Txn No', render: r => <span className="font-mono text-blue-700">{r.transaction_no as string}</span> },
    { key: 'plan_no', header: 'Plan No' },
    { key: 'process_stage', header: 'Stage' },
    { key: 'article', header: 'Article' },
    { key: 'color', header: 'Color' },
    { key: 'uom', header: 'UOM' },
    { key: 'input_qty', header: 'Input', align: 'right', render: r => fmtQty(r.input_qty as number) },
    { key: 'output_qty', header: 'Output', align: 'right', render: r => <span className="font-semibold">{fmtQty(r.output_qty as number)}</span> },
    { key: 'rejection_qty', header: 'Rejection', align: 'right', render: r => <span className="text-red-600">{fmtQty(r.rejection_qty as number)}</span> },
    { key: 'wip_qty', header: 'WIP', align: 'right', render: r => fmtQty(r.wip_qty as number) },
  ];

  return (
    <ReportShell<Row>
      key={isFg ? 'fg' : 'rm'}
      title="Closing Stock Report"
      subtitle={isFg ? 'Finished goods articles and quantities from daily production.' : 'Closing stock with A / B / C grade quantities from inspection and the balance still to be graded.'}
      endpoint={isFg ? '/reports/production/daily-output' : '/reports/inventory/warehouse-closing-stock'}
      columns={isFg ? fgColumns : columns}
      showDate={isFg}
      embedded={embedded}
      exportFileName={isFg ? 'Warehouse_Closing_Stock_FG' : 'Warehouse_Closing_Stock'}
      extraParams={isFg ? {} : { warehouse_id: warehouse, warehouse_type: whType, group_id: group, origin, dispatched: dispatched || 'all' }}
      filterControls={
        <>
          <FilterSelect label="Warehouse Type" value={whType} onChange={setWhType} minWidth={170}
            options={[{ value: 'Raw Material', label: 'Raw Material' }, { value: 'Finished Goods', label: 'FG' }]} />
          {!isFg && <>
          <FilterSelect label="Warehouse" value={warehouse} onChange={setWarehouse} options={opts.warehouses.map(w => ({ value: String(w.id), label: w.name }))} />
          <FilterSelect label="Dispatched" value={dispatched} onChange={setDispatched} minWidth={170}
            options={[{ value: '0', label: '0 - Not dispatched' }, { value: '1', label: '1 - Dispatched' }]} />
          <FilterSelect label="Item Group" value={group} onChange={setGroup} options={opts.groups.map(g => ({ value: String(g.id), label: g.name }))} />
          <FilterSelect
            label="Origin"
            value={origin}
            onChange={setOrigin}
            options={[
              { value: '', label: 'All' },
              { value: 'local', label: 'Local' },
              { value: 'import', label: 'Import' }
            ]}
          />
          </>}
        </>
      }
      footer={isFg ? undefined : (_rows, totals) => totals && (
        <tr>
          <td className="px-4 py-3 text-sm" colSpan={13}>Total Stock Value</td>
          <td className="px-4 py-3 text-sm text-right">{fmtNum(totals.total_value)}</td>
        </tr>
      )}
    />
  );
}
