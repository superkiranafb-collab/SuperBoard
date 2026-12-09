# Purchase workflow and security consolidation — Preview only

## Installation baseline
Apply over feature/golden-grain-review-bridge with native sales 460445f and native payments 981601f. This consolidated source patch includes the previously delivered, not-yet-deployed whole-app session-security foundation. Do not install that foundation ZIP separately if applying this one. No schema change, SQL, seed or environment update required. No production promotion authorized.

## Delivered locally
- Native purchase creation: per-form UUID, actor-scoped deterministic purchase ID, payload replay check, one SQL statement for bill and every item. Stock is not increased at bill creation.
- Existing bill metadata retained: supplier references/dates, bill number/date/time, transport/delivery, batch/manufacture/expiry, terms, payment type/reference, copies, notes and tax/cess/discount values.
- Strict integer paid/free stock quantities; positive billed qty; finite bounded prices/percentages; valid calendar dates and manufacture/expiry order. Missing/invalid lines are rejected, never filtered out or silently rounded.
- Explicit GST selection with no hidden 18% fallback. Product master GST must agree. Active products and base-unit matching enforced in both validation and insertion SQL. Unit conversion is not configured, so base unit selector is locked rather than accepting a conversion that stock does not understand.
- Shared pure line/total math is used by purchase form, posting, details and print taxable-value display. Line taxable/tax/cess values rounded to paise, existing bill-level post-tax commercial discount and final whole-rupee round-off preserved. This is not a newly certified GST reporting policy.
- Purchase receipt: locks purchase and products, claims Ordered->Received once, adds paid plus free quantity once and writes InventoryTransaction rows in the same statement. Invalid/overflowing quantities, inactive products or changed units rejected. Already-received retry is a no-op.
- Supplier payment form added to existing purchase detail for Admin/Manager/Accounts; supports explicit Cash/UPI/Bank Transfer/Cheque/RTGS/NEFT. Bill payment type is only a term, never automatically marked paid. Advance payments on Ordered bills supported; paid/cancelled/overpaid bills cannot silently advance accounting.
- Supplier payment atomically increments purchase paidAmount and inserts PurchasePayment; actor/request idempotency, changed-payload rejection, positive two-decimal validation, overpayment prevention and audit marker.
- Cancel purchase only while Ordered, unpaid, with no supplier receipts or bridge event. Received/paid purchases require an audited reversal, not cancellation.
- No supplier payment delete control added. Payment reversal remains unfinished.
- Shared getSession now checks current DB role and account active status for existing consumers across modules. Middleware no longer forces a valid-cookie login/dashboard loop when the underlying account has been disabled or deleted.

## Evidence
Latest fresh local memory-only PostgreSQL-compatible PGlite run (both DB URLs explicitly set to localhost5440):
- Native purchase test PASS: concurrent same-request create once; changed payload rejected; metadata preserved; fractional/base-unit/GST mismatch rejected; injected item insert failure rolls bill back.
- Injected InventoryTransaction insertion failure rolls receipt status and stock back. Concurrent receiving adds paid+free quantity and one inventory journal row exactly once.
- Supplier payments PASS: same-request retry creates one receipt; injected payment insertion failure rolls paidAmount back; competing overpayments permit one request only; final sum of payments equals paidAmount; Credit and inactive users rejected.
- Current-user, native-sale and native-payment regression suites PASS. Deliberate duplicate-key and injected trigger errors in logs are expected assertions, not failed suites.
- Final standalone TypeScript check PASS. Final full production build PASS with both DB URLs overridden to a closed localhost endpoint.
- Test DB stopped/discarded. No hosted financial writes performed.

## Not complete or accepted
This is not a complete ERP release. Hosted purchase posting/receiving/payment acceptance is pending. Business duplicate supplier bill numbers (different request keys) need a reviewed uniqueness/migration policy. Fractional stock/conversion, GST legal classification, reverse-charge liability/reporting, inclusive purchase pricing, pre-tax bill-discount allocation, lot expiry stock segregation and statutory GST reporting are not delivered by this patch. Current form math continues existing exclusive purchase-price semantics and post-tax commercial bill discount; do not treat this as legal compliance certification.

Sales cancellation/deletion, quote/proforma conversion, credit/refund/reversal, returns, manufacturing/QC, other CRUD/import permissions, report reconciliation and broader end-to-end acceptance still remain. See whole-app-completion-status.md. Keep separate mobile posting/sync OFF. Do not use business data as disposable test fixtures.
