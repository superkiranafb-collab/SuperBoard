# Native SuperBoard sales safety update — preview only

Preserves the SuperBoard order form workflow and labels. Applies to both /sales/new and embedded /golden-grain/sale, since both use createOrder. No schema migration required.

Changes:
- One parameterized PostgreSQL statement writes order, line items, invoice, actual initial payment and stock. Statement failure rolls everything back. No interactive $transaction.
- Per-form UUID and per-user deterministic order identity prevent duplicate retry posts; changed payload reusing the key is rejected.
- Active user and current role rechecked from DB, including in SQL. Initial release permits Admin, Manager, Accounts only. Sales/Staff native posting is intentionally blocked pending explicit employee/assignment authorization, not silently allowed global access.
- Customer/product/salesperson activation checked under locks; product locks ordered; enough stock required for all lines.
- Positive integer stock quantities, positive finite prices, finite bounded tax/discount, valid calendar dates, supported state and method checked server-side. Cancelled orders cannot be created with deducted stock.
- Explicit inclusive/exclusive/non-tax treatment; no default 18%. Taxable orders must match every selected product master GST rate. Mixed-GST-rate bills currently rejected, not guessed. Non-tax treatment is an explicit user assertion, not a determination of legal eligibility.
- Received amount required; zero is explicit credit. Actual Payment record for positive receipt. Payment status computed from receipt, never trusted from manually selected status. Overpayment and Credit-with-collection rejected.
- Money rounded at line level; UI and server use same line calculations. Snapshot of actor, units, rate, discount and tax treatment stored in order notes. Saved order subtotal is post-discount/ex-tax; discount column zero avoids double subtracting; original discount retained in snapshot.
- Expected delivery date retained. Quantity starts blank. Product selector displays stock unit. Native numbers use unique hash suffix rather than count-based numbering; numbering sequence policy needs business review before production.

Validation:
- Isolated in-memory PostgreSQL/PGlite only, local port 5440. Both database URLs overridden. Concurrent same-request retry creates one order/invoice/payment; stock deducted once. Inclusive and exclusive GST totals, credit/no payment, overpayment/invalid quantity/GST mismatch/insufficient stock, inactive user rejection PASS. Trigger-injected invoice insertion failure rolls back order and stock PASS. Expected constraint/trigger errors in test logs are deliberate assertions.
- Final full Next production build PASS with BOTH database URLs overridden to closed local build endpoint. No production DB writes.

Install:
Copy src into Windows Documents/GitHub/SuperBoard, replacing matching files, on feature/golden-grain-review-bridge ONLY. Optional docs/scripts files are supporting evidence. Review 3 modified application files and 1 new service file. Commit and push; inspect READY preview. Do not merge/promote, run production test entries, seed, or execute SQL.

Not a complete application release:
Legacy later-payment handling, payment edits/deletion, quote/proforma-to-order placement, purchases/receiving, supplier payments, returns/amendments and all other write paths still need comparable audits and tests. Staff assignment/own-record scoping and mixed-rate GST support incomplete. No offline support or historical migration completed. This patch does NOT make all modules production-ready. Native workspace overview remains preview-only. Keep separate Golden Grain sync OFF to avoid dual entry. Reconcile history, audit every remaining path and complete hosted acceptance before live operations.
