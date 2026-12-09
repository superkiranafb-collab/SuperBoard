# Native payment safety update — feature preview only

Prerequisite: native sales safety update deployed on feature/golden-grain-review-bridge (460445f). Preserve existing SuperBoard forms. No schema migration or SQL needed.

What changed
- Add Payment, invoice payment form, sales detail collection and finance inline collection use the same new server service.
- Per-form UUID + actor-derived deterministic receipt ID; replay returns existing receipt; changed data with same key rejected.
- One parameterized PostgreSQL statement conditionally increments invoice paidAmount, inserts Payment and updates linked Order.paymentStatus atomically. Concurrent different requests cannot exceed remaining invoice amount. Duplicate insert failure rolls the whole statement back and returns matching receipt.
- Strict positive finite two-decimal amounts; valid calendar date; explicit Cash/UPI/Bank Transfer/Cheque method. Credit is not a collection. Reference and note length limits.
- Active Admin/Manager/Accounts checked against database and inside posting SQL. Staff blocked until assignment scoping is implemented. Dedicated payment list/new pages recheck current active role.
- Inline finance/sales collection forms now require explicit method, not an invented default. Existing layout retained with method selector added.
- All relevant invoice, sales, finance, payment, dashboard and Golden Grain views invalidated after posting.
- Posted payment deletion blocked server-side and removed from payment list. No audited reversal feature is delivered; correction/reversal remains a release blocker, not an omitted safety check.
- Manual invoice deletion is a conditional database delete and refuses linked/paid invoices or invoices having any receipts; does not use stale read-then-delete.

Validation
Isolated memory-only PGlite database on localhost5440 with both database URLs explicitly overridden. Concurrent identical retry: one receipt. Different payload replay rejected. Concurrent distinct collections racing beyond balance: one succeeds, other rejected. Invalid, negative, sub-cent, Credit and invalid calendar dates rejected. Trigger-injected Payment insertion failure rolls invoice increment back. Final receipt sum equals paidAmount; invoice and order statuses agree. Inactive user rejected. Test database stopped and discarded.

Final TypeScript check and full Next production build PASS, with both build DB URLs overridden to a closed localhost endpoint.

Scope limitations
This is not a production-ready whole-application release. Existing historical paidAmount values may not have matching receipts and are not repaired/reconciled by an increment. No separate customer balance column is updated: invoice-based outstanding views reflect the invoice change. Purchasing, returns, old quote/proforma conversion, other financial actions, reversal policy and broader permission audit remain unfinished. Other pages may still show legacy staff payment controls; posting rejects unauthorized requests. No history migration or hosted financial posting performed. Separate mobile sync stays OFF. Do not merge to main or promote.

Install
Copy src over Windows Documents/GitHub/SuperBoard on feature/golden-grain-review-bridge only; docs and scripts are optional supporting evidence. Commit and push after reviewing the file list. Wait for Ready Preview and verify forms read-only before considering a separately approved disposable test posting. No schema push, seed, SQL or environment changes.
