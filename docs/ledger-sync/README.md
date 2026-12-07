# Golden Grain / SuperBoard integration — staging release

## Current capability (NOT LIVE)
- Supabase bearer+fresh approval verification and active Employee mapping.
- Assigned-customer and mapped-SKU catalog; mobile selection refreshes30seconds.
- Durable transactional outbox; retries identical revisions; stale jobs may be
  acknowledged; posting failures remain queued while later jobs may proceed.
- New single-line sales can create a confirmed order, line, invoice, collection,
  and stock deduction in ONE atomic PostgreSQL statement. No interactive Prisma
  transaction. Failure rolls everything back. Feature gates default OFF.
- GST inclusive/exclusive/exempt/non-GST input; SKU-approved rate validation.
  Source amount/rate remain GROSS; original input mode is stored. Exclusive entry
  is normalized to inclusive for API posting and inputTaxMode retained in payload.
- SuperBoard wins post-link mobile changes; rejected mobile payload is audited in
  LedgerConflict. The original financial records are not silently overwritten.
- Read-only canonical SuperBoard sales/collections view in mobile Ledger, updated
  every30seconds while open. It is separate from mobile-only ledger aggregates.
- Complete historical invoice groups may link to existing orders after customer,
  salesperson, date, SKU/quantity totals and collections match. One atomic claim
  prevents two groups claiming the same order. No new stock/payment impact.

## Important remaining gaps — not full two-way editing
- Purchases, returns, amendments, payment additions after initial posting and
  historical records without matching SuperBoard orders still need controlled
  workflows. They do NOT automatically post in this version.
- Mobile ledger totals are not replaced by the canonical SuperBoard view; source
  party/stock calculations and all ERP modules are not fully bidirectionally mirrored.
- No always-on server webhook/scheduler is configured: delivery runs while the
  mapped user's app is open/online. Inactive/departed users' historical jobs need
  a separate administrator migration workflow.
- Mobile post-link edits are audited and lose to SuperBoard; they are not an
  approved amendment workflow. Server data is visible separately, not written
  destructively into the original mobile ledger.
Do not call this full two-way sync or enable it in production as such.

## Database / staging setup — live systems unchanged
1. Create staging copies of BOTH databases. Do not run reset commands on live.
2. SuperBoard staging: apply `superboard-setup.sql` once on a clean database copy
   without the integration tables; or Prisma db push with BOTH DB URLs overridden.
3. Golden Grain staging: migrations0000–0002 must already be present, then apply
   `drizzle/migrations/0003_superboard_bridge.sql`. The existing owner must precede
   migration0002. Migration0003 captures old entries as historical and tightens RLS.
4. SuperBoard runtime settings (do not commit actual values):
   LEDGER_BRIDGE_INTAKE_ENABLED=false (true on staging only)
   LEDGER_FINANCIAL_POSTING_ENABLED=false (true on staging only after mapping)
   LEDGER_CUTOVER_DATE=YYYY-MM-DD (reviewed go-live date; older rows never autopost)
   LEDGER_SUPABASE_URL=fixed HTTPS Supabase API URL
   LEDGER_SUPABASE_PUBLISHABLE_KEY=public key (NEVER service role)
   LEDGER_ALLOWED_ORIGIN=exact mobile staging origin
5. Mobile BUILD settings:
   VITE_SUPERBOARD_BRIDGE_ENABLED=false (true in staging only)
   VITE_SUPERBOARD_URL=HTTPS SuperBoard staging origin
6. As SuperBoard Admin visit `/integrations/ledger`. Map UUID→Employee;
   item+unit→SKU with explicit unitFactor; party→Customer/Supplier. Customer must
   be assigned to Employee. Review SKU HSN/GST and unit conversion before posting.
   Fractional quantities must map to whole stock units, never be rounded.
7. Use known staging users to test inclusive/exclusive sales, unpaid/full/partial
   collection, retry, stock shortage, reassignment, grouped history and conflicts.
8. Do NOT enable production until the remaining gaps above are resolved and
   original historical invoices/opening stock/collections have been reconciled.

## API contract
Prefix `/api/integrations/ledger/`:
- GET catalog/status/documents, POST events: approved mapped Supabase bearer only.
  Documents are cursor-paginated100 rows, restricted to currently assigned active
  customers and the mapped salesperson. No product costs are exposed.
- GET/POST mappings, GET review, POST reconcile/group-history: fresh active
  SuperBoard Admin only, same-origin writes. Each payload max64KB.
- Events: own creator; strict dates/types; immutable revision+digest; repeat is
  idempotent; older revisions409. Historical flag is sticky across revisions.
- Unknown tax/mapping, pre-cutover dates, stock shortage and unsupported operations
  remain review-only. No false success implies financial posting.
- OPTIONS exact-origin CORS, no wildcard credentials/shared browser secret.

## Validation
Both TypeScript checks; mobile19tests including rendered tax/customer form;
Postgres posting tests (concurrent replay, one collection/stock deduction,
GST split, insufficient stock no-op, injected invoice failure full rollback,
SuperBoard-wins conflict audit); grouped-history match and zero stock effects;
in-memory RLS/trigger/outbox tests; initial API/UI permission checks.
Production builds must pass on final source before merging.
