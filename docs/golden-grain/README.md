# Golden Grain inside SuperBoard — native workspace v1

## Delivered source
- /golden-grain: native dashboard, sales/purchases/payment registers, stock and invoice balance views, search, 30-second visible-tab refresh and manual refresh.
- /golden-grain/sale and /golden-grain/purchase embed existing native SuperBoard forms; no external ledger or sync queue used.
- Native payment and return screens linked; all source document links point to existing SuperBoard records.
- Sidebar navigation, white responsive surfaces; no chart dependency added.
- Access re-reads active user/role from DB. Initial access limited to Admin/Manager/Accounts. Staff is intentionally blocked until owned/assigned-customer scope is completed and tested, not given broad access to finance registers.
- No schema migration, history import, seed or database writes performed to deliver this module. Both database environment URLs overridden to closed localhost port during build. No production DB test calls.

## Apply in Windows
Copy src folder into Documents/GitHub/SuperBoard, replacing matching files. Confirm feature/golden-grain-review-bridge branch (NOT main). Commit and push only listed patch files. Open /golden-grain on feature preview after READY. Do not promote production yet.

## Important limitations / next launch gates
This is an initial native workspace, NOT complete acceptance of the requested fully-functional migration. Existing business forms/actions are reused unchanged. Their accounting/stock transaction validation, duplicate/retry protection, tax handling, unit behavior, payment/return semantics and permissions must be audited and hardened before launch. In particular legacy createOrder uses sequential non-atomic document and stock writes, a form-level tax percentage and a manually selected payment status. Do not mistake those for verified atomic invoicing/collections or per-line GST compliance.

No historical data has been transferred. Invoice aggregates reflect the existing SuperBoard invoice values, not independently reconciled historical balances. Register lists are explicitly limited to 100 records and link to full native registers. Supplier paid totals are sums of recorded payment rows, not proof of historical settlement. No offline entry support delivered.

Remaining: quick-entry UX equivalent to Golden Grain; safe atomic native write service with idempotency and audited amendments; assigned-customer staff identity/ownership enforcement throughout reachable modules and actions; supplier payments/returns workflow acceptance; all tax and unit cases; source-evidence history reconciliation and migration; complete isolated hosted regression, then explicit production rollout. Keep the separate Golden Grain app unchanged until reconciliation/cutover is approved. Never leave mobile sync posting the same entries during native cutover.

Validation: full Next production build PASS before refresh component addition; TypeScript noEmit PASS after addition. No database-backed or hosted acceptance claimed. Do not enable production merely because a build passes.
