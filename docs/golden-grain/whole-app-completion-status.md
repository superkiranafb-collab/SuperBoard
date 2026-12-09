# SuperBoard whole-app completion and release gates

## Scope
Finish the existing SuperBoard workflows, including Golden Grain as a native workspace, one login and database. Do not substitute separate quick-entry workflows. No production promotion or historical migration is authorized by this checklist. The separate mobile sync stays OFF.

## Current verified baseline
- Native workspace overview: Preview commit 27fe6ed; read-only dashboard verified by user screenshots. Company-wide records, not reconciled Golden Grain history.
- Native sales safety: Preview commit 460445f; isolated posting/retry/rollback tests pass; hosted form and 0%-tax calculation inspected only. No hosted test order posted.
- Native later payments: Preview commit 981601f; isolated concurrency/rollback tests pass; hosted Add Payment method selector inspected only. No hosted test receipt posted.
- Current local whole-app change: getSession resolves the signed account ID against current database role/active state. All existing consumers of getSession receive current DB-backed identity, not the cookie's old role. Missing, inactive, deleted and unknown-role users rejected. Middleware allows login to render even with an otherwise valid cookie, avoiding disabled-account login/dashboard redirect loops. Permission checks are still required by each route/action; this is not proof every endpoint is guarded.

## Latest local native workflow implementation
Native purchase bills, one-time paid/free-stock receiving, supplier payments, manufacturing material issue/receipt with inspection gates, order cancellation/status transitions, constrained sales-return receipt, quotation/proforma conversion, payment reversal, journaled stock opening/adjustments, and atomic CRM lead-to-customer conversion are implemented locally. Purchase, manufacturing, sales-lifecycle (including a concurrent cancellation-versus-customer-payment race), current-user, native-sale and native-payment suites all PASS on fresh isolated memory-only databases. TypeScript and the final complete Next production build PASS. These changes are not deployed or hosted-accepted. See purchase-workflow-update.md for purchasing limits.

Quotation and proforma conversions now share one atomic source-lock/stock/order/invoice/source-link path. Concurrent/repeat conversion and invoice failure rollback tests pass. Conversion deliberately blocks expired/unapproved, paid proforma, inconsistent legacy totals and any GST rate that does not match every product master. Hosted acceptance remains pending.

Sales cancellation is now conditional, all-or-nothing, journaled and retry-safe; only unpaid and unfulfilled orders without payment, returns, delivered dispatch, production or bridge activity may cancel. Orders cannot be physically deleted. Statuses advance one step; shipped/delivered require linked challans. Requested returns derive value from the originating order, can only be received against original quantities, restore stock once, and cannot be mislabeled Refunded. Customer payment reversal/credit notes remain absent.

Manufacturing requires an approved BOM; material issue is a single stock+issue+journal posting, with fractional base-stock requirements rejected rather than rounded. Finished QC pass gates production completion, and only one whole-unit finished-goods receipt no greater than order quantity posts. This does not implement waste, yield variance, costing or multiple run accounting.

## Module acceptance register
Nothing marked pending below is accepted just because it compiles or has a sidebar link.

| Module | Evidence / current status | Required before release |
|---|---|---|
| Authentication, users, profile, settings | Shared identity fix tested locally; login exists | Hosted stale-session/demotion/logout tests; production signing-secret validation; login abuse controls; password/session revocation policy; audit user administration |
| Dashboard, search, map | Existing pages; Golden Grain screenshot verified | Reconcile KPI formulas; role/ownership scoping; timezone/date ranges; map-provider failure behavior |
| Golden Grain overview | Preview verified, company-wide | Explicit business-specific filtering policy; reconciled opening/history balances; distinguish invoice receivables from ledger history |
| Sales/order creation | Atomic native service and first-time inline customer persistence/reselection tests PASS | Hosted disposable end-to-end test; mixed-rate GST; staff assignment; integer vs fractional stock policy; numbering policy; robust form error display |
| Order status/cancellation/deletion | Local cancellation/status safety tests PASS; orders now retained permanently | Preview acceptance; nuanced dispatch/return workflows and audited financial reversal policy |
| Invoices/proforma/quotations | Local atomic shared quote/proforma conversion and rollback tests PASS; ordinary creation/prints not fully accepted | Preview acceptance, strict creation validation, legacy rate policy, PDF/print coverage and customer credit/reversal |
| Collections/payments | Atomic collections and local negative audit-receipt reversal tested for duplicate/concurrency/rollback; Preview method selector verified | Preview acceptance; reconcile older paidAmount; return-credit linkage, accounting policy and ownership-aware staff collections |
| Customers/suppliers/CRM/pipeline | Atomic repeat-safe lead-to-customer conversion tested; other CRUD remains mostly legacy | Preview acceptance, complete CRM input/transition/ownership validation, dependencies and master-data archival |
| Purchase bills | Local atomic service and explicit GST/base-unit/integer validation; isolated tests PASS | Explicit tax mode/rate; integer/conversion policy; fixed rounding; idempotent creation; validated positive totals/active masters; supplier bill duplicate policy |
| Purchase receipt | Local one-time claim + paid/free stock + journal; concurrency and forced-failure tests PASS | Validate active products and all quantities/free quantities; concurrency/deadlock retry; lot/unit conversion; atomic stock transaction evidence |
| Supplier payments | Local native form/service, concurrency/overpayment/rollback tests PASS; not hosted-accepted | Atomic native supplier collection/payment service; duplicate/overpayment protection; payable reconciliation; reversal and permission tests |
| Inventory/SKU/categories | Local atomic opening-stock/product create and journaled adjustments tested; edits no longer mutate stock; product delete archives | Preview acceptance, valuation method, GST master audit, fractional unit policy, category/product ownership/archive review |
| Sales returns | Local derived-value/request validation and atomic one-time receipt tests PASS; concurrent over-return denied | Preview acceptance; customer credit/refund ledger and full partial-return acceptance |
| Delivery challans/dispatch | Existing forms/status actions | Source-order quantities/customer checks; repeat dispatch protection; legal transitions, role restrictions and print tests |
| Manufacturing/BOM/production/QC | Local approved-BOM, atomic issue/receipt, QC transition and rollback suite PASS | Preview acceptance; fractional base-stock config, waste/yield/cost reconciliation and broader BOM validation |
| Employees/attendance | Existing CRUD and attendance actions | Role tests, duplicate day records, date validation, employee-linked ownership model and archive tests |
| Finance/expenses | Shared collection hardened; other actions unaccepted | Validated expense posting/correction, receivable/payable reconciliation, period boundaries and audit trail |
| Reports/export | Existing pages | Match invoice/payment/stock sources exactly; tax/discount round-trip; date and permissions tests; exports reconcile to screens |
| Import/Excel/PDF/documents/images | Prior import tests exist; not revalidated for full release | Preview/commit idempotency, strict validation, access controls, safe file handling, failure rollback, template/export round trips and storage configuration |
| AI/external integrations | Existing routes; external configuration not accepted | Credential isolation, explicit provider configuration, authorization, timeout/error/rate-limit behavior; no invented accounting writes |
| Ledger bridge/history import | Earlier isolated sync tests exist; separate posting stays OFF | No double posting; explicit migration/reconciliation and cutover approval, mapping review, documented recovery |
| Operations/release | Preview only | Fresh isolated DB install, backup/restore rehearsal, migration review, error telemetry, role-matrix tests, user acceptance, rollback and explicit production promotion approval |

## Execution order
1. Shared session/authorization foundation; action and API permission inventory.
2. Purchase bill validation, stock receipt and supplier payments.
3. Sales/order cancellation, returns and lifecycle safety (locally hardened; hosted acceptance pending); quotation/proforma atomic conversion now implemented; customer credit-note/return linkage remains.
4. Inventory journal and manufacturing/QC atomicity (local core posting paths hardened; yield/cost validation remains).
5. CRM/master data, employees/attendance, dispatch, imports/documents and settings.
6. Dashboard/reports reconciliation and external integration checks.
7. Whole-app browser acceptance, backup/restore, historical migration plan and approved cutover.

## Definition of accepted
For every write path: validated inputs and current active authorization; allowed ownership and lifecycle transition; all-or-nothing accounting/stock changes; duplicate retry safe; concurrent requests safe; visible errors; audit/receipt evidence; read/report/print agreement. Test allowed and denied roles via direct server requests, not only hidden sidebar links. Verify happy path, malformed data, stale state, double submit, concurrency and injected persistence failure. Existing production/business data must not be test fixtures.

## Local tests in latest run
- current-user.ts PASS: missing/account-not-found, DB role/name refresh, Admin-to-Sales demotion loses settings/finance access, inactive/unknown-role/deleted rejection.
- native-sale.ts PASS regression: concurrent retry once, initial collection, inclusive/exclusive tax, invalid/overpayment/GST mismatch/stock failures, forced invoice failure rollback, inactive actor.
- native-payment.ts PASS regression: retry once, payload mismatch, distinct concurrent overpayment, invalid/credit/sub-cent/date rejection, forced receipt failure rollback, final invoice/order status and receipt sum, inactive actor.
- native-purchase.ts PASS: concurrent bill retry, mismatch rejection, forced item-write rollback, once-only free+paid stock and journal, concurrent supplier overpayment guard, payment rollback and receipt sum.
- native-crm.ts PASS: repeat/concurrent lead conversion, linked customer/activity, Lost/inactive actor rejection, forced activity rollback.
- native-inventory.ts PASS: atomic product/opening stock, duplicate retry, adjustment idempotency, underflow/permission and injected rollback.
- native-payment-reversal.ts PASS: concurrent reversal cap, negative audit payment receipt, invoice/order recomputation, retry, trigger rollback, exhausted original and inactive actor rejection.
- native-document-conversion.ts PASS: quote/proforma duplicate race produces one order/invoice/stock deduction, source status link, GST/source total validation, forced invoice failure rollback, paid proforma and inactive actor rejection.
- native-manufacturing.ts PASS: repeated/concurrent BOM issue, stock/journal atomicity, injected failures, authorization and approved BOM, QC gate, one-time capped output receipt.
- native-sales-lifecycle.ts PASS: concurrent cancellation with exact reversal journal, forbidden physical deletion/status skipping, challan gate, concurrent return caps and atomic return receipt.
- Database was fresh memory-only localhost5440, both DB URLs explicitly overridden, then stopped/discarded; no hosted financial rows written.

- Final full Next production build PASS with both DB URLs overridden to a closed localhost build endpoint.

## Limits of this document
This is a working release register, not certification of completion. The local session and workflow fixes are not deployed yet. Hosted behavior is only verified where explicitly stated. No new financial records were posted to hosted systems during this work. No blanket claim of tax/legal compliance is made.
