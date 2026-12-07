import { useSearchParams } from 'react-router-dom';
import ReportTabs from '../../components/reports/ReportTabs';
import WarehouseClosingStockReport from './inventory/WarehouseClosingStockReport';
import GradingReport from './inventory/GradingReport';
import PutawayReport from './inventory/PutawayReport';
import DispatchReport from './inventory/DispatchReport';

// Supports deep links: /reports/warehouse?tab=dispatch&pick_no=PL-1003
export default function WarehouseReports() {
  const [params, setParams] = useSearchParams();
  const pickNo = params.get('pick_no') || '';
  const clearPick = () => { params.delete('pick_no'); setParams(params, { replace: true }); };

  return (
    <ReportTabs
      title="Warehouse Reports"
      subtitle="RM warehouse stock with grade-wise quantities."
      initialTab={params.get('tab') || undefined}
      tabs={[
        { key: 'closing-stock', label: 'Closing Stock', render: () => <WarehouseClosingStockReport embedded /> },
        { key: 'grading', label: 'Grading Report', render: () => <GradingReport embedded /> },
        { key: 'putaway', label: 'Put-away Report', render: () => <PutawayReport embedded /> },
        { key: 'picklist', label: 'Pick List', render: () => <DispatchReport embedded mode="picklist" pickNo={pickNo} onClearPick={clearPick} /> },
        { key: 'dispatch', label: 'Dispatched', render: () => <DispatchReport embedded mode="dispatched" pickNo={pickNo} onClearPick={clearPick} /> },
      ]}
    />
  );
}

