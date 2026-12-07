# Golden Grain integration — review-only foundation

## Status / activation gate
Not live. This version has NO order, invoice, payment or stock posting endpoint.
It is NOT full two-way sync. Confirmed financial posting/crash recovery, mobile
GST-selection UI, assigned-customer/product selectors, reverse master adoption,
and grouped history remain to be implemented before production activation.
No production schema/data was changed. Do not merge/promote as a live connector.

## Staging setup
1. Create isolated copies of both databases. On SuperBoard staging apply
   `superboard-setup.sql` or use Prisma db push with BOTH URL variables overridden.
2. On Golden Grain staging apply migrations0000–0002 if absent, then0003.
   The existing administrator account must precede migration0002.
3. SuperBoard runtime configuration (values must not be committed):
   LEDGER_BRIDGE_INTAKE_ENABLED=false (default; true in staging only),
   LEDGER_SUPABASE_URL (fixed HTTPS Supabase API URL),
   LEDGER_SUPABASE_PUBLISHABLE_KEY (public key, never service-role),
   LEDGER_ALLOWED_ORIGIN (exact HTTPS mobile staging origin).
4. Visit `/integrations/ledger` as fresh active SuperBoard Admin. Map Supabase
   UUIDs to active Employees; item+unit to SKU and explicit conversion factor;
   party names to Customers/Suppliers. Assign Customers to mapped Employees.
   Mapping UI computes normalized JSON-array keys; identity uses raw UUID.
5. Mobile build configuration: VITE_SUPERBOARD_BRIDGE_ENABLED=false (default;
   true in staging only), VITE_SUPERBOARD_URL (HTTPS SuperBoard staging origin).
6. Approved mapped salespeople sign in to drain their own durable outbox. Events
   land in review, not in the financial ledger. Receiving is not posting.
7. Review original invoices, collections, opening stock and tax treatment. No tax
   assumptions are made for old entries. Exclude with a reason or link an existing
   one-line order matching customer, salesperson, date, SKU, converted quantity,
   total and collected amount. Unique linkedOrderId prevents double linking.
   Multi-line/grouped history requires subsequent implementation.
8. Keep production flags OFF until the remaining work passes end-to-end tests.

## Authentication / endpoints
Paths prefix `/api/integrations/ledger/`:
- GET catalog/status; POST events: verify Supabase bearer via /auth/v1/user, fresh
  approval query, active Employee mapping. Own creator only. Catalog only assigned
  active customers and active products, no product costs. Requests max64KB.
- GET/POST mappings; GET review; POST reconcile: fresh active SuperBoard Admin
  session, same-origin writes. Mobile bearer never grants administrator access.
- OPTIONS exact-origin CORS; no shared secret in browser; no wildcard credentials.
- Intake defaults503. Version+digest repeats replay idempotently; changed content
  at the same version or older versions409. Linked/excluded records need audited
  amendment; they cannot be silently overwritten.

## Source durability / restrictions
Migration0003 adds fields and transactional BEFORE-trigger outbox capture for
INSERT/UPDATE/DELETE; old rows are backfilled historical=true. No HTTP/database
network hook runs inside the transaction. Entry creator/ID become immutable.
Approved staff read own entries only, administrator reads all. Outbox SELECT and
ack RPC require approved owner. Each staff member must sign in to send their jobs;
inactive/departed users need a future administrator migration workflow.
Failed HTTP leaves jobs pending. Lost acknowledgement resends identical revision
and payload. Deleted/reviewed finance records never post a blind reversal.

## Tax / quantities
Supported API modes inclusive/exclusive/exempt/non_gst/unknown; explicit rate.
This is arithmetic, not an authoritative GST classification engine. HSN,
packaging, effective date and place of supply must be reviewed before posting.
No blanket food GST rate and no retroactive GST recalculation. Whole SuperBoard
stock-unit conversion is required; fractional quantities are never rounded.

## Validation
- Both TypeScript checks and production builds passed. Initial concurrent
  SuperBoard build exhausted resources; serial retry with DB stopped passed.
- Isolated port5440 tests: revision races, retries, assignment/approval rejection,
  flag-off rejection, arithmetic, no financial/stock writes.
- In-memory Postgres: all migrations, own-row RLS, approval guard, immutable owner,
  create/update/delete capture, acknowledgement ownership.
- HTTP/browser:503 disabled,401 unauthenticated,403 Staff,200 Admin,403 foreign
  origin, reconciliation UI desktop/mobile, zero JS errors.
- Golden Grain17tests passed (including3delivery retry tests).
