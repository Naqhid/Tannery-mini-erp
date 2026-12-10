import { Router } from 'express';
import { validatePagination } from '../middleware/validators.js';
import { requireRole } from '../middleware/auth.js';
import * as inv from '../controllers/reports/inventoryReportController.js';
import * as prod from '../controllers/reports/productionReportController.js';
import * as sales from '../controllers/reports/salesReportController.js';
import * as cost from '../controllers/reports/costingReportController.js';

const router = Router();

// ─── Inventory Reports ───────────────────────────────────────────────────────
router.get('/inventory/filters', inv.filters);
router.get('/inventory/stock-summary', validatePagination, inv.stockSummary);
router.get('/inventory/stock-valuation', validatePagination, inv.stockValuation);
router.get('/inventory/warehouse-closing-stock', validatePagination, inv.warehouseClosingStock);
router.get('/inventory/grading-report', validatePagination, inv.gradingReport);
router.get('/inventory/grading-articles', inv.gradingArticles);
router.get('/inventory/putaway-report', validatePagination, inv.putawayReport);
router.get('/inventory/putaway-racks', inv.putawayRacks);
router.get('/inventory/dispatch-report', validatePagination, inv.dispatchReport);
router.get('/inventory/dispatch-parties', inv.dispatchParties);
router.get('/inventory/receipt-register', validatePagination, inv.receiptRegister);
router.get('/inventory/issue-register', validatePagination, inv.issueRegister);
router.get('/inventory/stock-movement', validatePagination, inv.stockMovement);
router.get('/inventory/stock-ledger', validatePagination, inv.stockLedger);
router.get('/inventory/delivery-challan', validatePagination, inv.deliveryChallanReport);
// Admin-only, read-only diagnostic — flags cross-table stock discrepancies.
router.get('/inventory/consistency-check', requireRole('admin'), inv.consistencyCheck);

// ─── Production Reports (Plan + Actual) ──────────────────────────────────────
router.get('/production/filters', prod.filters);
router.get('/production/plan-summary', validatePagination, prod.planSummary);
router.get('/production/plan-vs-actual', validatePagination, prod.planVsActual);
router.get('/production/plan-status', validatePagination, prod.planStatus);
router.get('/production/order-plan', validatePagination, prod.orderProductionPlan);
router.get('/production/daily-output', validatePagination, prod.dailyProductionOutput);
router.get('/production/stage-wise', validatePagination, prod.stageWiseProduction);
router.get('/production/wip', validatePagination, prod.productionWip);

// ─── Sales Order Reports ─────────────────────────────────────────────────────
router.get('/sales/filters', sales.filters);
router.get('/sales/summary', validatePagination, sales.summary);
router.get('/sales/fulfillment', validatePagination, sales.fulfillment);
router.get('/sales/open', validatePagination, sales.open);
router.get('/sales/production-tracking', validatePagination, sales.productionTracking);

// ─── Stage Costing Reports ───────────────────────────────────────────────────
router.get('/costing/filters', cost.filters);
router.get('/costing/wip-cost-sheet', validatePagination, cost.wipCostSheet);
router.get('/costing/full-order-cost-sheet', validatePagination, cost.fullOrderCostSheet);
router.get('/costing/stage-cost-summary', validatePagination, cost.stageCostSummary);
router.get('/costing/wip-cost-summary', validatePagination, cost.wipCostSummary);
router.get('/costing/standard-vs-actual', validatePagination, cost.standardVsActual);

export default router;
