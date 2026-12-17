import pool from '../config/db.js';
import { recalcStatusFromProduction } from './salesOrderModel.js';

/** Find the sales order linked to a production status order (via its plan) and refresh its status. */
async function syncLinkedSalesOrderStatus(orderId) {
  try {
    const [[row]] = await pool.query(
      `SELECT pp.sales_order_id AS sales_order_id
       FROM production_status_orders o
       JOIN production_plans pp ON pp.id = o.production_plan_id
       WHERE o.id = ?`,
      [orderId]
    );
    if (row?.sales_order_id) {
      await recalcStatusFromProduction(row.sales_order_id);
    }
  } catch {
    // Non-fatal: never let status propagation break a production transaction.
  }
}

// ─── Orders (main list) ──────────────────────────────────────────────────────

export async function getOrders({ process_stage, show_completed, status_filter, search, plan_no, sale_order_no, has_transactions, page = 1, limit = 10, sortBy, sortOrder }) {
  const params = [];
  let where = 'o.deleted_at IS NULL AND o.production_plan_id IS NOT NULL';

  if (process_stage && process_stage !== 'All') {
    where += ' AND o.process_stage = ?';
    params.push(process_stage);
  }
  if (status_filter && status_filter !== 'All') {
    if (status_filter === 'Completed') {
      where += " AND o.status = 'Completed'";
    } else if (status_filter === 'Incomplete') {
      where += " AND o.status != 'Completed'";
    }
  } else if (show_completed === 'false' || show_completed === false) {
    where += " AND o.status != 'Completed'";
  }
  if (has_transactions === 'true') {
    where += ' AND o.issued_qty > 0';
  }
  if (plan_no) {
    where += ' AND o.order_no LIKE ?';
    params.push(`%${plan_no}%`);
  }
  if (sale_order_no) {
    where += ` AND EXISTS (
      SELECT 1 FROM production_plans pp
      JOIN sales_orders so ON so.id = pp.sales_order_id
      WHERE pp.id = o.production_plan_id AND so.order_no LIKE ?
    )`;
    params.push(`%${sale_order_no}%`);
  }
  if (search) {
    where += ' AND (o.order_no LIKE ? OR o.article LIKE ? OR o.color LIKE ? OR o.customer_name LIKE ?)';
    const t = `%${search}%`;
    params.push(t, t, t, t);
  }

  const allowedSort = ['order_no', 'article', 'color', 'issued_qty', 'completed_qty', 'balance_qty', 'status', 'customer_name'];
  const col = allowedSort.includes(sortBy) ? (sortBy === 'completed_qty' ? 'completed_qty' : `o.${sortBy}`) : 'o.id';
  const ord = sortOrder === 'asc' ? 'ASC' : 'DESC';
  const offset = (page - 1) * limit;

  // Completed Qty on the main list reflects ONLY the measurement stage
  // (the last stage by sequence for the plan) — its cumulative Daily
  // Production output is the source of truth for completed qty.
  const measurementCompletedSql = `
    COALESCE((
      SELECT SUM(t.output_qty)
      FROM production_status_orders pso
      JOIN production_status_transactions t
        ON t.production_status_order_id = pso.id AND t.deleted_at IS NULL
      WHERE pso.production_plan_id = o.production_plan_id AND pso.deleted_at IS NULL
        AND pso.process_stage COLLATE utf8mb4_unicode_ci = (
          SELECT s2.stage_name
          FROM production_plan_stages s2
          WHERE s2.plan_id = o.production_plan_id
          ORDER BY s2.seq DESC, s2.id DESC
          LIMIT 1
        )
    ), 0)`;

  // Rejection for this row (stage) from Daily Production transactions.
  const stageRejectionSql = `COALESCE((SELECT SUM(t.rejection_qty) FROM production_status_transactions t WHERE t.production_status_order_id = o.id AND t.deleted_at IS NULL), 0)`;

  // WIP must match the displayed columns exactly:
  //   Input  = o.issued_qty (stored)
  //   Output = completed_qty (measurement output alias below)
  //   WIP    = Input − Output − Rejection (can be negative, e.g. over-production)
  // Sale order number linked via the production plan.
  const saleOrderNoSql = `(
    SELECT so.order_no FROM production_plans pp
    JOIN sales_orders so ON so.id = pp.sales_order_id
    WHERE pp.id = o.production_plan_id
    LIMIT 1
  )`;

  // Latest Daily Production transaction date for this order (used by the
  // Transaction tab's "Transaction Date" column).
  const transactionDateSql = `(
    SELECT MAX(t.production_date)
    FROM production_status_transactions t
    WHERE t.production_status_order_id = o.id AND t.deleted_at IS NULL
  )`;

  const [rows] = await pool.query(
    `SELECT o.*, ${measurementCompletedSql} AS completed_qty,
       ${stageRejectionSql} AS rejection_qty,
       ${saleOrderNoSql} AS sale_order_no,
       ${transactionDateSql} AS transaction_date,
       (COALESCE(o.issued_qty,0) - ${measurementCompletedSql} - ${stageRejectionSql}) AS balance_qty
       FROM production_status_orders o
       WHERE ${where} ORDER BY ${col} ${ord} LIMIT ? OFFSET ?`,
    [...params, Number(limit), Number(offset)]
  );

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM production_status_orders o WHERE ${where}`,
    params
  );

  return { rows, total };
}

export async function getOrderById(id) {
  const [[row]] = await pool.query(
    `SELECT o.*,
       COALESCE((
         SELECT s.planned_qty FROM production_plan_stages s
         WHERE s.plan_id = o.production_plan_id
           AND s.stage_name COLLATE utf8mb4_unicode_ci = o.process_stage COLLATE utf8mb4_unicode_ci
         ORDER BY s.seq ASC LIMIT 1
       ), 0) AS planned_qty
     FROM production_status_orders o
     WHERE o.id = ? AND o.deleted_at IS NULL`, [id]
  );
  return row || null;
}

export async function createOrder(data, userId = null) {
  const balanceQty = Math.max(0, (parseFloat(data.issued_qty) || 0) - (parseFloat(data.completed_qty) || 0));
  const [result] = await pool.query(
    `INSERT INTO production_status_orders
     (order_no, customer_name, customer_id, article, color, process_stage, issued_qty, completed_qty, balance_qty, uom, status, remarks, production_plan_id, plan_date, created_by, updated_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      data.order_no || null,
      data.customer_name || null,
      data.customer_id || null,
      data.article || null,
      data.color || null,
      data.process_stage || null,
      parseFloat(data.issued_qty) || 0,
      parseFloat(data.completed_qty) || 0,
      balanceQty,
      data.uom || 'Pcs',
      data.status || 'Pending',
      data.remarks || null,
      data.production_plan_id || null,
      data.plan_date || null,
      userId, userId
    ]
  );
  return { id: result.insertId };
}

export async function updateOrder(id, data, userId = null) {
  const balanceQty = Math.max(0, (parseFloat(data.issued_qty) || 0) - (parseFloat(data.completed_qty) || 0));
  const [result] = await pool.query(
    `UPDATE production_status_orders SET
       order_no=?, customer_name=?, customer_id=?, article=?, color=?, process_stage=?,
       issued_qty=?, completed_qty=?, balance_qty=?, uom=?, status=?, remarks=?,
       production_plan_id=?, plan_date=?, updated_by=?
     WHERE id=? AND deleted_at IS NULL AND posted_at IS NULL`,
    [
      data.order_no || null,
      data.customer_name || null,
      data.customer_id || null,
      data.article || null,
      data.color || null,
      data.process_stage || null,
      parseFloat(data.issued_qty) || 0,
      parseFloat(data.completed_qty) || 0,
      balanceQty,
      data.uom || 'Pcs',
      data.status || 'Pending',
      data.remarks || null,
      data.production_plan_id || null,
      data.plan_date || null,
      userId, id
    ]
  );
  return result.affectedRows > 0;
}

export async function deleteOrder(id, userId = null) {
  const [result] = await pool.query(
    `UPDATE production_status_orders SET deleted_at=NOW(), updated_by=? WHERE id=? AND deleted_at IS NULL`,
    [userId, id]
  );
  return result.affectedRows > 0;
}

/** Recalculate order totals from its transactions */
export async function recalcOrderTotals(orderId) {
  const [[totals]] = await pool.query(
    `SELECT
       COALESCE(SUM(input_qty), 0) AS total_input,
       COALESCE(SUM(output_qty), 0) AS total_output,
       COALESCE(SUM(rejection_qty), 0) AS total_rejection
     FROM production_status_transactions
     WHERE production_status_order_id = ? AND deleted_at IS NULL`,
    [orderId]
  );
  const issuedQty = totals.total_input;
  const completedQty = totals.total_output;
  const [[plan]] = await pool.query(`SELECT COALESCE(SUM(planned_qty),0) AS planned_qty FROM production_plan_stages WHERE plan_id=(SELECT production_plan_id FROM production_status_orders WHERE id=? LIMIT 1)`, [orderId]);
  const plannedQty = Number(plan?.planned_qty || 0);
  const balanceQty = Math.max(0, plannedQty - completedQty);
  // Daily Production status: Pending when no output, In-Process once any output
  // is recorded, Completed when output reaches the planned qty.
  let status = 'Pending';
  if (completedQty <= 0) status = 'Pending';
  else if (plannedQty > 0 && completedQty >= plannedQty) status = 'Completed';
  else status = 'In-Process';

  // Don't overwrite status if already posted
  const [[current]] = await pool.query('SELECT posted_at FROM production_status_orders WHERE id=?', [orderId]);
  if (current && current.posted_at) {
    // Posted records still drive linked sales order status.
    await syncLinkedSalesOrderStatus(orderId);
    return;
  }

  await pool.query(
    `UPDATE production_status_orders SET issued_qty=?, completed_qty=?, balance_qty=?, status=? WHERE id=?`,
    [issuedQty, completedQty, balanceQty, status, orderId]
  );

  // Propagate production progress up to the linked sales order.
  await syncLinkedSalesOrderStatus(orderId);
}

// ─── Transactions ────────────────────────────────────────────────────────────

export async function getTransactions({ production_status_order_id, page = 1, limit = 10, sortBy, sortOrder }) {
  const params = [production_status_order_id];
  const where = 't.production_status_order_id = ? AND t.deleted_at IS NULL';

  const allowedSort = ['production_date', 'transaction_no', 'opening_qty', 'input_qty', 'output_qty', 'wip_qty'];
  const col = allowedSort.includes(sortBy) ? `t.${sortBy}` : 't.production_date';
  // Default to chronological (ascending) order so transactions read like a
  // running ledger: earliest day first, latest day last. A tie-break on id keeps
  // same-day rows stable.
  const ord = sortOrder === 'desc' ? 'DESC' : 'ASC';
  const offset = (page - 1) * limit;

  const [rows] = await pool.query(
    `SELECT t.* FROM production_status_transactions t WHERE ${where} ORDER BY ${col} ${ord}, t.id ${ord} LIMIT ? OFFSET ?`,
    [...params, Number(limit), Number(offset)]
  );

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM production_status_transactions t WHERE ${where}`, params
  );

  const [[summary]] = await pool.query(
    `SELECT
       COALESCE(SUM(t.opening_qty), 0) AS total_opening_qty,
       COALESCE(SUM(t.input_qty), 0) AS total_input_qty,
       COALESCE(SUM(t.output_qty), 0) AS total_output_qty,
       COALESCE(SUM(t.rejection_qty), 0) AS total_rejection_qty,
       COALESCE(SUM(t.wip_qty), 0) AS total_wip_qty
     FROM production_status_transactions t WHERE ${where}`, params
  );

  // WIP and Opening are a running balance, not a sum.
  //  - WIP (order level)      = WIP of the LATEST transaction (by date, then id).
  //  - latest_wip_qty         = carry-forward opening for the NEXT new transaction.
  //  - Opening (order level)  = opening of the BEGINNING (earliest) transaction,
  //                             which is 0 for the first day's entry.
  const [[latest]] = await pool.query(
    `SELECT t.wip_qty AS latest_wip_qty, t.opening_qty AS latest_opening_qty
       FROM production_status_transactions t
      WHERE ${where}
      ORDER BY t.production_date DESC, t.id DESC
      LIMIT 1`, params
  );
  const [[beginning]] = await pool.query(
    `SELECT t.opening_qty AS beginning_opening_qty
       FROM production_status_transactions t
      WHERE ${where}
      ORDER BY t.production_date ASC, t.id ASC
      LIMIT 1`, params
  );
  summary.latest_wip_qty = Number(latest?.latest_wip_qty) || 0;
  summary.latest_opening_qty = Number(latest?.latest_opening_qty) || 0;
  summary.beginning_opening_qty = Number(beginning?.beginning_opening_qty) || 0;

  return { rows, total, summary };
}

export async function getTransactionById(id) {
  const [[row]] = await pool.query(
    `SELECT * FROM production_status_transactions WHERE id = ? AND deleted_at IS NULL`, [id]
  );
  return row || null;
}

export async function getNextTransactionNo() {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const prefix = `TXN-${yy}${mm}${dd}-`;

  const [[row]] = await pool.query(
    `SELECT transaction_no FROM production_status_transactions WHERE transaction_no LIKE ? ORDER BY id DESC LIMIT 1`,
    [`${prefix}%`]
  );

  if (!row) return `${prefix}0001`;
  const seq = parseInt(row.transaction_no.substring(prefix.length), 10) + 1;
  return `${prefix}${String(seq).padStart(4, '0')}`;
}

/**
 * Resolve the planned qty for a production status order.
 * `planned_qty` is not a stored column on production_status_orders; it is
 * derived from the matching stage row in production_plan_stages.
 */
async function getPlannedQtyForOrder(orderId) {
  const [[row]] = await pool.query(
    `SELECT COALESCE((
       SELECT s.planned_qty FROM production_plan_stages s
       WHERE s.plan_id = o.production_plan_id
         AND s.stage_name COLLATE utf8mb4_unicode_ci = o.process_stage COLLATE utf8mb4_unicode_ci
       ORDER BY s.seq ASC LIMIT 1
     ), 0) AS planned_qty
     FROM production_status_orders o
     WHERE o.id = ? AND o.deleted_at IS NULL`,
    [orderId]
  );
  return parseFloat(row?.planned_qty) || 0;
}

export async function createTransaction(data, userId = null) {
  // Input qty must always be greater than 0 (output cannot be recorded without input).
  if ((parseFloat(data.input_qty) || 0) <= 0) {
    const err = new Error('Input qty must be greater than 0');
    err.status = 400;
    throw err;
  }

  // Input qty must not exceed the stage planned qty.
  if (data.production_status_order_id) {
    const plannedQty = await getPlannedQtyForOrder(data.production_status_order_id);
    if (plannedQty > 0 && (parseFloat(data.input_qty) || 0) > plannedQty) {
      const err = new Error(`Input qty cannot exceed planned qty (${plannedQty})`);
      err.status = 400;
      throw err;
    }
  }

  // Output qty must not be greater than input qty.
  const openingVal = parseFloat(data.opening_qty) || 0;
  const inputVal = parseFloat(data.input_qty) || 0;
  const outputVal = parseFloat(data.output_qty) || 0;
  const rejectionVal = parseFloat(data.rejection_qty) || 0;
  if (outputVal > inputVal) {
    const err = new Error('Output qty cannot be greater than input qty');
    err.status = 400;
    throw err;
  }
  // Output + rejection must not exceed opening + input.
  if (outputVal + rejectionVal > openingVal + inputVal) {
    const err = new Error('Output + rejection cannot exceed opening + input');
    err.status = 400;
    throw err;
  }

  // Cumulative output qty (all transactions for this order) must not exceed planned qty.
  if (data.production_status_order_id) {
    const plannedQty = await getPlannedQtyForOrder(data.production_status_order_id);
    if (plannedQty > 0) {
      const [[agg]] = await pool.query(
        'SELECT COALESCE(SUM(output_qty), 0) AS total_output FROM production_status_transactions WHERE production_status_order_id = ? AND deleted_at IS NULL',
        [data.production_status_order_id]
      );
      const existingOutput = parseFloat(agg?.total_output) || 0;
      if (existingOutput + outputVal > plannedQty) {
        const err = new Error(`Output qty cannot exceed planned qty (${plannedQty}). Already produced: ${existingOutput}`);
        err.status = 400;
        throw err;
      }
    }
  }

  const transactionNo = data.transaction_no || await getNextTransactionNo();

  const [result] = await pool.query(
    `INSERT INTO production_status_transactions
     (production_status_order_id, transaction_no, production_date, opening_qty, input_qty, output_qty, rejection_qty, wip_qty, uom, remarks, created_by, updated_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      data.production_status_order_id,
      transactionNo,
      data.production_date || new Date().toISOString().split('T')[0],
      parseFloat(data.opening_qty) || 0,
      parseFloat(data.input_qty) || 0,
      parseFloat(data.output_qty) || 0,
      parseFloat(data.rejection_qty) || 0,
      Math.max(0, (parseFloat(data.opening_qty)||0) + (parseFloat(data.input_qty)||0) - (parseFloat(data.output_qty)||0) - (parseFloat(data.rejection_qty)||0)),
      data.uom || 'Pcs',
      data.remarks || null,
      userId, userId
    ]
  );

  // Recalc parent order totals
  await recalcOrderTotals(data.production_status_order_id);

  return { id: result.insertId, transaction_no: transactionNo };
}

export async function updateTransaction(id, data, userId = null) {
  // Input qty must always be greater than 0 (output cannot be recorded without input).
  if ((parseFloat(data.input_qty) || 0) <= 0) {
    const err = new Error('Input qty must be greater than 0');
    err.status = 400;
    throw err;
  }
  // Get the order id before update
  const [[existing]] = await pool.query(
    'SELECT production_status_order_id FROM production_status_transactions WHERE id = ?', [id]
  );
  if (!existing) return false;

  // Input qty must not exceed the stage planned qty.
  const plannedQty = await getPlannedQtyForOrder(existing.production_status_order_id);
  if (plannedQty > 0 && (parseFloat(data.input_qty) || 0) > plannedQty) {
    const err = new Error(`Input qty cannot exceed planned qty (${plannedQty})`);
    err.status = 400;
    throw err;
  }

  // Output qty must not be greater than input qty.
  const openingVal = parseFloat(data.opening_qty) || 0;
  const inputVal = parseFloat(data.input_qty) || 0;
  const outputVal = parseFloat(data.output_qty) || 0;
  const rejectionVal = parseFloat(data.rejection_qty) || 0;
  if (outputVal > inputVal) {
    const err = new Error('Output qty cannot be greater than input qty');
    err.status = 400;
    throw err;
  }
  // Output + rejection must not exceed opening + input.
  if (outputVal + rejectionVal > openingVal + inputVal) {
    const err = new Error('Output + rejection cannot exceed opening + input');
    err.status = 400;
    throw err;
  }

  // Cumulative output qty (excluding this transaction) + new output must not exceed planned qty.
  if (plannedQty > 0) {
    const [[agg]] = await pool.query(
      'SELECT COALESCE(SUM(output_qty), 0) AS total_output FROM production_status_transactions WHERE production_status_order_id = ? AND id <> ? AND deleted_at IS NULL',
      [existing.production_status_order_id, id]
    );
    const otherOutput = parseFloat(agg?.total_output) || 0;
    if (otherOutput + outputVal > plannedQty) {
      const err = new Error(`Output qty cannot exceed planned qty (${plannedQty}). Already produced: ${otherOutput}`);
      err.status = 400;
      throw err;
    }
  }

  const [result] = await pool.query(
    `UPDATE production_status_transactions SET
       production_date=?, opening_qty=?, input_qty=?, output_qty=?, rejection_qty=?, wip_qty=?, remarks=?, updated_by=?
     WHERE id=? AND deleted_at IS NULL`,
    [
      data.production_date,
      parseFloat(data.opening_qty) || 0,
      parseFloat(data.input_qty) || 0,
      parseFloat(data.output_qty) || 0,
      parseFloat(data.rejection_qty) || 0,
      Math.max(0, (parseFloat(data.opening_qty)||0) + (parseFloat(data.input_qty)||0) - (parseFloat(data.output_qty)||0) - (parseFloat(data.rejection_qty)||0)),
      data.remarks || null,
      userId, id
    ]
  );

  // Recalc parent order totals
  await recalcOrderTotals(existing.production_status_order_id);

  return result.affectedRows > 0;
}

export async function deleteTransaction(id, userId = null) {
  const [[existing]] = await pool.query('SELECT production_status_order_id FROM production_status_transactions WHERE id = ?', [id]);
  if (!existing) return false;

  const [result] = await pool.query(
    `UPDATE production_status_transactions SET deleted_at=NOW(), updated_by=? WHERE id=? AND deleted_at IS NULL`,
    [userId, id]
  );

  // Recalc parent order totals
  if (result.affectedRows > 0) {
    await recalcOrderTotals(existing.production_status_order_id);
  }

  return result.affectedRows > 0;
}

export async function getOrderDateSummary(orderId, date) {
  const [[row]] = await pool.query(
    `SELECT
       COALESCE(SUM(CASE WHEN DATE(production_date)=DATE(?) THEN input_qty ELSE 0 END),0) AS planned_qty,
       COALESCE(SUM(CASE WHEN DATE(production_date)=DATE(?) THEN output_qty ELSE 0 END),0) AS output_qty
     FROM production_status_transactions
     WHERE production_status_order_id=? AND deleted_at IS NULL`,
    [date, date, orderId]
  );
  return row || { planned_qty: 0, output_qty: 0 };
}

/** Output qty on one date for a plan's stage (stage defaults to the order's own stage). */
export async function getStageDayOutput(orderId, date, processStage = null) {
  const [[order]] = await pool.query(
    `SELECT production_plan_id, process_stage FROM production_status_orders WHERE id=? AND deleted_at IS NULL`,
    [orderId]
  );
  if (!order) return 0;
  const stage = processStage && processStage !== 'All' ? processStage : order.process_stage;
  const [[row]] = await pool.query(
    `SELECT COALESCE(SUM(t.output_qty),0) AS output_qty
       FROM production_status_orders o
       JOIN production_status_transactions t ON t.production_status_order_id = o.id AND t.deleted_at IS NULL
      WHERE o.production_plan_id = ? AND o.deleted_at IS NULL
        AND o.process_stage COLLATE utf8mb4_unicode_ci = ? COLLATE utf8mb4_unicode_ci
        AND DATE(t.production_date) = DATE(?)`,
    [order.production_plan_id, stage, date]
  );
  return Number(row?.output_qty) || 0;
}

/** Post a Daily Production order - locks it from further editing */
export async function postOrder(id, userId = null) {
  // Check if already posted
  const [[existing]] = await pool.query(
    'SELECT id, posted_at FROM production_status_orders WHERE id = ? AND deleted_at IS NULL', [id]
  );
  if (!existing) return false;
  if (existing.posted_at) {
    throw new Error('This record is already posted');
  }

  const [result] = await pool.query(
    `UPDATE production_status_orders SET posted_at = NOW(), posted_by = ?, status = 'Posted', updated_by = ? WHERE id = ? AND deleted_at IS NULL`,
    [userId, userId, id]
  );

  if (result.affectedRows > 0) {
    await syncLinkedSalesOrderStatus(id);
  }
  return result.affectedRows > 0;
}
