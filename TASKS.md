# TASKS

## Phase 1 — Shell & RBAC ✅
- [x] 12-role permission matrix, server-side enforcement (actions + pages)
- [x] Sidebar RBAC sections, settings link gated
- [x] BUILD_STATUS.md / TASKS.md

## Phase 2 — CRM ✅
- [x] Prisma: Lead, LeadActivity (+ indexes)
- [x] Leads list (search/filter/pagination/KPIs), new, detail, edit, delete (confirm)
- [x] Pipeline Kanban drag & drop with server-side stage validation
- [x] Activity timeline: add/complete/delete
- [x] Convert lead → customer (Won) with activity log

## Phase 3 — Quotations ✅
- [x] Prisma: Quotation, QuotationItem
- [x] Builder with live totals; list with status chips; detail with print
- [x] Draft→Sent→Approved/Rejected (approver-gated)→Converted
- [x] Convert → sales order + invoice + stock decrement + ledger row

## Phase 4 — Inventory & purchasing
- [x] InventoryTransaction ledger table
- [ ] Sales/purchase flows write ledger rows (carried)

## Phase 5 — Manufacturing ✅(core)
- [x] Prisma: Bom, BomComponent, ProductionOrder, MaterialIssue, QualityInspection
- [x] BOM CRUD + costing rollup + margin; approve gated to Admin/Manager
- [x] Production orders: 8-stage pipeline UI, stage machine with guards
- [x] BOM material issue: scrap-aware requirement, stock-shortage hard stop, stock decrement, ledger
- [x] QC pass/fail + reason; finished-goods receipt increments stock + ledger
- [ ] Actual vs estimated costing variances (carried)
- [ ] Capacity planning / scheduling (carried)

## Phase 6 — Distribution — NOT STARTED
- [ ] Super Stockist → Distributor → Retailer hierarchy, allocation, collections, territory scoping

## Phase 7 — Reports, analytics, testing
- [x] Build + typecheck + scripted E2E (rows cleaned up)
- [ ] Automated tests (no runner in repo yet)
- [ ] GST/aging statutory reports; PDF engine for quotations/orders
- [ ] CSV export buttons on new module tables
