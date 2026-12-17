import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { ArrowLeft, Plus, Trash2, Printer, Download, Send, Save, ChevronDown, Copy } from 'lucide-react';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { usePermission } from '../lib/usePermission';
import SearchableSelect from '../components/ui/SearchableSelect';
import api from '../lib/api';

interface CostItem { id?: number; machine_name: string; machine_id: number; group_id: number | null; group_name: string; uom: string; total_qty: number; cost_per_uom: number; amount: number; cost_per_piece: number; remarks: string; }

// Machine options now come from the Cost Component master (machine groups only).
interface MachineOption { id: number; name: string; uom: string; rate: number; group_id: number | null; group_name: string; }

interface MachineCostData {
  id?: number; transaction_no: string; production_plan_id: number; production_date: string; process_stage: string;
  total_amount: number; total_cost_per_piece: number; status: string; remarks: string;
  customer_name: string; order_no: string; article: string; color: string; planned_qty: number; output_qty: number;
  balance_qty: number; plan_status: string; uom: string; created_by_name: string; created_at: string; items: CostItem[];
}

export default function MachineCostForm() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const planId = searchParams.get('planId');
  const navigate = useNavigate();
  const isNew = !id || id === 'new';
  const { canWrite } = usePermission();

  const [formData, setFormData] = useState<MachineCostData>({
    transaction_no: '', production_plan_id: 0, production_date: new Date().toISOString().split('T')[0],
    process_stage: 'All', total_amount: 0, total_cost_per_piece: 0,
    status: 'Pending', remarks: '', customer_name: '', order_no: '', article: '', color: '',
    planned_qty: 0, output_qty: 0, balance_qty: 0, plan_status: '', uom: 'Pcs',
    created_by_name: '', created_at: '', items: [],
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showPostConfirm, setShowPostConfirm] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [machines, setMachines] = useState<MachineOption[]>([]);
  const [processStages, setProcessStages] = useState<{ id: number; name: string }[]>([]);
  // Stages of the production plan behind this order, so cost can be entered per
  // stage. Each carries its own planned/output qty and any existing cost entry.
  const [stageList, setStageList] = useState<{ process_stage: string; planned_qty: number; output_qty: number; machine_cost_id: number | null; transaction_no: string | null; cost_status: string | null }[]>([]);
  const [focusedNewLine, setFocusedNewLine] = useState<number | null>(null);
  const isPosted = formData.status === 'Posted';
  // Cost cannot be entered without output quantity.
  const [costedDates, setCostedDates] = useState<string[]>([]);
  const [dayOutput, setDayOutput] = useState(0);
  const outputZero = dayOutput <= 0;
  const dateTaken = costedDates.includes(formData.production_date);

  const handleDateChange = (value: string) => {
    if (costedDates.includes(value)) { toast.error('Machine cost is already done for this date'); return; }
    setFormData(prev => ({ ...prev, production_date: value }));
  };

  // Machine Name options come from the Cost Component master, restricted to the
  // machine groups (Wet End Machines / Finishing Machines).
  const loadMachines = useCallback(() => {
    return api<{ data: any[] }>('/cost-components/dropdown/machines')
      .then(res => setMachines((res.data || []).map((c: any) => ({
        id: c.id,
        name: c.name,
        uom: c.uom_name || '',
        rate: Number(c.cost_per_uom || 0),
        group_id: c.group_id ?? null,
        group_name: c.group_name || '',
      }))))
      .catch(() => {});
  }, []);

  useEffect(() => { loadMachines(); }, [loadMachines]);

  // Fetch process stages for the Process Stage dropdown
  useEffect(() => {
    api<{ data: { id: number; name: string }[] }>('/process-stages/dropdown')
      .then(res => setProcessStages(res.data || []))
      .catch(() => {});
  }, []);

  // Load the plan's stages (per-stage planned/output qty + existing cost entry)
  // so the Process Stage dropdown can switch between stages and cost each one.
  const loadStages = useCallback((orderId: number) => {
    if (!orderId) return;
    api<{ data: typeof stageList }>(`/machine-costs/order/${orderId}/stages`)
      .then(res => setStageList(res.data || []))
      .catch(() => setStageList([]));
  }, []);
  useEffect(() => {
    if (formData.production_plan_id) loadStages(formData.production_plan_id);
  }, [formData.production_plan_id, loadStages]);

  // Switch the form to a different stage of the same order. If a cost entry
  // already exists for that stage we open it; otherwise we start a fresh entry
  // for the stage (its own planned/output qty), keeping the same order id.
  const handleStageChange = (stageName: string) => {
    const stage = stageList.find(s => s.process_stage === stageName);
    const plannedQty = Number(stage?.planned_qty) || 0;
    const outputQty = plannedQty > 0 ? (Number(stage?.output_qty) || 0) : 0;
    setFormData(prev => ({
      ...prev,
      process_stage: stageName,
      planned_qty: plannedQty,
      output_qty: outputQty,
      balance_qty: Math.max(0, plannedQty - outputQty),
      items: [],
      total_amount: 0,
      total_cost_per_piece: 0,
    }));
  };

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        if (!isNew && id) {
          const res = await api<{ data: MachineCostData }>(`/machine-costs/${id}`);
          const data = res.data;
          // Normalize production_date: strip time portion so <input type="date"> renders correctly
          if (data.production_date) {
            data.production_date = data.production_date.toString().split('T')[0];
          }
          setFormData(data);
        } else if (planId) {
          const [planRes, noRes] = await Promise.all([
            api<{ data: any }>(`/production-status/orders/${planId}`),
            api<{ data: { transaction_no: string } }>('/machine-costs/next-no'),
          ]);
          const plan = planRes.data;
          // Planned qty comes from the plan's stage planned_qty (not issued_qty).
          const plannedQty = Number(plan.planned_qty ?? plan.issued_qty) || 0;
          setFormData(prev => ({ ...prev, production_plan_id: Number(planId), transaction_no: noRes.data.transaction_no,
            customer_name: plan.customer_name || '', order_no: plan.order_no || '',
            article: plan.article || '', color: plan.color || '', planned_qty: plannedQty,
            output_qty: plan.completed_qty || 0,
            balance_qty: Math.max(0, plannedQty - (plan.completed_qty || 0)),
            plan_status: plan.status || '', process_stage: plan.process_stage || 'All', uom: plan.uom || 'Pcs',
          }));
        }
      } catch { toast.error('Failed to load data'); } finally { setLoading(false); }
    };
    loadData();
  }, [id, isNew, planId]);

  // Back-fill machine_id on existing items (items loaded from DB only have the
  // string name, not the FK id). This must react to BOTH machines and the items
  // loading, since the order of the two async loads is not guaranteed.
  useEffect(() => {
    if (!machines.length || !formData.items.length) return;
    setFormData(prev => {
      let changed = false;
      const items = prev.items.map(item => {
        const match = machines.find(m => m.id === item.machine_id || m.name === item.machine_name);
        if (match) {
          const next = {
            ...item,
            machine_id: match.id,
            group_id: item.group_id ?? match.group_id,
            group_name: item.group_name || match.group_name || '',
            uom: match.uom || item.uom,
            cost_per_uom: match.rate || 0,
          };
          if (next.machine_id !== item.machine_id || next.group_id !== item.group_id || next.group_name !== item.group_name || next.uom !== item.uom || next.cost_per_uom !== item.cost_per_uom) changed = true;
          return next;
        }
        return item;
      });
      return changed ? { ...prev, items } : prev;
    });
  }, [machines, formData.items]);

  // Fetch output from Daily Production (total, not date-specific)
  useEffect(() => {
    if (!formData.production_plan_id) return;
    api<{ data: any }>(`/production-status/orders/${formData.production_plan_id}`)
      .then((res) => {
        const d = res.data;
        if (d) {
          setFormData(prev => {
            // Without a planned qty for the stage, output must not drive costing.
            const plannedQty = Number(prev.planned_qty) || 0;
            const outputQty = plannedQty > 0 ? Number(d.completed_qty || 0) : 0;
            return {
              ...prev,
              output_qty: outputQty,
              balance_qty: Math.max(0, plannedQty - outputQty),
            };
          });
        }
      })
      .catch(() => {});
  }, [formData.production_plan_id]);

  // Dates already costed for this order + stage (other entries), blocked in the date picker.
  useEffect(() => {
    if (!formData.production_plan_id) return;
    const q = new URLSearchParams();
    if (formData.process_stage) q.set('process_stage', formData.process_stage);
    if (!isNew && id) q.set('exclude_id', String(id));
    api<{ data: string[] }>(`/machine-costs/order/${formData.production_plan_id}/costed-dates?${q}`)
      .then(res => setCostedDates(res.data || []))
      .catch(() => setCostedDates([]));
  }, [formData.production_plan_id, formData.process_stage, id, isNew]);

  // Output produced on the selected date (Daily Production).
  useEffect(() => {
    if (!formData.production_plan_id || !formData.production_date) { setDayOutput(0); return; }
    const q = new URLSearchParams({ date: formData.production_date });
    if (formData.process_stage) q.set('process_stage', formData.process_stage);
    api<{ data: { output_qty: number } }>(`/machine-costs/order/${formData.production_plan_id}/day-output?${q}`)
      .then(res => setDayOutput(Number(res.data?.output_qty) || 0))
      .catch(() => setDayOutput(0));
  }, [formData.production_plan_id, formData.process_stage, formData.production_date]);

  // Total cost = Cost/UOM x today's output (not editable).
  const isPieceUom = (u: string) => /^(pc|pcs|piece|pieces)$/i.test((u || '').trim());
  // Piece UOM rows take today's output as Total Qty (locked); other UOMs use the user-entered qty.
  const priceItems = (items: CostItem[], qty: number): CostItem[] =>
    items.map(i => {
      const rate = Number(i.cost_per_uom) || 0;
      const totalQty = isPieceUom(i.uom) ? qty : (Number(i.total_qty) || 0);
      const amount = Number((rate * totalQty).toFixed(2));
      return { ...i, total_qty: totalQty, amount, cost_per_piece: qty > 0 ? Number((amount / qty).toFixed(2)) : 0 };
    });

  const recalculate = useCallback((items: CostItem[]) => {
    setFormData(prev => {
      const priced = isPosted ? items : priceItems(items, dayOutput);
      const totalAmount = priced.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
      const totalCostPerPiece = dayOutput > 0 ? Number((totalAmount / dayOutput).toFixed(2)) : 0;
      return { ...prev, items: priced, total_amount: totalAmount, total_cost_per_piece: totalCostPerPiece };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayOutput, isPosted]);

  // Re-price rows whenever today's output or the rates change.
  useEffect(() => {
    if (isPosted || !formData.items.length) return;
    const priced = priceItems(formData.items, dayOutput);
    if (priced.some((p, k) => p.amount !== formData.items[k].amount || p.total_qty !== formData.items[k].total_qty || p.cost_per_piece !== formData.items[k].cost_per_piece)) recalculate(formData.items);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayOutput, formData.items, isPosted]);

  const focusGridField = (index: number, field: 'machine' | 'amount' | 'remarks') => {
    requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(`[data-grid-field="machine-cost-${index}-${field}"]`);
      target?.focus({ preventScroll: true });
      target?.closest('tr')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const addLine = (focusNewLine = false) => {
    recalculate([...formData.items, { machine_name: '', machine_id: 0, group_id: null, group_name: '', uom: '', total_qty: 0, cost_per_uom: 0, amount: 0, cost_per_piece: 0, remarks: '' }]);
    if (focusNewLine) setFocusedNewLine(formData.items.length);
  };
  const removeLine = (index: number) => recalculate(formData.items.filter((_, i) => i !== index));

  const updateLine = (index: number, field: keyof CostItem, value: string | number) => {
    const items = [...formData.items];
    items[index] = { ...items[index], [field]: value };

    // When machine (cost component) changes, auto-populate name, GROUP, UOM and Cost/UOM.
    if (field === 'machine_id') {
      const machine = machines.find(m => m.id === Number(value));
      if (machine) {
        items[index].machine_name = machine.name;
        items[index].group_id = machine.group_id;
        items[index].group_name = machine.group_name || '';
        items[index].uom = machine.uom || '';
        items[index].cost_per_uom = machine.rate || 0;
      }
    }

    recalculate(items);
    if (field === 'machine_id' && value) focusGridField(index, 'remarks');
  };

  const handleGridKeyDown = (event: React.KeyboardEvent<HTMLInputElement>, index: number, field: 'amount' | 'remarks') => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (field === 'amount') focusGridField(index, 'remarks');
    else addLine(true);
  };

  useEffect(() => {
    if (focusedNewLine === null) return;
    focusGridField(focusedNewLine, 'machine');
    setFocusedNewLine(null);
  }, [focusedNewLine, formData.items]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (isPosted || outputZero || !canWrite || !(event.ctrlKey || event.metaKey) || event.key !== 'Enter') return;
      event.preventDefault();
      addLine(true);
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [isPosted, outputZero, canWrite, formData.items]);

  const importPreviousCost = async () => {
    if (!formData.article) { toast.error('No article on this order'); return; }
    try {
      const params = new URLSearchParams();
      params.set('article', formData.article);
      if (formData.process_stage && formData.process_stage !== 'All') params.set('process_stage', formData.process_stage);
      if (id && !isNew) params.set('exclude_id', String(id));
      const res = await api<{ data: { items: any[]; source_transaction_no: string } }>(`/machine-costs/previous-cost?${params}`);
      const divideBy = Number(formData.output_qty) || 0;
      const imported: CostItem[] = (res.data.items || []).map((it: any) => {
        const matched = machines.find(m => m.name === it.machine_name);
        const totalQty = Number(it.total_qty) || 0;
        const costPerUom = Number(it.cost_per_uom) || (matched?.rate || 0);
        const amount = Number(it.amount) || 0;
        return {
          machine_name: it.machine_name || '',
          machine_id: matched?.id || 0,
          group_id: it.group_id ?? matched?.group_id ?? null,
          group_name: it.group_name || matched?.group_name || '',
          uom: it.uom || matched?.uom || '',
          total_qty: totalQty,
          cost_per_uom: costPerUom,
          amount,
          cost_per_piece: divideBy > 0 ? Number((amount / divideBy).toFixed(2)) : 0,
          remarks: it.remarks || '',
        };
      });
      if (!imported.length) { toast.info('Previous cost had no lines'); return; }
      recalculate(imported);
      toast.success(`Imported from ${res.data.source_transaction_no}`);
    } catch (err) { toast.error((err as Error).message || 'No previous cost found'); }
  };

  const handleSave = async () => {
    if (!formData.production_plan_id) { toast.error('No production plan linked'); return; }
    if (outputZero) { toast.error('Cost cannot be updated without output quantity'); return; }
    if (dateTaken) { toast.error('Machine cost is already done for this date'); return; }
    const validItems = formData.items.filter(i => i.machine_id);
    if (validItems.length === 0) { toast.error('Add at least one machine'); return; }
    setSaving(true);
    try {
      const payload = { production_plan_id: formData.production_plan_id, production_date: formData.production_date,
        process_stage: formData.process_stage, production_qty: dayOutput, output_qty: dayOutput, remarks: formData.remarks,
        items: validItems.map(i => ({ machine_name: i.machine_name, machine_id: i.machine_id, group_id: i.group_id, group_name: i.group_name, uom: i.uom, total_qty: i.total_qty, cost_per_uom: i.cost_per_uom, amount: i.amount, cost_per_piece: i.cost_per_piece, remarks: i.remarks })),
      };
      if (isNew) {
        const res = await api<{ data: any; message: string }>('/machine-costs', { method: 'POST', body: JSON.stringify(payload) });
        toast.success(res.message);
      } else {
        const res = await api<{ data: any; message: string }>(`/machine-costs/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
        toast.success(res.message);
      }
      navigate('/machine-cost', { replace: true });
    } catch (err) { toast.error((err as Error).message || 'Save failed'); } finally { setSaving(false); }
  };

  const handlePost = async () => {
    setShowPostConfirm(false);
    try {
      const res = await api<{ message: string }>(`/machine-costs/${id}/post`, { method: 'POST', body: '{}' });
      toast.success(res.message);
      navigate('/machine-cost', { replace: true });
    } catch (err) { toast.error((err as Error).message || 'Post failed'); }
  };

  const formatCurrency = (n: number) => new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n || 0);
  const formatDate = (d: string) => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
  const formatDateTime = (d: string) => d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) : '—';

  if (loading) return <div className="p-4 md:p-6 max-w-[1200px] mx-auto"><div className="animate-pulse space-y-4"><div className="h-8 bg-gray-200 rounded w-48" /><div className="h-44 bg-gray-100 rounded-xl" /><div className="h-64 bg-gray-100 rounded-xl" /></div></div>;

  return (
    <div className="p-4 md:p-6 max-w-[1200px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/machine-cost')} className="p-2 rounded-lg hover:bg-gray-100 transition-colors shrink-0"><ArrowLeft size={20} className="text-gray-600" /></button>
          <div><h1 className="text-xl md:text-2xl font-bold text-gray-900">Machine Cost</h1><p className="text-xs md:text-sm text-gray-500">Capture machine cost components per Pc for the selected order.</p></div>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button onClick={() => window.print()} className="flex items-center gap-1.5 px-3 py-2 text-xs md:text-sm font-medium text-gray-700 border border-gray-200 rounded-lg hover:bg-gray-50 shadow-sm"><Printer size={14} /> <span className="hidden sm:inline">Print</span></button>
          <div className="relative">
            <button onClick={() => setShowExportMenu(!showExportMenu)} className="flex items-center gap-1.5 px-3 py-2 text-xs md:text-sm font-medium text-gray-700 border border-gray-200 rounded-lg hover:bg-gray-50 shadow-sm"><Download size={14} /> <span className="hidden sm:inline">Export</span> <ChevronDown size={12} /></button>
            {showExportMenu && <div className="absolute right-0 mt-1 w-36 bg-white border border-gray-200 rounded-lg shadow-lg z-10 py-1"><button onClick={() => setShowExportMenu(false)} className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50">Export as PDF</button><button onClick={() => setShowExportMenu(false)} className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50">Export as Excel</button></div>}
          </div>
          {!isPosted && canWrite && !isNew && <button onClick={() => setShowPostConfirm(true)} className="flex items-center gap-1.5 px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 shadow-sm shadow-blue-600/20"><Send size={14} /> Post</button>}
        </div>
      </div>

      {/* Header Info */}
      <div className="bg-white border border-gray-200 rounded-xl p-4 md:p-5 mb-5 shadow-sm">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-4 md:gap-x-6 gap-y-3 md:gap-y-4 mb-4 pb-4 border-b border-gray-100">
          <div><label className="text-[10px] md:text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-1">Planned Date</label><input type="date" value={formData.production_date} disabled className="w-full px-2 py-1.5 text-xs md:text-sm border border-gray-200 rounded-lg bg-gray-100 text-gray-500 cursor-not-allowed" /></div>
          <div><label className="text-[10px] md:text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-1">Transaction No.</label><p className="text-xs md:text-sm font-bold text-gray-900 bg-gray-50 px-2 py-1.5 rounded-lg border border-gray-100 truncate">{formData.transaction_no || 'Auto'}</p></div>
          <div><label className="text-[10px] md:text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-1">Plan No.</label><p className="text-xs md:text-sm font-mono font-medium text-blue-700 truncate">{formData.order_no || '—'}</p></div>
          <div><label className="text-[10px] md:text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-1">Customer</label><p className="text-xs md:text-sm font-medium text-gray-900 truncate">{formData.customer_name || '—'}</p></div>
          <div><label className="text-[10px] md:text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-1">Article</label><p className="text-xs md:text-sm text-gray-900 truncate">{formData.article || '—'}</p></div>
          <div><label className="text-[10px] md:text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-1">Color</label><p className="text-xs md:text-sm text-gray-900">{formData.color || '—'}</p></div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-4 md:gap-x-6 gap-y-3">
          <div><label className="text-[10px] md:text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-1">Planned Qty</label><p className="text-sm md:text-base font-bold text-gray-900 tabular-nums">{new Intl.NumberFormat('en-IN').format(formData.planned_qty)}</p></div>
          <div><label className="text-[10px] md:text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-1">As on Output</label><p className="text-sm md:text-base font-bold text-gray-900 tabular-nums">{(Number(formData.planned_qty) || 0) <= 0 ? '—' : new Intl.NumberFormat('en-IN').format(formData.output_qty || 0)}</p></div>
          <div><label className="text-[10px] md:text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-1">Today's Output</label><p className="text-sm md:text-base font-bold text-blue-700 tabular-nums">{new Intl.NumberFormat('en-IN').format(dayOutput)}</p></div>
          <div><label className="text-[10px] md:text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-1">Balance Qty</label><p className={`text-sm md:text-base font-bold tabular-nums ${formData.balance_qty > 0 ? 'text-amber-700' : 'text-gray-900'}`}>{new Intl.NumberFormat('en-IN').format(Math.max(0, formData.planned_qty - formData.output_qty))}</p></div>
          <div><label className="text-[10px] md:text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-1">Current Date</label>{isPosted ? <span className="text-xs md:text-sm font-medium text-gray-900">{formatDate(formData.production_date)}</span> : <input type="date" value={formData.production_date} onChange={e => handleDateChange(e.target.value)} className={`w-full px-2 py-1.5 text-xs md:text-sm border rounded-lg bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500 ${dateTaken ? 'border-red-400' : 'border-gray-200'}`} />}{!isPosted && dateTaken && <p className="text-[10px] text-red-600 mt-1">Cost already done for this date. Pick another date.</p>}</div>
          <div><label className="text-[10px] md:text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-1">Process Stage</label>{isPosted ? <p className="text-xs md:text-sm font-medium text-gray-900">{formData.process_stage}</p> : <select value={formData.process_stage} onChange={e => handleStageChange(e.target.value)} className="w-full px-2 py-1.5 text-xs md:text-sm border border-gray-200 rounded-lg bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500">{stageList.length === 0 && <option value={formData.process_stage}>{formData.process_stage || 'All'}</option>}{formData.process_stage && !stageList.some(s => s.process_stage === formData.process_stage) && <option value={formData.process_stage}>{formData.process_stage}</option>}{stageList.map(s => <option key={s.process_stage} value={s.process_stage}>{s.process_stage}{s.machine_cost_id ? ' ✓' : ''}</option>)}</select>}{!isPosted && stageList.length > 0 && <p className="text-[10px] text-gray-400 mt-1">Switch stage to cost it separately · ✓ already costed on some date</p>}</div>
        </div>
      </div>

      {/* Machine Cost Table */}
      <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
        <div className="sticky top-0 z-20 flex items-center justify-between px-4 md:px-5 py-3 md:py-4 border-b border-gray-200 bg-gray-50/95 backdrop-blur">
          <div><h2 className="text-sm md:text-base font-bold text-gray-900">Machine Cost (Per Pc)</h2><p className="hidden lg:block text-[11px] text-gray-500 mt-0.5">Enter moves forward · Enter on remarks adds a line · Ctrl + Enter adds a line</p></div>
          {!isPosted && canWrite && <div className="flex items-center gap-2">
            <button onClick={importPreviousCost} disabled={outputZero} title={outputZero ? 'Cost cannot be updated without output quantity' : 'Import lines from the most recent cost for this article'} className="flex items-center gap-1.5 px-3 py-1.5 md:py-2 text-xs md:text-sm font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-50 disabled:cursor-not-allowed"><Copy size={14} /> Import from Previous Cost</button>
            <button onClick={() => addLine(true)} disabled={outputZero} title={outputZero ? 'Cost cannot be updated without output quantity' : ''} className="flex items-center gap-1.5 px-3 py-1.5 md:py-2 text-xs md:text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"><Plus size={14} /> Add Line</button>
          </div>}
        </div>
        {!isPosted && outputZero && (
          <div className="px-4 md:px-5 py-2.5 bg-amber-50 border-b border-amber-200 text-xs font-medium text-amber-700">
            Cost cannot be updated without output quantity.
          </div>
        )}

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto" onFocusCapture={(event) => event.target.closest('tr')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })}>
          <table className="w-full">
            <thead><tr className="bg-gray-50 border-b border-gray-200">
              <th className="px-4 py-3 text-left text-xs font-bold text-gray-500 uppercase w-10">#</th>
              <th className="px-4 py-3 text-left text-xs font-bold text-gray-500 uppercase min-w-[180px]">Group</th>
              <th className="px-4 py-3 text-left text-xs font-bold text-gray-500 uppercase min-w-[200px]">Machine Name</th>
              <th className="px-4 py-3 text-left text-xs font-bold text-gray-500 uppercase w-32">UOM</th>
              <th className="px-4 py-3 text-right text-xs font-bold text-gray-500 uppercase w-32">Total Qty</th>
              <th className="px-4 py-3 text-right text-xs font-bold text-gray-500 uppercase w-32">Total Qty</th>
              <th className="px-4 py-3 text-right text-xs font-bold text-gray-500 uppercase w-32">Total Cost (INR)</th>
              <th className="px-4 py-3 text-right text-xs font-bold text-gray-500 uppercase w-36">Cost / UOM</th>
              <th className="px-4 py-3 text-left text-xs font-bold text-gray-500 uppercase min-w-[180px]">Remarks</th>
              {!isPosted && canWrite && <th className="px-4 py-3 text-center text-xs font-bold text-gray-500 uppercase w-16">Action</th>}
            </tr></thead>
            <tbody className="divide-y divide-gray-100">
              {formData.items.length === 0 ? (
                <tr><td colSpan={isPosted ? 8 : 9} className="px-4 py-12 text-center"><div className="text-gray-400"><Plus size={32} className="mx-auto mb-2 opacity-40" /><p className="text-sm font-medium">No machines added</p><p className="text-xs mt-0.5">Click "+ Add Line" to start.</p></div></td></tr>
              ) : formData.items.map((item, idx) => (
                <tr key={idx} className={`transition-colors ${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50/40'} hover:bg-blue-50/30 focus-within:bg-blue-50/60`}>
                  <td className="px-4 py-3 text-sm font-medium text-gray-400">{idx + 1}</td>
                  <td className="px-4 py-3"><span className="text-sm text-gray-700">{item.group_name || '—'}</span></td>
                  <td className="px-4 py-3">{isPosted ? <span className="text-sm font-medium text-gray-900">{item.machine_name}</span> : <SearchableSelect options={[{ value: '', label: 'Select Machine' }, ...machines.map(m => ({ value: String(m.id), label: m.name }))]} value={item.machine_id ? String(item.machine_id) : ''} onChange={val => updateLine(idx, 'machine_id', Number(val))} placeholder="Search machine..." disabled={outputZero} addNewPath="/cost-components/new" addNewLabel="Add Cost Component" onRefresh={loadMachines} autoFocus={focusedNewLine === idx} dataGridField={`machine-cost-${idx}-machine`} />}</td>
                  <td className="px-4 py-3"><span className="text-sm text-gray-700 bg-gray-50 px-2 py-1.5 rounded border border-gray-100 inline-block">{item.uom || '—'}</span></td>
                  <td className="px-4 py-3">{isPosted || isPieceUom(item.uom) || !item.machine_id ? <span className="text-sm text-gray-700 block text-right tabular-nums bg-gray-50 px-2 py-1.5 rounded border border-gray-100">{new Intl.NumberFormat('en-IN').format(Number(item.total_qty) || 0)}</span> : <input type="number" min="0" step="any" value={item.total_qty || ''} onChange={e => updateLine(idx, 'total_qty', Number(e.target.value))} className="w-full px-2.5 py-2 text-sm text-right border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white" />}</td>
                  <td className="px-4 py-3">{isPosted || isPieceUom(item.uom) || !item.machine_id ? <span className="text-sm text-gray-700 block text-right tabular-nums bg-gray-50 px-2 py-1.5 rounded border border-gray-100">{new Intl.NumberFormat('en-IN').format(Number(item.total_qty) || 0)}</span> : <input type="number" min="0" step="any" value={item.total_qty || ''} onChange={e => updateLine(idx, 'total_qty', Number(e.target.value))} className="w-full px-2.5 py-2 text-sm text-right border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white" />}</td>
                  <td className="px-4 py-3"><span className="text-sm font-semibold text-gray-900 block text-right tabular-nums">{formatCurrency(item.amount)}</span></td>
                  <td className="px-4 py-3"><span className="text-sm font-medium text-gray-700 block text-right tabular-nums">{formatCurrency(item.cost_per_uom)}</span></td>
                  <td className="px-4 py-3">{isPosted ? <span className="text-sm text-gray-600">{item.remarks || '—'}</span> : <input data-grid-field={`machine-cost-${idx}-remarks`} type="text" value={item.remarks} onChange={e => updateLine(idx, 'remarks', e.target.value)} onKeyDown={e => handleGridKeyDown(e, idx, 'remarks')} placeholder="Optional" className="w-full px-2.5 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white" />}</td>
                  {!isPosted && canWrite && <td className="px-4 py-3 text-center"><button onClick={() => removeLine(idx)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg"><Trash2 size={15} /></button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Card View */}
        <div className="md:hidden">
          {formData.items.length === 0 ? (
            <div className="px-4 py-10 text-center text-gray-400"><Plus size={28} className="mx-auto mb-2 opacity-40" /><p className="text-sm font-medium">No machines added</p></div>
          ) : (
            <div className="divide-y divide-gray-100">
              {formData.items.map((item, idx) => (
                <div key={idx} className="p-4">
                  <div className="flex items-start justify-between mb-3">
                    <span className="text-xs font-bold text-gray-400 bg-gray-100 w-6 h-6 rounded-full flex items-center justify-center">{idx + 1}</span>
                    {!isPosted && canWrite && <button onClick={() => removeLine(idx)} className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"><Trash2 size={14} /></button>}
                  </div>
                  <div className="space-y-3">
                    <div><label className="text-[10px] font-semibold text-gray-400 uppercase block mb-1">Group</label><p className="text-sm text-gray-700">{item.group_name || '—'}</p></div>
                    <div><label className="text-[10px] font-semibold text-gray-400 uppercase block mb-1">Machine Name</label>{isPosted ? <p className="text-sm font-medium text-gray-900">{item.machine_name}</p> : <SearchableSelect options={[{ value: '', label: 'Select Machine' }, ...machines.map(m => ({ value: String(m.id), label: m.name }))]} value={item.machine_id ? String(item.machine_id) : ''} onChange={val => updateLine(idx, 'machine_id', Number(val))} placeholder="Search machine..." disabled={outputZero} addNewPath="/cost-components/new" addNewLabel="Add Cost Component" onRefresh={loadMachines} />}</div>
                    <div className="grid grid-cols-2 gap-3">
                      <div><label className="text-[10px] font-semibold text-gray-400 uppercase block mb-1">UOM</label><p className="text-sm text-gray-700 bg-gray-50 px-2 py-1.5 rounded border border-gray-100">{item.uom || '—'}</p></div>
                      <div><label className="text-[10px] font-semibold text-gray-400 uppercase block mb-1">Total Qty</label>{isPosted || isPieceUom(item.uom) || !item.machine_id ? <p className="text-sm text-gray-700 bg-gray-50 px-2 py-1.5 rounded border border-gray-100 tabular-nums">{new Intl.NumberFormat('en-IN').format(Number(item.total_qty) || 0)}</p> : <input type="number" min="0" step="any" value={item.total_qty || ''} onChange={e => updateLine(idx, 'total_qty', Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white" />}</div>
                      <div><label className="text-[10px] font-semibold text-gray-400 uppercase block mb-1">Total Qty</label>{isPosted || isPieceUom(item.uom) || !item.machine_id ? <p className="text-sm text-gray-700 bg-gray-50 px-2 py-1.5 rounded border border-gray-100 tabular-nums">{new Intl.NumberFormat('en-IN').format(Number(item.total_qty) || 0)}</p> : <input type="number" min="0" step="any" value={item.total_qty || ''} onChange={e => updateLine(idx, 'total_qty', Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white" />}</div>
                      <div><label className="text-[10px] font-semibold text-gray-400 uppercase block mb-1">Total Cost (INR)</label><p className="text-sm font-semibold text-gray-900 tabular-nums">{formatCurrency(item.amount)}</p></div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div><label className="text-[10px] font-semibold text-gray-400 uppercase block mb-1">Cost / UOM</label><p className="text-sm font-medium text-gray-700 tabular-nums">{formatCurrency(item.cost_per_uom)}</p></div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div><label className="text-[10px] font-semibold text-gray-400 uppercase block mb-1">Remarks</label>{isPosted ? <p className="text-sm text-gray-600">{item.remarks || '—'}</p> : <input type="text" value={item.remarks} onChange={e => updateLine(idx, 'remarks', e.target.value)} placeholder="Optional" className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white" />}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Cost Summary */}
        {formData.items.length > 0 && (
          <div className="border-t-2 border-gray-200 bg-gradient-to-r from-gray-50 to-white px-4 md:px-5 py-4 md:py-5">
            <h3 className="text-sm font-bold text-gray-900 mb-3 md:mb-4">Cost Summary</h3>
            <div className="grid grid-cols-2 gap-3 md:gap-4">
              <div className="bg-white border border-gray-200 rounded-lg p-3"><p className="text-[10px] md:text-[11px] font-semibold text-gray-400 uppercase mb-1">Total Amount (INR)</p><p className="text-base md:text-xl font-bold text-gray-900 tabular-nums">{formatCurrency(formData.total_amount)}</p></div>
              <div className="bg-emerald-50 border-2 border-emerald-300 rounded-lg p-3"><p className="text-[10px] md:text-[11px] font-semibold text-emerald-600 uppercase mb-1">Total Machine Cost / UOM (INR)</p><p className="text-lg md:text-2xl font-bold text-emerald-700 tabular-nums">{formatCurrency(formData.total_cost_per_piece)}</p></div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between px-4 md:px-5 py-3 border-t border-gray-200 bg-gray-50/50 text-[10px] md:text-[11px] text-gray-400 gap-1">
          <p>Note: All costs are standard rates. Actual cost may vary based on production performance.</p>
          <div className="flex gap-4">
            {formData.created_by_name && <span>By: <span className="text-gray-600 font-medium">{formData.created_by_name}</span></span>}
            {formData.created_at && <span>On: <span className="text-gray-600 font-medium">{formatDateTime(formData.created_at)}</span></span>}
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center justify-between mt-5">
        <button onClick={() => navigate('/machine-cost')} className="px-4 py-2.5 text-sm font-medium text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
        {!isPosted && canWrite && (() => {
          const hasMachine = formData.items.some(i => i.machine_id);
          const disabled = saving || outputZero || !hasMachine;
          const title = outputZero ? 'Cost cannot be updated without output quantity' : !hasMachine ? 'Add at least one machine before saving' : '';
          return <button onClick={handleSave} disabled={disabled} title={title} className="flex items-center gap-2 px-5 md:px-6 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm shadow-blue-600/20"><Save size={15} />{saving ? 'Saving...' : 'Save & Return'}</button>;
        })()}
      </div>

      <ConfirmDialog open={showPostConfirm} title="Post Machine Cost" message="Once posted, this entry cannot be edited. Are you sure?" confirmLabel="Post" onConfirm={handlePost} onCancel={() => setShowPostConfirm(false)} />
    </div>
  );
}
