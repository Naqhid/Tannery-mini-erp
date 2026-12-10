import pool from '../../config/db.js';

// ─── Stock Summary ───────────────────────────────────────────────────────────
// Stock summary with opening/receipt/issue/transfer/outbound/closing qty and value
// Data source: chemical material master + stock ledger table
export async function stockSummary({ warehouse_id, group_id, as_on_date, search, page = 1, limit = 10, sortBy, sortOrder }) {
  // Period = the current month (or the month of as_on_date if given).
  //  - Opening  = running balance of everything BEFORE the 1st of that month.
  //  - Movements = receipts/issues/transfers/outbound WITHIN the month, up to
  //                the as-on date (defaults to today).
  //  - Closing  = opening + receipt - issue - transfer - outbound.
  const periodEnd = as_on_date ? new Date(as_on_date) : new Date();
  const toISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const periodStart = new Date(periodEnd.getFullYear(), periodEnd.getMonth(), 1);
  const startStr = toISO(periodStart);   // first day of the month
  const endStr = toISO(periodEnd);       // as-on date (inclusive)

  // Warehouse scope (shared by opening and movement joins).
  const whClause = warehouse_id ? ' AND sl.warehouse_id = ?' : '';

  // Column-list builder: opening is pre-period balance; movements are in-period.
  const metricCols = `
    COALESCE(SUM(CASE WHEN sl.transaction_date < ? THEN sl.in_qty - sl.out_qty ELSE 0 END), 0) AS opening_qty,
    COALESCE(SUM(CASE WHEN sl.transaction_date < ? THEN sl.amount ELSE 0 END), 0) AS opening_value,
    COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type IN ('Receipt', 'Material Receipt', 'Purchase Receipt') THEN sl.in_qty ELSE 0 END), 0) AS receipt_qty,
    COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type IN ('Receipt', 'Material Receipt', 'Purchase Receipt') THEN sl.amount ELSE 0 END), 0) AS receipt_value,
    COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type IN ('Issue', 'Material Issue') THEN sl.out_qty ELSE 0 END), 0) AS issue_qty,
    COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type IN ('Issue', 'Material Issue') THEN sl.amount ELSE 0 END), 0) AS issue_value,
    COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type IN ('Transfer Out', 'Stock Transfer') THEN sl.out_qty ELSE 0 END), 0) AS transfer_qty,
    COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type IN ('Transfer Out', 'Stock Transfer') THEN sl.amount ELSE 0 END), 0) AS transfer_value,
    COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type = 'Outbound Delivery' THEN sl.out_qty ELSE 0 END), 0) AS outbound_qty,
    COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type = 'Outbound Delivery' THEN sl.amount ELSE 0 END), 0) AS outbound_value,
    COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type = 'Stock Adjustment' THEN sl.in_qty - sl.out_qty ELSE 0 END), 0) AS adjustment_qty,
    COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type = 'Stock Adjustment' THEN (CASE WHEN sl.in_qty > 0 THEN sl.amount ELSE -sl.amount END) ELSE 0 END), 0) AS adjustment_value`;

  // Params that fill the metric CASE expressions, in order.
  const metricParams = [
    startStr,                 // opening_qty  (< start)
    startStr,                 // opening_value(< start)
    startStr, endStr,         // receipt_qty
    startStr, endStr,         // receipt_value
    startStr, endStr,         // issue_qty
    startStr, endStr,         // issue_value
    startStr, endStr,         // transfer_qty
    startStr, endStr,         // transfer_value
    startStr, endStr,         // outbound_qty
    startStr, endStr,         // outbound_value
    startStr, endStr,         // adjustment_qty
    startStr, endStr,         // adjustment_value
  ];

  // Params for ONE closing block (qty or value): 1 opening boundary + 5
  // movement ranges (receipt, issue, transfer, outbound, adjustment).
  // closing_qty and closing_value share the identical shape, so used twice.
  const closingBlockParams = [
    startStr,                 // opening (< start)
    startStr, endStr,         // receipt
    startStr, endStr,         // issue
    startStr, endStr,         // transfer
    startStr, endStr,         // outbound
    startStr, endStr,         // adjustment
  ];
  const closingParams = [...closingBlockParams, ...closingBlockParams]; // qty + value

  // WHERE for the materials master (drives which items are listed).
  let where = "m.status = 'Active'";
  const whereParams = [];
  if (group_id) { where += ' AND m.group_id = ?'; whereParams.push(group_id); }
  if (search) {
    where += ' AND (m.name LIKE ? OR m.code LIKE ?)';
    const t = `%${search}%`; whereParams.push(t, t);
  }

  // The join carries the warehouse filter; metrics then slice by date.
  const slJoin = `LEFT JOIN stock_ledger sl ON sl.material_id = m.id${whClause}`;
  const joinParams = warehouse_id ? [warehouse_id] : [];

  const sortMap = {
    material_code: 'm.code',
    material_name: 'm.name',
    group_name: 'g.name',
    uom: 'm.uom',
    opening_qty: 'opening_qty',
    receipt_qty: 'receipt_qty',
    issue_qty: 'issue_qty',
    transfer_qty: 'transfer_qty',
    outbound_qty: 'outbound_qty',
    closing_qty: 'closing_qty',
    closing_value: 'closing_value',
  };
  const ord = sortOrder === 'asc' ? 'ASC' : 'DESC';
  const orderClause = sortMap[sortBy] ? `${sortMap[sortBy]} ${ord}` : 'm.name ASC';
  const offset = (page - 1) * limit;

  const [rows] = await pool.query(
    `SELECT 
       m.id AS material_id,
       m.code AS material_code,
       m.name AS material_name,
       g.name AS group_name,
       m.uom,
       ${metricCols},
       (
         COALESCE(SUM(CASE WHEN sl.transaction_date < ? THEN sl.in_qty - sl.out_qty ELSE 0 END), 0)
         + COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type IN ('Receipt', 'Material Receipt', 'Purchase Receipt') THEN sl.in_qty ELSE 0 END), 0)
         - COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type IN ('Issue', 'Material Issue') THEN sl.out_qty ELSE 0 END), 0)
         - COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type IN ('Transfer Out', 'Stock Transfer') THEN sl.out_qty ELSE 0 END), 0)
         - COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type = 'Outbound Delivery' THEN sl.out_qty ELSE 0 END), 0)
         + COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type = 'Stock Adjustment' THEN sl.in_qty - sl.out_qty ELSE 0 END), 0)
       ) AS closing_qty,
       (
         COALESCE(SUM(CASE WHEN sl.transaction_date < ? THEN sl.amount ELSE 0 END), 0)
         + COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type IN ('Receipt', 'Material Receipt', 'Purchase Receipt') THEN sl.amount ELSE 0 END), 0)
         - COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type IN ('Issue', 'Material Issue') THEN sl.amount ELSE 0 END), 0)
         - COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type IN ('Transfer Out', 'Stock Transfer') THEN sl.amount ELSE 0 END), 0)
         - COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type = 'Outbound Delivery' THEN sl.amount ELSE 0 END), 0)
         + COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type = 'Stock Adjustment' THEN (CASE WHEN sl.in_qty > 0 THEN sl.amount ELSE -sl.amount END) ELSE 0 END), 0)
       ) AS closing_value
     FROM materials m
     LEFT JOIN group_master g ON m.group_id = g.id
     ${slJoin}
     WHERE ${where}
     GROUP BY m.id, m.code, m.name, g.name, m.uom
     ORDER BY ${orderClause}
     LIMIT ? OFFSET ?`,
    [...metricParams, ...closingParams, ...joinParams, ...whereParams, Number(limit), Number(offset)]
  );

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(DISTINCT m.id) AS total
     FROM materials m
     LEFT JOIN group_master g ON m.group_id = g.id
     ${slJoin}
     WHERE ${where}`,
    [...joinParams, ...whereParams]
  );

  const [totalsRows] = await pool.query(
    `SELECT 
       ${metricCols},
       (
         COALESCE(SUM(CASE WHEN sl.transaction_date < ? THEN sl.in_qty - sl.out_qty ELSE 0 END), 0)
         + COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type IN ('Receipt', 'Material Receipt', 'Purchase Receipt') THEN sl.in_qty ELSE 0 END), 0)
         - COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type IN ('Issue', 'Material Issue') THEN sl.out_qty ELSE 0 END), 0)
         - COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type IN ('Transfer Out', 'Stock Transfer') THEN sl.out_qty ELSE 0 END), 0)
         - COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type = 'Outbound Delivery' THEN sl.out_qty ELSE 0 END), 0)
         + COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type = 'Stock Adjustment' THEN sl.in_qty - sl.out_qty ELSE 0 END), 0)
       ) AS closing_qty,
       (
         COALESCE(SUM(CASE WHEN sl.transaction_date < ? THEN sl.amount ELSE 0 END), 0)
         + COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type IN ('Receipt', 'Material Receipt', 'Purchase Receipt') THEN sl.amount ELSE 0 END), 0)
         - COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type IN ('Issue', 'Material Issue') THEN sl.amount ELSE 0 END), 0)
         - COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type IN ('Transfer Out', 'Stock Transfer') THEN sl.amount ELSE 0 END), 0)
         - COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type = 'Outbound Delivery' THEN sl.amount ELSE 0 END), 0)
         + COALESCE(SUM(CASE WHEN sl.transaction_date BETWEEN ? AND ? AND sl.transaction_type = 'Stock Adjustment' THEN (CASE WHEN sl.in_qty > 0 THEN sl.amount ELSE -sl.amount END) ELSE 0 END), 0)
       ) AS closing_value
     FROM materials m
     ${slJoin}
     WHERE ${where}`,
    [...metricParams, ...closingParams, ...joinParams, ...whereParams]
  );

  const totals = {
    opening_qty: Number(totalsRows[0]?.opening_qty || 0),
    opening_value: Number(totalsRows[0]?.opening_value || 0),
    receipt_qty: Number(totalsRows[0]?.receipt_qty || 0),
    receipt_value: Number(totalsRows[0]?.receipt_value || 0),
    issue_qty: Number(totalsRows[0]?.issue_qty || 0),
    issue_value: Number(totalsRows[0]?.issue_value || 0),
    transfer_qty: Number(totalsRows[0]?.transfer_qty || 0),
    transfer_value: Number(totalsRows[0]?.transfer_value || 0),
    outbound_qty: Number(totalsRows[0]?.outbound_qty || 0),
    outbound_value: Number(totalsRows[0]?.outbound_value || 0),
    adjustment_qty: Number(totalsRows[0]?.adjustment_qty || 0),
    adjustment_value: Number(totalsRows[0]?.adjustment_value || 0),
    closing_qty: Number(totalsRows[0]?.closing_qty || 0),
    closing_value: Number(totalsRows[0]?.closing_value || 0),
  };

  return { rows, total, totals };
}

// ─── Stock Valuation ─────────────────────────────────────────────────────────
// Same source as summary but focussed on value; positive qty only.
export async function stockValuation({ warehouse_id, warehouse_type, group_id, origin, search, page = 1, limit = 10, sortBy, sortOrder }) {
  const params = [];
  // Live stock is derived from stock_ledger (single source of truth): the latest
  // running balance per (warehouse, material). `ledgerStock` exposes the same
  // column names the rest of this query used from the old warehouse_stock table
  // (id, warehouse_id, material_id, uom, current_qty, avg_unit_cost) so the
  // filters/sorts below keep working unchanged.
  const ledgerStock = `(
    SELECT sl.id, sl.warehouse_id, sl.material_id, sl.uom,
           sl.balance_qty AS current_qty,
           CASE WHEN sl.balance_qty <> 0 THEN sl.balance_value / sl.balance_qty ELSE 0 END AS avg_unit_cost
      FROM stock_ledger sl
      JOIN (
        SELECT warehouse_id, material_id, MAX(transaction_date) AS md
          FROM stock_ledger GROUP BY warehouse_id, material_id
      ) ld ON ld.warehouse_id=sl.warehouse_id AND ld.material_id=sl.material_id AND ld.md=sl.transaction_date
      JOIN (
        SELECT warehouse_id, material_id, transaction_date, MAX(id) AS mid
          FROM stock_ledger GROUP BY warehouse_id, material_id, transaction_date
      ) li ON li.warehouse_id=sl.warehouse_id AND li.material_id=sl.material_id
          AND li.transaction_date=sl.transaction_date AND li.mid=sl.id
  )`;
  let where = 'ws.current_qty <> 0';
  if (warehouse_id) { where += ' AND ws.warehouse_id = ?'; params.push(warehouse_id); }
  if (warehouse_type) { where += ' AND w.warehouse_type = ?'; params.push(warehouse_type); }
  if (group_id) { where += ' AND m.group_id = ?'; params.push(group_id); }
  if (origin === 'local') {
    where += ' AND (m.currency = ? OR m.currency IS NULL OR m.currency = "")'; params.push('INR');
  } else if (origin === 'import') {
    where += ' AND m.currency IS NOT NULL AND m.currency <> "" AND m.currency <> ?'; params.push('INR');
  }
  if (search) {
    where += ' AND (m.name LIKE ? OR m.code LIKE ?)';
    const t = `%${search}%`; params.push(t, t);
  }

  const sortMap = {
    material_code: 'm.code',
    material_name: 'm.name',
    group_name: 'g.name',
    warehouse_name: 'w.name',
    uom: 'ws.uom',
    primary_uom: 'primary_uom',
    secondary_uom: 'secondary_uom',
    secondary_qty: 'secondary_qty',
    closing_qty: 'closing_qty',
    avg_rate: 'avg_rate',
    stock_value: 'stock_value',
  };
  const ord = sortOrder === 'asc' ? 'ASC' : 'DESC';
  const orderClause = sortMap[sortBy] ? `${sortMap[sortBy]} ${ord}` : 'stock_value DESC';
  const offset = (page - 1) * limit;

  const [rows] = await pool.query(
    `SELECT ws.id, ws.material_id, m.code AS material_code, m.name AS material_name,
       g.name AS group_name, w.name AS warehouse_name, ws.uom,
       COALESCE(pu.name, ws.uom) AS primary_uom, su.name AS secondary_uom,
       ws.current_qty AS closing_qty,
       CASE WHEN su.id IS NULL THEN NULL ELSE ws.current_qty * COALESCE(
         (SELECT SUM(r.secondary_uom_qty) / NULLIF(SUM(r.primary_uom_qty), 0)
            FROM material_receipt_items r WHERE r.material_id = m.id AND r.primary_uom_qty > 0), 0) END AS secondary_qty,
       ws.avg_unit_cost AS avg_rate,
       (ws.current_qty * ws.avg_unit_cost) AS stock_value
     FROM ${ledgerStock} ws
     JOIN materials m ON ws.material_id = m.id
     LEFT JOIN uom pu ON m.primary_uom_id = pu.id
     LEFT JOIN uom su ON m.secondary_uom_id = su.id
     LEFT JOIN group_master g ON m.group_id = g.id
     LEFT JOIN warehouses w ON ws.warehouse_id = w.id
     WHERE ${where}
     ORDER BY ${orderClause}
     LIMIT ? OFFSET ?`,
    [...params, Number(limit), Number(offset)]
  );

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM ${ledgerStock} ws
     JOIN materials m ON ws.material_id = m.id
     LEFT JOIN warehouses w ON ws.warehouse_id = w.id WHERE ${where}`, params
  );
  const [[totals]] = await pool.query(
    `SELECT COALESCE(SUM(ws.current_qty * ws.avg_unit_cost),0) AS total_value
     FROM ${ledgerStock} ws JOIN materials m ON ws.material_id = m.id
     LEFT JOIN warehouses w ON ws.warehouse_id = w.id WHERE ${where}`, params
  );

  return { rows, total, totals };
}

// ─── Material Receipt Register ───────────────────────────────────────────────
export async function receiptRegister({ from_date, to_date, warehouse_id, supplier_id, origin, search, page = 1, limit = 10, sortBy, sortOrder }) {
  const params = [];
  let where = '1=1';
  if (from_date) { where += ' AND mr.receipt_date >= ?'; params.push(from_date); }
  if (to_date) { where += ' AND mr.receipt_date <= ?'; params.push(to_date); }
  if (warehouse_id) { where += ' AND mr.warehouse_id = ?'; params.push(warehouse_id); }
  if (supplier_id) { where += ' AND mr.supplier_id = ?'; params.push(supplier_id); }
  if (origin === 'local') {
    where += ' AND (m.currency = ? OR m.currency IS NULL OR m.currency = "")'; params.push('INR');
  } else if (origin === 'import') {
    where += ' AND m.currency IS NOT NULL AND m.currency <> "" AND m.currency <> ?'; params.push('INR');
  }
  if (search) {
    where += ' AND (mr.receipt_no LIKE ? OR s.name LIKE ? OR m.name LIKE ?)';
    const t = `%${search}%`; params.push(t, t, t);
  }

  // Map every displayed column key to a safe ORDER BY expression so all
  // columns are sortable from the UI without risking ambiguous-column errors.
  const sortMap = {
    receipt_no: 'mr.receipt_no',
    receipt_date: 'mr.receipt_date',
    po_no: 'mr.purchase_order_no',
    supplier_name: 's.name',
    warehouse_name: 'w.name',
    material_code: 'm.code',
    material_name: 'm.name',
    uom: 'mri.uom',
    qty: 'qty',
    rate: 'rate',
    amount: 'amount',
    tax_total_gst: 'tax_total_gst',
  };
  const ord = sortOrder === 'asc' ? 'ASC' : 'DESC';
  const orderClause = sortMap[sortBy] ? `${sortMap[sortBy]} ${ord}` : 'mr.receipt_date DESC, mr.id DESC';
  const offset = (page - 1) * limit;

  const baseFrom = `
     FROM material_receipt_items mri
     JOIN material_receipts mr ON mri.receipt_id = mr.id
     LEFT JOIN suppliers s ON mr.supplier_id = s.id
     LEFT JOIN warehouses w ON mr.warehouse_id = w.id
     LEFT JOIN materials m ON mri.material_id = m.id
     LEFT JOIN (
       SELECT receipt_id, SUM(COALESCE(amount_inr, amount, 0)) AS receipt_total
       FROM material_receipt_items GROUP BY receipt_id
     ) rt ON rt.receipt_id = mr.id
     WHERE ${where}`;

  const [rows] = await pool.query(
    `SELECT mri.id, mr.receipt_no, mr.receipt_date, mr.purchase_order_no AS po_no, mr.po_date,
       s.name AS supplier_name, w.name AS warehouse_name,
       m.code AS material_code, m.name AS material_name, mri.uom,
       COALESCE(mri.received_qty, mri.primary_uom_qty, 0) AS qty,
       COALESCE(mri.rate_inr, mri.rate, 0) AS rate,
       COALESCE(mri.amount_inr, mri.amount, 0) AS amount,
       -- GST is stored on the receipt header (material_receipts), not per line
       -- item. Allocate the header GST to each line proportionally by its
       -- amount share so the per-row figure is meaningful and the sum matches
       -- the receipt total.
       (COALESCE(mr.cgst_amount, 0) * (COALESCE(mri.amount_inr, mri.amount, 0) / NULLIF(rt.receipt_total, 0))) AS cgst_amount,
       (COALESCE(mr.sgst_amount, 0) * (COALESCE(mri.amount_inr, mri.amount, 0) / NULLIF(rt.receipt_total, 0))) AS sgst_amount,
       (COALESCE(mr.igst_amount, 0) * (COALESCE(mri.amount_inr, mri.amount, 0) / NULLIF(rt.receipt_total, 0))) AS igst_amount,
       (COALESCE(mr.total_gst_amount, 0) * (COALESCE(mri.amount_inr, mri.amount, 0) / NULLIF(rt.receipt_total, 0))) AS tax_total_gst,
       mr.status
     ${baseFrom}
     ORDER BY ${orderClause}
     LIMIT ? OFFSET ?`,
    [...params, Number(limit), Number(offset)]
  );

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${baseFrom}`, params);
  const [[totals]] = await pool.query(
    `SELECT COALESCE(SUM(COALESCE(mri.received_qty, mri.primary_uom_qty, 0)),0) AS total_qty,
       COALESCE(SUM(COALESCE(mri.amount_inr, mri.amount, 0)),0) AS total_amount,
       COALESCE(SUM(COALESCE(mr.total_gst_amount, 0) * (COALESCE(mri.amount_inr, mri.amount, 0) / NULLIF(rt.receipt_total, 0))),0) AS total_tax_gst ${baseFrom}`, params
  );

  return { rows, total, totals };
}

// ─── Material Issue Register ─────────────────────────────────────────────────
export async function issueRegister({ from_date, to_date, warehouse_id, process_stage, origin, search, page = 1, limit = 10, sortBy, sortOrder }) {
  const params = [];
  let where = 'mi.deleted_at IS NULL';
  if (from_date) { where += ' AND mi.issue_date >= ?'; params.push(from_date); }
  if (to_date) { where += ' AND mi.issue_date <= ?'; params.push(to_date); }
  if (warehouse_id) { where += ' AND mi.warehouse_id = ?'; params.push(warehouse_id); }
  if (process_stage) { where += ' AND mi.process_stage = ?'; params.push(process_stage); }
  if (origin === 'local') {
    where += ' AND (m.currency = ? OR m.currency IS NULL OR m.currency = "")'; params.push('INR');
  } else if (origin === 'import') {
    where += ' AND m.currency IS NOT NULL AND m.currency <> "" AND m.currency <> ?'; params.push('INR');
  }
  if (search) {
    where += ' AND (mi.issue_no LIKE ? OR mi.production_batch LIKE ? OR m.name LIKE ?)';
    const t = `%${search}%`; params.push(t, t, t);
  }

  const sortMap = {
    issue_no: 'mi.issue_no',
    issue_date: 'mi.issue_date',
    plan_no: 'mi.production_batch',
    process_stage: 'mi.process_stage',
    article: 'mi.article',
    material_name: 'm.name',
    uom: 'mii.uom',
    qty: 'qty',
    rate: 'rate',
    amount: 'amount',
  };
  const ord = sortOrder === 'asc' ? 'ASC' : 'DESC';
  const orderClause = sortMap[sortBy] ? `${sortMap[sortBy]} ${ord}` : 'mi.issue_date DESC, mi.id DESC';
  const offset = (page - 1) * limit;

  const baseFrom = `
     FROM material_issue_items mii
     JOIN material_issues mi ON mii.issue_id = mi.id
     LEFT JOIN warehouses w ON mi.warehouse_id = w.id
     LEFT JOIN materials m ON mii.material_id = m.id
     WHERE ${where}`;

  const [rows] = await pool.query(
    `SELECT mii.id, mi.issue_no, mi.issue_date, mi.production_batch AS plan_no,
       mi.process_stage, mi.article, mi.color, w.name AS warehouse_name,
       m.code AS material_code, m.name AS material_name, mii.uom,
       COALESCE(mii.issue_qty, 0) AS qty,
       COALESCE(mii.unit_cost, 0) AS rate,
       COALESCE(mii.amount, 0) AS amount,
       mi.status
     ${baseFrom}
     ORDER BY ${orderClause}
     LIMIT ? OFFSET ?`,
    [...params, Number(limit), Number(offset)]
  );

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${baseFrom}`, params);
  const [[totals]] = await pool.query(
    `SELECT COALESCE(SUM(COALESCE(mii.issue_qty,0)),0) AS total_qty,
       COALESCE(SUM(COALESCE(mii.amount,0)),0) AS total_amount ${baseFrom}`, params
  );

  return { rows, total, totals };
}

// ─── Stock Movement Report (from stock_ledger) ───────────────────────────────
export async function stockMovement({ from_date, to_date, warehouse_id, material_id, transaction_type, search, page = 1, limit = 10, sortBy, sortOrder }) {
  const params = [];
  let where = '1=1';
  if (from_date) { where += ' AND sl.transaction_date >= ?'; params.push(from_date); }
  if (to_date) { where += ' AND sl.transaction_date <= ?'; params.push(to_date); }
  if (warehouse_id) { where += ' AND sl.warehouse_id = ?'; params.push(warehouse_id); }
  if (material_id) { where += ' AND sl.material_id = ?'; params.push(material_id); }
  if (transaction_type) { where += ' AND sl.transaction_type = ?'; params.push(transaction_type); }
  if (search) {
    where += ' AND (sl.reference_no LIKE ? OR m.name LIKE ?)';
    const t = `%${search}%`; params.push(t, t);
  }

  const sortMap = {
    transaction_date: 'sl.transaction_date',
    transaction_type: 'sl.transaction_type',
    reference_no: 'sl.reference_no',
    material_code: 'm.code',
    material_name: 'm.name',
    warehouse_name: 'w.name',
    uom: 'sl.uom',
    in_qty: 'sl.in_qty',
    out_qty: 'sl.out_qty',
    rate: 'rate',
    amount: 'sl.amount',
    balance_qty: 'sl.balance_qty',
  };
  const ord = sortOrder === 'asc' ? 'ASC' : 'DESC';
  const orderClause = sortMap[sortBy] ? `${sortMap[sortBy]} ${ord}` : 'sl.transaction_date DESC, sl.id DESC';
  const offset = (page - 1) * limit;

  const baseFrom = `
     FROM stock_ledger sl
     LEFT JOIN materials m ON sl.material_id = m.id
     LEFT JOIN warehouses w ON sl.warehouse_id = w.id
     WHERE ${where}`;

  const [rows] = await pool.query(
    `SELECT sl.id, sl.transaction_date, sl.transaction_type, sl.reference_no,
       m.code AS material_code, m.name AS material_name, w.name AS warehouse_name,
       sl.uom, sl.in_qty, sl.out_qty, sl.unit_cost AS rate, sl.amount,
       sl.balance_qty
     ${baseFrom}
     ORDER BY ${orderClause}
     LIMIT ? OFFSET ?`,
    [...params, Number(limit), Number(offset)]
  );

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${baseFrom}`, params);
  const [[totals]] = await pool.query(
    `SELECT COALESCE(SUM(sl.in_qty),0) AS total_in, COALESCE(SUM(sl.out_qty),0) AS total_out,
       COALESCE(SUM(sl.amount),0) AS total_amount ${baseFrom}`, params
  );

  return { rows, total, totals };
}

// ─── Stock Ledger Report (full raw ledger — every column) ────────────────────
export async function stockLedger({ from_date, to_date, warehouse_id, material_id, transaction_type, search, page = 1, limit = 10, sortBy, sortOrder }) {
  const params = [];
  let where = '1=1';
  if (from_date) { where += ' AND sl.transaction_date >= ?'; params.push(from_date); }
  if (to_date) { where += ' AND sl.transaction_date <= ?'; params.push(to_date); }
  if (warehouse_id) { where += ' AND sl.warehouse_id = ?'; params.push(warehouse_id); }
  if (material_id) { where += ' AND sl.material_id = ?'; params.push(material_id); }
  if (transaction_type) { where += ' AND sl.transaction_type = ?'; params.push(transaction_type); }
  if (search) {
    where += ' AND (sl.reference_no LIKE ? OR sl.reference_type LIKE ? OR sl.batch_no LIKE ? OR m.name LIKE ? OR m.code LIKE ?)';
    const t = `%${search}%`; params.push(t, t, t, t, t);
  }

  const sortMap = {
    transaction_date: 'sl.transaction_date',
    reference_no: 'sl.reference_no',
    material_code: 'm.code',
    material_name: 'm.name',
    uom: 'sl.uom',
    opening_qty: 'opening_qty',
    receipt_qty: 'receipt_qty',
    issue_qty: 'issue_qty',
    transfer_qty: 'transfer_qty',
    outbound_qty: 'outbound_qty',
    closing_qty: 'closing_qty',
    rate: 'rate',
    amount: 'sl.amount',
    remarks: 'sl.remarks',
  };
  const ord = sortOrder === 'desc' ? 'DESC' : 'ASC';
  // Default to ascending date order so the oldest/opening date shows first.
  const orderClause = sortMap[sortBy] ? `${sortMap[sortBy]} ${ord}` : 'sl.transaction_date ASC, sl.id ASC';
  const offset = (page - 1) * limit;

  const baseFrom = `
     FROM stock_ledger sl
     LEFT JOIN materials m ON sl.material_id = m.id
     LEFT JOIN warehouses w ON sl.warehouse_id = w.id
     LEFT JOIN users u ON sl.created_by = u.id
     LEFT JOIN outbound_deliveries od ON sl.reference_type = 'Outbound Delivery' AND sl.reference_no = od.outbound_no
     WHERE ${where}`;

  const [rows] = await pool.query(
    `SELECT sl.id, sl.transaction_date, sl.transaction_type,
       sl.reference_no,
       od.delivery_challan_no,
       m.code AS material_code, m.name AS material_name,
       sl.uom,
       -- stock_ledger is the single source of truth: opening_qty and balance_qty
       -- are the STORED running balances (before / after this row), maintained
       -- per (warehouse, material) by the date-ordered rebuild. Read them
       -- directly — do NOT recompute or fall back to the master (that caused a
       -- wrong opening on Transfer In rows).
       sl.opening_qty AS opening_qty,
       -- A receipt and a Transfer IN both add stock; a Stock Adjustment can add
       -- (in_qty) or remove (out_qty). Map each movement to the right column so
       -- the row reads correctly regardless of which warehouse it belongs to.
       -- Transfer IN (stock arriving at the destination warehouse) is shown as
       -- a RECEIPT for that warehouse. Only Transfer OUT (leaving the source
       -- warehouse) is shown in the Transfer Qty column.
       CASE WHEN sl.transaction_type IN ('Receipt', 'Material Receipt', 'Purchase Receipt') THEN sl.in_qty
            WHEN sl.transaction_type = 'Transfer In' THEN sl.in_qty
            WHEN sl.transaction_type = 'Stock Adjustment' AND sl.in_qty > 0 THEN sl.in_qty
            ELSE 0 END AS receipt_qty,
       CASE WHEN sl.transaction_type IN ('Issue', 'Material Issue') THEN sl.out_qty
            WHEN sl.transaction_type = 'Stock Adjustment' AND sl.out_qty > 0 THEN sl.out_qty
            ELSE 0 END AS issue_qty,
       CASE WHEN sl.transaction_type IN ('Transfer Out', 'Stock Transfer') THEN sl.out_qty
            ELSE 0 END AS transfer_qty,
       CASE WHEN sl.transaction_type = 'Outbound Delivery' THEN sl.out_qty ELSE 0 END AS outbound_qty,
       sl.balance_qty AS closing_qty,
       sl.unit_cost AS rate, sl.amount,
       sl.remarks, u.full_name AS created_by_name, sl.created_at
     ${baseFrom}
     ORDER BY ${orderClause}
     LIMIT ? OFFSET ?`,
    [...params, Number(limit), Number(offset)]
  );

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${baseFrom}`, params);
  const [[totals]] = await pool.query(
    `SELECT 
       COALESCE(SUM(CASE WHEN sl.transaction_type IN ('Receipt', 'Material Receipt', 'Purchase Receipt') THEN sl.in_qty
                         WHEN sl.transaction_type = 'Transfer In' THEN sl.in_qty
                         WHEN sl.transaction_type = 'Stock Adjustment' AND sl.in_qty > 0 THEN sl.in_qty ELSE 0 END),0) AS total_receipt,
       COALESCE(SUM(CASE WHEN sl.transaction_type IN ('Issue', 'Material Issue') THEN sl.out_qty
                         WHEN sl.transaction_type = 'Stock Adjustment' AND sl.out_qty > 0 THEN sl.out_qty ELSE 0 END),0) AS total_issue,
       COALESCE(SUM(CASE WHEN sl.transaction_type IN ('Transfer Out', 'Stock Transfer') THEN sl.out_qty ELSE 0 END),0) AS total_transfer,
       COALESCE(SUM(CASE WHEN sl.transaction_type = 'Outbound Delivery' THEN sl.out_qty ELSE 0 END),0) AS total_outbound,
       COALESCE(SUM(sl.amount),0) AS total_amount ${baseFrom}`, params
  );

  // Opening = running balance BEFORE the earliest transaction in the filtered
  // range; Closing = running balance AFTER the latest. Summing running balances
  // would be meaningless, so take the boundary rows (date, then id order).
  const [[firstRow]] = await pool.query(
    `SELECT sl.opening_qty AS opening_qty
     ${baseFrom}
     ORDER BY sl.transaction_date ASC, sl.id ASC LIMIT 1`, params
  );
  const [[lastRow]] = await pool.query(
    `SELECT sl.balance_qty AS closing_qty
     ${baseFrom}
     ORDER BY sl.transaction_date DESC, sl.id DESC LIMIT 1`, params
  );
  totals.total_opening = Number(firstRow?.opening_qty || 0);
  totals.total_closing = Number(lastRow?.closing_qty || 0);

  return { rows, total, totals };
}

// ─── Filter options ──────────────────────────────────────────────────────────
export async function getInventoryFilters() {
  const [warehouses] = await pool.query(`SELECT id, name FROM warehouses ORDER BY name`);
  const [groups] = await pool.query(`SELECT id, name FROM group_master ORDER BY name`);
  const [suppliers] = await pool.query(`SELECT id, name FROM suppliers ORDER BY name`);
  const [stages] = await pool.query(
    `SELECT DISTINCT process_stage AS name FROM material_issues
     WHERE process_stage IS NOT NULL AND process_stage <> '' ORDER BY process_stage`
  );
  const [txnTypes] = await pool.query(
    `SELECT DISTINCT transaction_type AS name FROM stock_ledger
     WHERE transaction_type IS NOT NULL AND transaction_type <> '' ORDER BY transaction_type`
  );
  return {
    warehouses: warehouses.map(w => ({ id: w.id, name: w.name })),
    groups: groups.map(g => ({ id: g.id, name: g.name })),
    suppliers: suppliers.map(s => ({ id: s.id, name: s.name })),
    stages: stages.map(s => s.name),
    transaction_types: txnTypes.map(t => t.name),
  };
}

// ─── Inventory Consistency Check (READ-ONLY DIAGNOSTIC) ──────────────────────
// stock_ledger is now the SINGLE SOURCE OF TRUTH, so there are no longer three
// tables to reconcile. This is a self-consistency check on the ledger: for each
// (warehouse, material) it compares (first-row opening + SUM in − SUM out)
// against the stamped balance_qty on the latest row. A mismatch means a rebuild
// (rebuildAndReprice) hasn't been run for that pair. Does NOT modify any data.
export async function inventoryConsistencyCheck({ tolerance = 0.001 } = {}) {
  // Running net movement per (warehouse, material).
  const [moveRows] = await pool.query(
    `SELECT warehouse_id, material_id,
            COALESCE(SUM(in_qty),0) - COALESCE(SUM(out_qty),0) AS move_qty
       FROM stock_ledger
      WHERE warehouse_id IS NOT NULL AND material_id IS NOT NULL
      GROUP BY warehouse_id, material_id`
  );

  // Latest stamped balance + first-row opening per (warehouse, material).
  const [balRows] = await pool.query(
    `SELECT sl.warehouse_id, sl.material_id, sl.balance_qty,
            (SELECT f.opening_qty FROM stock_ledger f
              WHERE f.warehouse_id=sl.warehouse_id AND f.material_id=sl.material_id
              ORDER BY f.transaction_date ASC, f.id ASC LIMIT 1) AS opening_qty
       FROM stock_ledger sl
       JOIN (
         SELECT warehouse_id, material_id, MAX(transaction_date) AS md
           FROM stock_ledger GROUP BY warehouse_id, material_id
       ) ld ON ld.warehouse_id=sl.warehouse_id AND ld.material_id=sl.material_id AND ld.md=sl.transaction_date
       JOIN (
         SELECT warehouse_id, material_id, transaction_date, MAX(id) AS mid
           FROM stock_ledger GROUP BY warehouse_id, material_id, transaction_date
       ) li ON li.warehouse_id=sl.warehouse_id AND li.material_id=sl.material_id
           AND li.transaction_date=sl.transaction_date AND li.mid=sl.id`
  );

  const key = (w, m) => `${w}:${m}`;
  const moveMap = new Map(moveRows.map(r => [key(r.warehouse_id, r.material_id), Number(r.move_qty) || 0]));
  const openMap = new Map(balRows.map(r => [key(r.warehouse_id, r.material_id), Number(r.opening_qty) || 0]));
  const balMap = new Map(balRows.map(r => [key(r.warehouse_id, r.material_id), Number(r.balance_qty) || 0]));

  const allKeys = new Set([...balMap.keys()]);

  const discrepancies = [];
  for (const k of allKeys) {
    const [warehouse_id, material_id] = k.split(':').map(Number);
    const stamped = balMap.get(k);
    const expected = (openMap.get(k) || 0) + (moveMap.get(k) || 0);
    if (Math.abs(stamped - expected) > tolerance) {
      discrepancies.push({ warehouse_id, material_id, stamped, expected });
    }
  }

  if (discrepancies.length === 0) {
    return { checked: allKeys.size, discrepancies: [] };
  }

  // Enrich with material + warehouse names for the flagged rows only
  const matIds = [...new Set(discrepancies.map(d => d.material_id))];
  const whIds = [...new Set(discrepancies.map(d => d.warehouse_id))];
  const [mats] = matIds.length
    ? await pool.query(`SELECT id, code, name FROM materials WHERE id IN (?)`, [matIds])
    : [[]];
  const [whs] = whIds.length
    ? await pool.query(`SELECT id, name FROM warehouses WHERE id IN (?)`, [whIds])
    : [[]];
  const matMap = new Map(mats.map(m => [m.id, m]));
  const whMap = new Map(whs.map(w => [w.id, w]));

  const rows = discrepancies.map(d => {
    const m = matMap.get(d.material_id) || {};
    const w = whMap.get(d.warehouse_id) || {};
    return {
      material_id: d.material_id,
      material_code: m.code || null,
      material_name: m.name || null,
      warehouse_id: d.warehouse_id,
      warehouse_name: w.name || null,
      stock_ledger_qty: Number(d.stamped.toFixed(3)),
      expected_qty: Number(d.expected.toFixed(3)),
      difference: Number((d.stamped - d.expected).toFixed(3)),
      discrepancy_type: 'stock_ledger balance_qty != opening + in - out (rebuild needed)',
    };
  });

  return { checked: allKeys.size, discrepancies: rows };
}

// ─── Warehouse Closing Stock (with grade split) ──────────────────────────────
// Same as the Closing Stock report plus A/B/C grade piece counts taken from the
// RM warehouse put-away data (rmw_pieces with a rack location, not dispatched).
// A lot is linked to a stock item when the lot article equals the item name, or
// else when the lot's GRN (receipt_no) contains exactly one item.
// balance_to_grading = closing qty - (A + B + C).
// dispatched: '0' (default) = only pieces not yet dispatched, '1' = only
// dispatched pieces, 'all' = both.
export async function warehouseClosingStock({ dispatched, ...args }) {
  const result = await stockValuation(args);
  const dispFilter = dispatched === 'all' ? '' : dispatched === '1' ? 'AND p.dispatched = 1' : 'AND p.dispatched = 0';
  const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const gradeMap = new Map(); // material_id -> { A, B, C }
  try {
    const [g] = await pool.query(
      `SELECT l.lot_no, l.article, p.grade, COUNT(*) AS qty
         FROM rmw_pieces p JOIN rmw_lots l ON l.id = p.lot_id
        WHERE p.grade IN ('A','B','C') AND p.rack_location IS NOT NULL ${dispFilter}
        GROUP BY l.lot_no, l.article, p.grade`
    );
    if (g.length) {
      const [mats] = await pool.query('SELECT id, name FROM materials');
      const byName = new Map(mats.map((m) => [norm(m.name), m.id]));
      const [grn] = await pool.query(
        `SELECT mr.receipt_no, mri.material_id
           FROM material_receipts mr JOIN material_receipt_items mri ON mri.receipt_id = mr.id
          WHERE mr.receipt_no IN (?)`, [[...new Set(g.map((x) => x.lot_no))]]
      );
      const grnMats = new Map();
      for (const r of grn) {
        const s = grnMats.get(r.receipt_no) || new Set();
        s.add(r.material_id);
        grnMats.set(r.receipt_no, s);
      }
      for (const r of g) {
        let mid = byName.get(norm(r.article));
        if (!mid) {
          const s = grnMats.get(r.lot_no);
          if (s && s.size === 1) mid = [...s][0];
        }
        if (!mid) continue;
        const e = gradeMap.get(mid) || { A: 0, B: 0, C: 0 };
        e[r.grade] += Number(r.qty);
        gradeMap.set(mid, e);
      }
    }
  } catch (err) {
    if (err.code !== 'ER_NO_SUCH_TABLE') throw err;
  }
  result.rows = result.rows.map((r) => {
    const e = gradeMap.get(r.material_id) || { A: 0, B: 0, C: 0 };
    const closing = Number(r.closing_qty) || 0;
    return {
      ...r,
      a_grade_qty: e.A,
      b_grade_qty: e.B,
      c_grade_qty: e.C,
      balance_to_grading: Math.round((closing - e.A - e.B - e.C) * 1000) / 1000,
    };
  });
  return result;
}

// ─── Grading Report (RM warehouse) ───────────────────────────────────────────
// One row per leather QR / barcode. Grade, sq.ft and graded date stay NULL
// (shown blank) until inspection is done. Date range filters on receipt date.
// status: 'pending' = not graded yet, 'graded' = grade recorded.
export async function gradingReport({ from_date, to_date, status, grade, article, search, page = 1, limit = 10, sortBy, sortOrder }) {
  const params = [];
  let where = '1=1';
  if (from_date) { where += ' AND l.receipt_date >= ?'; params.push(from_date); }
  if (to_date) { where += ' AND l.receipt_date <= ?'; params.push(to_date); }
  if (status === 'pending') where += ' AND p.grade IS NULL';
  else if (status === 'graded') where += ' AND p.grade IS NOT NULL';
  if (grade) { where += ' AND p.grade = ?'; params.push(grade); }
  if (article) { where += ' AND l.article = ?'; params.push(article); }
  if (search) {
    where += ' AND (p.piece_code LIKE ? OR l.lot_no LIKE ? OR l.article LIKE ? OR l.supplier_name LIKE ?)';
    const t = `%${search}%`; params.push(t, t, t, t);
  }

  const sortMap = {
    piece_code: 'p.piece_code',
    receipt_date: 'l.receipt_date',
    lot_no: 'l.lot_no',
    supplier_name: 'l.supplier_name',
    article: 'l.article',
    grade: 'p.grade',
    sqft: 'p.sqft',
    graded_at: 'p.graded_at',
    rack_location: 'p.rack_location',
    status: 'p.status',
  };
  const ord = sortOrder === 'desc' ? 'DESC' : 'ASC';
  const orderClause = sortMap[sortBy] ? `${sortMap[sortBy]} ${ord}, p.id` : 'l.receipt_date DESC, l.lot_no, p.piece_code';
  const offset = (page - 1) * limit;
  const baseFrom = `FROM rmw_pieces p JOIN rmw_lots l ON l.id = p.lot_id WHERE ${where}`;

  const [rows] = await pool.query(
    `SELECT p.id, p.piece_code, l.receipt_date, l.lot_no, l.supplier_name, l.article,
            p.grade, p.sqft, p.graded_at, p.rack_location, p.stored_at, p.status
     ${baseFrom}
     ORDER BY ${orderClause}
     LIMIT ? OFFSET ?`,
    [...params, Number(limit), Number(offset)]
  );
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${baseFrom}`, params);
  const [[totals]] = await pool.query(
    `SELECT COUNT(*) AS total_pieces,
            COALESCE(SUM(p.grade IS NULL), 0) AS pending_count,
            COALESCE(SUM(p.grade = 'A'), 0) AS a_count,
            COALESCE(SUM(p.grade = 'B'), 0) AS b_count,
            COALESCE(SUM(p.grade = 'C'), 0) AS c_count,
            COALESCE(SUM(p.grade = 'D'), 0) AS d_count,
            COALESCE(SUM(p.sqft), 0) AS total_sqft
     ${baseFrom}`, params
  );
  for (const k of Object.keys(totals)) totals[k] = Number(totals[k]) || 0;
  return { rows, total, totals };
}

export async function gradingArticles() {
  try {
    const [r] = await pool.query('SELECT DISTINCT article FROM rmw_lots WHERE article IS NOT NULL AND article <> "" ORDER BY article');
    return r.map((x) => x.article);
  } catch (err) {
    if (err.code === 'ER_NO_SUCH_TABLE') return [];
    throw err;
  }
}

// ─── Put-away Report (RM warehouse) ──────────────────────────────────────────
// One row per leather. Default = put-away done (has a rack location).
// status: 'in_stock' = stored / allocated, 'dispatched' = left the warehouse,
//         'pending'  = graded A/B/C but not put away yet (rack, date blank).
// Date range filters on the put-away date (graded date for pending rows).
export async function putawayReport({ from_date, to_date, status, grade, article, rack, search, page = 1, limit = 10, sortBy, sortOrder }) {
  const params = [];
  let where;
  if (status === 'pending') where = "p.rack_location IS NULL AND p.grade IN ('A','B','C')";
  else if (status === 'in_stock') where = 'p.rack_location IS NOT NULL AND p.dispatched = 0';
  else if (status === 'dispatched') where = 'p.rack_location IS NOT NULL AND p.dispatched = 1';
  else where = 'p.rack_location IS NOT NULL';
  const dateCol = 'DATE(COALESCE(p.stored_at, p.graded_at))';
  if (from_date) { where += ` AND ${dateCol} >= ?`; params.push(from_date); }
  if (to_date) { where += ` AND ${dateCol} <= ?`; params.push(to_date); }
  if (grade) { where += ' AND p.grade = ?'; params.push(grade); }
  if (article) { where += ' AND l.article = ?'; params.push(article); }
  if (rack) { where += ' AND p.rack_location = ?'; params.push(rack); }
  if (search) {
    where += ' AND (p.piece_code LIKE ? OR l.lot_no LIKE ? OR l.article LIKE ? OR p.rack_location LIKE ?)';
    const t = `%${search}%`; params.push(t, t, t, t);
  }

  const sortMap = {
    stored_at: 'p.stored_at',
    article: 'l.article',
    piece_code: 'p.piece_code',
    lot_no: 'l.lot_no',
    supplier_name: 'l.supplier_name',
    grade: 'p.grade',
    sqft: 'p.sqft',
    rack_location: 'p.rack_location',
    status: 'p.status',
    dispatched: 'p.dispatched',
  };
  const ord = sortOrder === 'desc' ? 'DESC' : 'ASC';
  const orderClause = sortMap[sortBy]
    ? `${sortMap[sortBy]} ${ord}, p.id`
    : 'DATE(COALESCE(p.stored_at, p.graded_at)) DESC, l.article, p.grade, p.piece_code';
  const offset = (page - 1) * limit;
  const baseFrom = `FROM rmw_pieces p JOIN rmw_lots l ON l.id = p.lot_id WHERE ${where}`;

  const [rows] = await pool.query(
    `SELECT p.id, p.stored_at, l.article, p.piece_code, l.lot_no, l.supplier_name, l.receipt_date,
            p.grade, p.sqft, p.rack_location, p.status, p.dispatched
     ${baseFrom}
     ORDER BY ${orderClause}
     LIMIT ? OFFSET ?`,
    [...params, Number(limit), Number(offset)]
  );
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${baseFrom}`, params);
  const [[totals]] = await pool.query(
    `SELECT COUNT(*) AS total_pieces,
            COALESCE(SUM(p.sqft), 0) AS total_sqft,
            COALESCE(SUM(p.grade = 'A'), 0) AS a_count,
            COALESCE(SUM(p.grade = 'B'), 0) AS b_count,
            COALESCE(SUM(p.grade = 'C'), 0) AS c_count
     ${baseFrom}`, params
  );
  for (const k of Object.keys(totals)) totals[k] = Number(totals[k]) || 0;
  return { rows, total, totals };
}

export async function putawayRacks() {
  try {
    const [r] = await pool.query('SELECT DISTINCT rack_location FROM rmw_pieces WHERE rack_location IS NOT NULL ORDER BY rack_location');
    return r.map((x) => x.rack_location);
  } catch (err) {
    if (err.code === 'ER_NO_SUCH_TABLE') return [];
    throw err;
  }
}

// ─── Dispatch / Pick List Report (RM warehouse) ──────────────────────────────
// One row per leather allocated to a pick list. Date range filters on the
// pick list date. status: 'Open' | 'Dispatched' (pick list status).
export async function dispatchReport({ from_date, to_date, status, party, article, grade, pick_no, search, page = 1, limit = 10, sortBy, sortOrder }) {
  const params = [];
  let where = '1=1';
  if (pick_no) { where += ' AND pl.pick_no = ?'; params.push(pick_no); }
  if (from_date) { where += ' AND DATE(pl.created_at) >= ?'; params.push(from_date); }
  if (to_date) { where += ' AND DATE(pl.created_at) <= ?'; params.push(to_date); }
  if (status === 'Open' || status === 'Dispatched') { where += ' AND pl.status = ?'; params.push(status); }
  if (party) { where += ' AND pl.customer_name = ?'; params.push(party); }
  if (article) { where += ' AND l.article = ?'; params.push(article); }
  if (grade) { where += ' AND p.grade = ?'; params.push(grade); }
  if (search) {
    where += ' AND (pl.pick_no LIKE ? OR pl.dispatch_ref LIKE ? OR pl.customer_name LIKE ? OR p.piece_code LIKE ? OR l.article LIKE ?)';
    const t = `%${search}%`; params.push(t, t, t, t, t);
  }

  const sortMap = {
    pick_date: 'pl.created_at',
    pick_no: 'pl.pick_no',
    dispatch_ref: 'pl.dispatch_ref',
    customer_name: 'pl.customer_name',
    article: 'l.article',
    piece_code: 'p.piece_code',
    grade: 'p.grade',
    sqft: 'p.sqft',
    rack_location: 'p.rack_location',
    picked: 'p.picked',
    status: 'pl.status',
    dispatched_at: 'pl.dispatched_at',
  };
  const ord = sortOrder === 'desc' ? 'DESC' : 'ASC';
  const orderClause = sortMap[sortBy] ? `${sortMap[sortBy]} ${ord}, p.id` : 'pl.created_at DESC, pl.id DESC, p.rack_location, p.piece_code';
  const offset = (page - 1) * limit;
  const baseFrom = `FROM rmw_pieces p
     JOIN rmw_pick_lists pl ON pl.id = p.pick_list_id
     JOIN rmw_lots l ON l.id = p.lot_id
     WHERE ${where}`;

  const [rows] = await pool.query(
    `SELECT p.id, pl.created_at AS pick_date, pl.pick_no, pl.dispatch_ref, pl.customer_name, pl.party_type,
            l.article, l.lot_no, p.piece_code, p.grade, p.sqft, p.rack_location, p.picked,
            pl.status, pl.dispatched_at
     ${baseFrom}
     ORDER BY ${orderClause}
     LIMIT ? OFFSET ?`,
    [...params, Number(limit), Number(offset)]
  );
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${baseFrom}`, params);
  const [[totals]] = await pool.query(
    `SELECT COUNT(*) AS total_pieces,
            COALESCE(SUM(p.picked = 1), 0) AS picked_count,
            COUNT(DISTINCT pl.id) AS pick_lists,
            COALESCE(SUM(p.sqft), 0) AS total_sqft
     ${baseFrom}`, params
  );
  for (const k of Object.keys(totals)) totals[k] = Number(totals[k]) || 0;
  return { rows: rows.map((r) => ({ ...r, picked: r.picked ? 'Yes' : 'No' })), total, totals };
}

export async function dispatchParties() {
  try {
    const [r] = await pool.query('SELECT DISTINCT customer_name FROM rmw_pick_lists ORDER BY customer_name');
    return r.map((x) => x.customer_name);
  } catch (err) {
    if (err.code === 'ER_NO_SUCH_TABLE') return [];
    throw err;
  }
}
