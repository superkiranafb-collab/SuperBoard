# Golden Grain / SuperBoard bridge — local release candidate, NOT LIVE

## Implemented workflows
- Approved Supabase owner → active Employee mapping; fresh owner approval on delivery, assigned active customers/own sales, explicit `canPurchase: true` procurement grant. Procurement grant covers all purchase documents; financial commands still require the owner's linked entry.
- Transactional source outbox and immutable later-payment queue. Stable IDs, audit conflicts, retry safety, no external LLMs. SuperBoard wins linked mobile edits.
- Atomic single-line sales/purchase receipt, invoice, initial collection/disbursement and stock. Numbered invoices wait for explicit complete-invoice finalisation (durable closure command captures the source revisions; later changes require renewed finalisation): mobile Finalize invoice or administrator selected group → one document with multiple lines. Unnumbered submissions post individually.
- Later customer collections and supplier disbursements, locked balance, overpayment rejection, separate payment rows, no stock effects.
- Full-document reversal with confirmed physical stock return and actual customer refund/supplier repayment. Original evidence remains; negative payment entry offsets actual original payments, source is cancelled, reversal snapshot retained. Never use cancellation as a substitute for a refund that has not occurred.
- Audited administrator amendments, including partial returns: load complete bill, supply replacement lines, confirm physical inventory and actual payment/refund difference. Optimistic version checks, current mapping/assignment/stock checks, delta-only stock/payment effects, immutable previous-document snapshot. Party changes or documents already carrying native SalesReturn records require manual reconciliation rather than conflicting second adjustments. This workflow does not create a statutory GST credit-note document.
- Complete historical invoice matching for sales and purchases, one document claim, no financial/stock writes. Missing evidence or unmatched history stays in review, never fabricated or auto-posted.
- Canonical read-only mobile financial rows from SuperBoard (including native ERP documents); exact-cent invoice/payment allocation, assigned-customer scope and source/canonical separation. Home/ledger/party totals use canonical rows when bridge enabled. Original source/history remains a separate audit panel, not double-counted. Authoritative warehouse stock includes native inventory movements and units; sales-only users do not receive purchase costs/margins. No synthetic canonical row can be edited via the mobile source form.
- Scheduled server-side queue worker delivers entries, customer/supplier payment commands and durable explicit invoice closures without an open mobile app. Durable issue list and rotating cursors avoid permanent starvation; revoked approval/inactive employee is quarantined for deliberate review, not impersonated.
- Native linked sales cannot be directly cancelled/deleted; received/paid/linked purchases cannot be hard-deleted. Audited integration workflows are required.

## Deployment/configuration — NOT performed
1. Paired isolated staging databases first; do not reset, seed or test against production. Override BOTH Prisma URLs for tests.
2. Apply backend `superboard-setup.sql`, then `procurement-upgrade.sql`, then `workflow-upgrade.sql` once, or apply reviewed equivalent schema migration to a staging copy. Upgrade scripts contain no business data. Reconcile historical supplier payments before treating legacy `paidAmount=0` as a balance.
3. Mobile requires existing migrations 0000–0002 plus 0003 outbox, 0004 payment queue, 0005 durable invoice closure and 0006 least-privilege queue grants. Original migration 0002 owner handling must be reviewed against the selected test owner; do not recreate the completed hosted login setup.
4. Server settings, stored only in hosting secrets/environment:
   - `LEDGER_BRIDGE_INTAKE_ENABLED=false`, `LEDGER_FINANCIAL_POSTING_ENABLED=false` until staged acceptance.
   - `LEDGER_CUTOVER_DATE`: reviewed business cutover date.
   - `LEDGER_SUPABASE_URL`: exact project HTTPS origin.
   - `LEDGER_SUPABASE_PUBLISHABLE_KEY`: public project key for user verification.
   - `LEDGER_ALLOWED_ORIGIN`: exact mobile origin.
   - `LEDGER_SUPABASE_SERVICE_ROLE_KEY`: SERVER ONLY, for scheduled queue delivery; never VITE-prefixed, logged or committed.
   - `CRON_SECRET`: random secret at least 32 characters. Worker accepts standard Vercel cron Bearer authorization. `LEDGER_WORKER_SECRET` is an alternative for an external authenticated scheduler.
5. `vercel.json` schedules `/api/integrations/ledger/worker` every five minutes. This frequency requires a supporting Vercel plan; otherwise use an external scheduler with the same Bearer secret. The worker is gated OFF by default; configuring a schedule is not proof it has run.
6. Mobile build settings: `VITE_SUPERBOARD_URL`, `VITE_SUPERBOARD_BRIDGE_ENABLED=false` initially; existing test-mode guard prevents pointing an enabled test ledger at production. Do not bypass it. Use the selected golden-daily-whisper test project and separately hosted SuperBoard test backend.
7. Administrator `/integrations/ledger`: map identity UUID, product+unit (explicit unitFactor), customer/supplier. Review product HSN/GST and assign customers. Food GST rates are NOT universally hardcoded; SKU catalogue and invoice evidence must be reviewed.
8. Hosted paired acceptance before production cutover: both directions, partial/full collections, sale/purchase multi-line invoice, physical partial return, refund, amendment conflict, historical match/mismatch, reassignment, approval revocation, browser closed and scheduled delivery/retry. Historical exceptions require actual original invoices/opening balances/collections evidence.

## API
`/api/integrations/ledger/`:
- Supabase bearer: GET catalog/status/documents/purchases/shared-ledger; POST events/finalize-invoice/payments.
- Active SuperBoard administrator, same-origin writes: mappings/review, historical groups, post-group, reverse, amend; GET amendment-context and delivery-issues.
- Worker GET: server scheduler Bearer secret only; no user secret in browser. Intake gate still enforced. Approval and employee activity rechecked per job.
- Body limit64KB; exact-origin CORS; no wildcard credential sharing. Unknown mappings/tax/cutover/unsupported operations stay review-only.
- Read endpoints paginate100 documents, mobile refreshes30seconds while open. Worker pages50 pending jobs per queue per invocation and cycles after reaching the end. Network outages can leave a visible last snapshot; authorization denial clears the protected snapshot on refresh.

## Validation
`node scripts/tests/run-isolated-ledger.mjs`: loopback-only disposable PostgreSQL suite covering posting, history, collections, procurement, reversals, grouped invoices, background worker, audited amendments/partial refund returns, canonical projection, sequential additive SQL and mobile queue/RLS policies. Injected failures verify atomic rollback. No interactive Prisma transactions.
Mobile: 37 tests /8 files, TypeScript check and Vercel-targeted staging build. Backend optimized build with both DB URLs overridden to loopback. See `/home/user/ledger-final-*.log` for latest local verification logs.

## Release boundary
No production writes, push, deployment or activation was performed. Additive payment/invoice queue migrations and explicit queue privilege hardening were applied only to the selected golden-daily-whisper test project; fresh metadata verified RLS, no anonymous/staff TRUNCATE, no staff UPDATE and zero queued business commands. Hosted paired acceptance and evidence-based historical reconciliation are still release gates; publishing alone does not establish a verified live connection. Statutory credit-note/e-invoice compliance, universal background synchronisation of arbitrary Supabase tables and unattended resolution of ambiguous historical evidence are not provided by this bridge.
