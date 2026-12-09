# BUILD STATUS — Sales CRM + Manufacturing ERP upgrade

Last updated: 2026-11-30 · Repo: /home/user/tajnova-erp · Live: https://superboard-cyan.vercel.app

## Ground rules honoured
- Neon production schema changes are **additive only** (new tables + nullable/defaulted columns).
- No demo/fake data was seeded. Production keeps only the real rows that already existed.
- Existing working modules preserved; all new modules mounted under `(erp)/` with server-side RBAC.

## References
- PRD PDF / walkthrough video / dashboard image were NOT in the workspace. Visuals follow the
  existing redesigned app (white cards, pastel `#F3F4F8` canvas, black pill sidebar — matches the
  supplied dashboard style) and the written spec.

## Phase 1 — Shell, RBAC, trackers ✅
- `src/lib/permissions.ts` — 12 roles (Admin, Manager, Sales, Purchase, Inventory, Production, QC,
  Accounts, Dispatch, Super Stockist, Distributor, Staff) × 12 modules, `assertAccess()` enforced in
  **every** server action (existing `actions.ts` patched: 26 guards) and on **every page** (module
  pages redirect to /dashboard when the role lacks access).
- Sidebar: role-gated sections — CRM (Leads, Pipeline), Sales (Orders, Quotations, Purchases,
  Products & SKU), Manufacturing (Overview, BOMs, Production Orders), Directory, Performance.
  Settings footer link hidden for non-Admins. Server-side guards still apply even if a URL is typed in.
- Settings → Users: role dropdown now offers all 12 roles.

## Phase 2 — CRM ✅
- Leads: list with search/status filter/pagination + KPI cards; New lead form; detail page with
  editable fields, status/priority/source, follow-up date; activity timeline (Call/Meeting/Email/Task/Note)
  with complete/delete; one-click **Convert to customer** (creates Customer, marks lead Won, logs activity).
- Pipeline Kanban: HTML5 drag & drop across New→Contacted→Qualified→Proposal→Negotiation→Won→Lost;
  optimistic UI; server action `moveLead` validates stage server-side.

## Phase 3 — Quotations ✅
- Quotation builder (line items, discount %, GST %); live totals; list with status filter chips
  (Draft/Sent/Approved/Rejected/Converted); detail view with totals, print.
- Workflow: Draft → Sent → Approved/Rejected (approval restricted to Admin/Manager) →
  **Convert to sales order** (creates Order + Invoice, decrements stock, writes inventory ledger,
  marks quotation Converted). Converted quotations cannot be deleted.
- Known gap: quotation PDF is print-to-PDF via browser (no server PDF engine yet).

## Order module upgrade (2026-11-30) ✅
- Order create form rebuilt to the requested layout: auto Order # preview + live status pill,
  Customer*, Salesman (active employees), Order Date (defaults today), Expected Delivery,
  Order Items with empty state + "Add First Item"/"Add Item" buttons, Order Status
  (Pending/Confirmed/Processing/Shipped/Delivered/Cancelled — "Processing" stage added),
  Payment Status (Unpaid/Partial/Paid), Payment Method (Cash/Credit/UPI/Bank Transfer/Cheque),
  Notes, Cancel / Create Order.
- Additive columns on Order: salesmanId→Employee, expectedDelivery, paymentStatus, paymentMethod.
  Whitelisted server-side in createOrder (dates validated, unknown values rejected).
- Order detail page shows Salesman / Order Date / Expected Delivery / Payment Status / Payment Method;
  status updater includes Processing.
- Verified: production build + full form POST round-trip (SO-2026-0001 created with correct totals,
  invoice INV-2026-0001, stock 10→8), TEST rows fully removed afterward.

## Phase 4 — Inventory & purchasing (widened ledger) ✅(partial)
- New `InventoryTransaction` ledger (productId, delta, reason, refId, note). Manufacturing issues,
  production receipts, and quotation→order conversions all write ledger rows.
- NOT YET: sales-order and purchase-receipt stock movements from the legacy flows do not write
  ledger rows yet (planned next phase).

## Phase 5 — Manufacturing ✅
- BOM: list/create/detail with component lines (qty/unit, scrap %, rate), batch cost rollup
  (material + labor + machine + overhead) → cost/unit vs sale price → margin per unit. Approve/Draft
  gated to Admin/Manager. Delete blocked while used by a production order.
- Production Orders: 8 stages — Planned → MaterialRequested → MaterialIssued → ProductionStarted →
  InProgress → QualityInspection → ProductionCompleted → FinishedGoodsReceived — with stage pipeline UI.
- **Issue BOM materials**: computes requirement incl. scrap, fails fast on stock shortage (nothing
  written), decrements stock, writes MaterialIssue + ledger rows, advances stage.
- QC: pass/fail inspections with rejection reason; history on the order.
- Finished goods receipt: increments FG stock + ledger, sets completedAt, closes order.
- Sales-order linkage supported (orderId on the production order).

## Phase 6 — Distribution (Super Stockist / Distributor / Retailer) — NOT STARTED
## Phase 7 — Reports/analytics/testing — PARTIAL
- tsc clean, production build clean; RBAC verified by code + redirected pages; end-to-end workflow
  verified against the live DB with isolated TEST-* rows, then removed (production left with 1 product,
  2 customers, 1 user exactly as before).
- NOT YET: automated test runner, GST/aging report formats, exports for new modules (CsvButton can be
  dropped in), distribution portals, role-specific dashboards beyond RBAC gating.

## Verification log (2026-11-30)
- `prisma db push` — additive, applied to Neon production (new tables: Lead, LeadActivity, Quotation,
  QuotationItem, Bom, BomComponent, ProductionOrder, MaterialIssue, QualityInspection, InventoryTransaction).
- `pnpm build` — clean. Local :3000 serves new build; `/leads`, `/leads/pipeline`, `/quotations`,
  `/manufacturing`, BOM/PO pages all 200 for admin; auth redirects intact.
- E2E (isolated TEST rows, deleted after): BOM issue 6 kg (100→94), negative-stock guard threw,
  FG receipt (3), quotation→order conversion decremented stock, cleanup verified — DB back to prior state.

## Known limitations (honest list)
- Sales/purchase legacy flows don't write the ledger yet.
- Kanban drag & drop is mouse-only (no touch).
- Distribution hierarchy, territory scoping, and dedicated role dashboards not built.
- No automated test suite; verification is build + typecheck + scripted E2E + manual page checks.
- Quotations: print-to-PDF only; no e-invoice/proforma/challan/returns/credit-notes yet.

## Customers module upgrade (2026-11-30) ✅
- Additive Customer fields: customerCode (unique, auto CUS########), shopOwnerName, shopName, mobile,
  territory, beat, assignedSalesman→Employee, assignedDistributor→Customer (self-relation,
  isDistributor flag), preferredProducts (implicit M-N), creditLimit, active, isDistributor, notes.
- Customer form rebuilt to spec: header with Customer ID preview + Active Status toggle,
  sections — Basic Information (Customer Name*, Shop Owner Name, Shop Details: Shop Name*, GST,
  Address, Town/City, Territory), Contact Information (Phone*, Mobile, Email), Beat & Assignment
  (Beat, Salesman, Distributor), Preferred Products (select-to-add chips), Credit Limit (₹), Notes,
  Cancel / Add Customer. New code preview CUS00000003/4 style honoured.
- Shared CustomerForm component used by New + Edit; list shows code, shop, salesman, credit limit, Active badge.
- Verified end-to-end via form POST round-trip (CUS00000004, links, preferred product, credit limit),
  TEST rows removed — production back to 2 customers / 2 employees / 1 product.

## Products module upgrade (2026-11-30) ✅
- Additive Product fields: gstRate default 18, imageUrl (storage key or http URL), active (default true).
- Add/Edit Product form rebuilt to spec: header with Add New Product identity + Active Status toggle,
  Product Name*, SKU*, Category* (seeded taxonomy: Spices, Rice, Flour, Oil, Pulses, Snacks, Beverages,
  Dairy, Other), Price (₹)*, GST Rate (0 exempt/5/12/18/28/40), HSN, Stock Quantity, Reorder Level,
  Unit (pcs/kg/g/L/ml/box/packet, legacy units preserved), Description, Product Image (Upload Image →
  Neon Storage via /api/documents, or "Or enter URL below"; preview + remove), Cancel / Add Product.
- Inventory list shows thumbnails (signed URLs for stored keys) + Inactive marker + GST rate.
- Existing categories preserved; the 9 reference categories were upserted into production (taxonomy only).
- Verified end-to-end via form POST round-trip (TESTSKU138778 incl. GST 40%, HSN, image URL) +
  upload/delete through /api/documents; TEST rows removed — production back to prior real data.

## Team (Employees) module upgrade (2026-11-30) ✅
- Additive Employee fields: territory, reportsToType (distributor|super_stockist), reportsToCustomerId→Customer,
  monthlyTarget, commissionPct, active, address. Customer gains isSuperStockist flag.
- TeamForm: header identity + Active Status toggle; Full Name*, Email* (now required), Phone, Role*
  (Salesman/Admin/Super Stockist/Distributor/Manager, legacy values preserved), Territory, Joining Date;
  Beat & Assignment section with Reports To (grouped optgroups: Super Stockists, Distributors — sourced from
  customers flagged as such, labels match the reference incl. (super_stockist)/(distributor) suffix), Department;
  Target & Commission (Monthly Target ₹, Commission %, Monthly Salary kept); Address; Cancel / Add Member.
- Reports To validated server-side (customer must carry the matching flag); inactive flag syncs Employee.status.
- Team list: Role · Territory · Reports To · Target · Joined · Status columns.
- Customer form gained the "This customer is a super stockist" checkbox alongside the distributor one —
  flag AASHA there to populate the Reports To dropdown exactly like the reference.
- Verified end-to-end via form POST (TEST Ravindra Parmar → super_stockist TEST AASHA, target/commission/
  territory/address); TEST rows removed — production back to 2 employees / 2 customers / 1 product.

## Attendance + Reports upgrade (2026-11-30) ✅
- NEW Attendance module at /attendance: RBAC module "attendance" (Admin, Manager), sidebar entry (Directory).
  - Additive Attendance model: employeeId→Employee, date (date-only), status (Present/Absent/Half Day/Leave),
    checkIn/checkOut ("HH:MM"), notes; unique (employeeId, date); indexed on date.
  - Page: day jump, 4 stat cards (Present/Absent/Half/Leave), daily register form (per active member:
    status select + check-in/out + note), "Mark all Present" bulk action, monthly register with per-member
    P/A/H/L counts + attendance % badge + CSV export of the month.
  - Server actions saveAttendance (upsert per member; "Unmarked" removes the day's record) and
    bulkMarkPresent; both guard("attendance"). Verified E2E on TEST employee; TEST data removed.
- Reports module rebuilt to a working hub at /reports:
  - Date-range filter (from/to, quick presets 30d/90d/6M/12M), 6-KPI strip (Revenue, Avg order, Expenses,
    Net, New customers, Active buyers), tabs: Sales / Products / Inventory / Customers / Team & Attendance.
  - Sales: revenue-by-month table, orders by status, sales-by-salesman vs monthly target.
  - Products: top products by revenue, low stock (≤ reorder level).
  - Inventory: valuation by category (at cost + at sale) + potential margin summary.
  - Customers: top customers by spend in range, new vs active vs total.
  - Team & Attendance: attendance summary in range + sales-vs-target per member.
  - Every section exports CSV. Pure server-side, no recharts. Verified all 5 tabs return expected sections.

## AI Insights module (2026-11-30) ✅
- NEW module at /ai (sidebar: Performance → AI Insights; RBAC module "ai": Admin/Manager/Sales/Accounts).
- Local statistical AI engine (src/lib/forecast.ts) — NO external AI dependency (Neon AI Gateway stays 403
  paid_plan_required); everything computed in-process on live Postgres data.
  - 26-week revenue series; three models backtested (WMA4 / linear TREND / 50-50 BLEND); winner by
    one-step-ahead MAE; ±1.28σ residual band (~80% confidence); next-30/90-day projections; low-confidence
    flag when <8 non-zero weeks. Hand-rolled SVG forecast chart (no recharts).
  - AI Smart Restock: per-SKU 30-day projected demand (mean of last 4 weeks ×30/7), days of cover,
    suggested reorder qty with 25% safety buffer; CSV export.
  - Rule-driven natural-language insights (src/lib/insights.ts): revenue/AOV momentum, best weekday,
    product concentration, pending-order aging, unpaid receivables, low stock, absenteeism, churn risk.
  - "Ask your ERP" box: NL Q&A over live data via deterministic intent matching (server action askAi) —
    verified over HTTP (Next-Action) with real answers (revenue, low stock→ATTA 30kg, forecast caveat).
- Dashboard AiInsightsCard idle state now links to /ai. Neon Gateway card untouched (activates if org buys credits).
- Production verified: page 200, all sections render, empty-state handling for zero-order DB confirmed.

## Orders-section sales documents (2026-11-30) ✅
Seven sub-modules under a renamed sidebar group "Orders" (was "Sales"): Order, Estimates / Quotation,
Proforma, Invoice, Payments, Delivery Challan, Sales Return. All sales-RBAC, full list/Add/detail/print flow.

Schema (additive): ProformaInvoice+Item, Payment (PAY), DeliveryChallan+Item (DC), SalesReturn+Item (SR);
back-relations on Customer/Order/Product/Invoice. Restock semantics: Sales Return → Received restocks stock
exactly once (restockedAt flag; idempotent). Proforma → converts to Order (reuses order placement: stock
check+decrement, auto INV, all status) and is marked Converted (blocked from delete/change). Manual invoices
allowed (customer+amount+due). Payments now write Payment rows (recordPayment reused from finance kept working);
Payments register page + /payments/new + delete-with-balance-reversal; invoices auto-settle Partial/Paid.
Challans pre-fill from linked order (?orderId=); Sales Returns pre-fill likewise (?orderId=).
Print views (co-located /print, Chrome hidden via @media print + .erp-topbar/aside hide) with company header
from Settings (SUPERKIRANA…, GSTIN blank in settings).
Verified E2E (TEST customer/product): PF→convert→SO+INV+stock decrement→payment→invoice Paid→return→
restock idempotent→challan→manual invoice create+delete; print pages 200; all TEST rows removed — production
back to baseline (0 orders/invoices/payments; 2 customers; 1 product; 2 employees).
Note: PDF = browser print; GSTIN line prints only when set in Settings. Quotation itself unchanged (no convert).

## Add Purchase — GST bill-entry screen (2026-12-02) ✅ DEPLOYED @ db1282f
Rebuilt /purchases per the reference purchase-bill layout, literal labels kept.
- Schema (additive, pushed to prod Neon): PurchaseOrder += reverseCharge, supplierPoNo/Date, billNumber,
  billDate/Time, paymentTerms, dueDate, stateOfSupply, ewayBillNo, transportName/VehicleNo/DeliveryDate/
  Location, termsTitle/Terms, paymentType/referenceNo/copies, discountPct/Amt, taxTotal, cessTotal, roundOff.
  PurchaseItem += count, batchNo, mfg/expDate, freeQty, discountPct, taxLabel/taxPct, cessPct.
- NEW client form /purchases/new (PurchaseBillForm): Reverse Charge checkbox; Search by Name/Phone filter;
  phone auto-fill; PO No/Date, E-Way Bill, Bill Number/Date/Time, Payment Terms (Custom/Due On Receipt/
  Net 15/30/45/60 — auto due-date, editable only for Custom), State of Supply; wide items grid (#, Item,
  Count, Batch No., Exp. Date, Mfg. Date, Qty, Free Qty, Unit, Price/Unit, Without Tax, Disc %, AMOUNT,
  tax dropdown — IGST/GST 0–40%, Exempted, GST@6% + CESS % per line); Transport block; Terms & Conditions
  block (title, payment type, reference no., "No. of copies"); Discount % + ₹ mirror; Round Off; big Total.
- Server-authoritative math in createPurchase (rewritten): per line base→disc→taxable→tax+cess; bill
  discount via discountPct; roundOff = round(grand)−grand; total = round(grand). Whitelists for payment
  terms/types. Item filter productId && qty>0 && price>=0. createPurchase now redirects to the new bill.
- NEW /purchases/[id] detail (meta grid, items with batch/expiry, transport+terms, totals card,
  Receive/Cancel/Delete actions) and /purchases/[id]/print (PurchaseBillDoc: company header, supplier,
  transport, per-line tax breakup, RCM notice, T&C, round-off). List page links to detail, shows Bill #.
- Verified locally over HTTP (action POSTs, TEST rows): bill math exact incl. 2% bill discount + round off
  (10,251), RCM + IGST@40% + 12% cess (4,560), payment terms/types persisted, Mark Received restocks
  (stock 0→10), print+detail+list 200. ALL TEST ROWS DELETED; product stock reset to 0 — prod back to baseline.
- Pushed 2026-12-02 (db1282f); Vercel auto-deploy went live after ~70s. Prod curl-verified with admin session:
  /purchases, /purchases/new 200 with all reference markers (Purchase Bill Entry, Reverse Charge, Payment Terms,
  Net 60, Tax dropdown incl. IGST@40%, Transport, No. of copies); /purchases shows "Add Purchase"; sales-doc
  modules and /finance + /dashboard still 200. Production DB unchanged (0 purchase rows — test data cleaned).

## Add Purchase — count/qty blank + selectable unit (2026-12-02) ✅ DEPLOYED
Feedback: "qty and count is not same so make blank i will put it by myself, also unit also select by my self".
- Items grid: Count and Qty now start EMPTY (Qty still required — browser blocks empty submit; server drops
  qty<=0 lines as before). Line Unit is now a per-line SELECT (pcs/kg/g/L/ml/box/packet — same UNITS list
  as ProductForm, legacy values preserved as an extra option, switching product resets it to the product's unit).
- PurchaseItem += unit (nullable, additive db push to prod Neon — verified live). createPurchase whitelists
  units to the 7 known values and persists them; detail + print views show line unit (fallback product.unit).
- Verified locally (TEST rows, since deleted): bill saved with count=5/unit=box/qty=3; print shows "box";
  math + round-off correct (₹3,103). Prod back to baseline (0 POs, stock 0).

## Live customer/sales globe — local implementation (not deployed)
- Added Aceternity-style three-globe / React Three Fiber globe, dynamically loaded on the dashboard. Official shadcn command hit npm E404; adapted official globe registry source directly with stable React 19-compatible dependencies.
- Authenticated, dashboard-RBAC-protected GET /api/dashboard/globe aggregates actual non-cancelled sales for rolling 12 months and maps customer cities. No database writes or demo records.
- Color-coded customer / sales / distributor / super-stockist points, pulsing location rings, and animated arcs only for actual customer sales with a mapped assigned distributor. Unknown cities are disclosed and retained in sales totals.
- Client polls every 15 seconds while visible, refreshes on focus and manually, retains last snapshot on errors. WebGL error fallback preserves customer list and totals.
- Production build passed. Browser checks: globe renders, polling runs twice over 18 seconds, real data returned 2 mapped customers / 0 orders. Preview: /home/user/deliverables/live-customer-globe-preview.png.
- Not pushed or deployed; production remains unchanged.

## Reference-style world sales intelligence map — local, not deployed
- User chose to REPLACE the rotating globe with the uploaded environmental-dashboard-inspired flat map. Removed both prior map/globe placements and unused dashboard-side geography aggregation.
- New LiveSalesWorldMap: light enterprise UI, stylized green relief SVG countries, sales-dependent country tint, pulsing clustered customer markers, keyboard/click selection card and zoom/reset controls. Relief explicitly labeled decorative; no risk data fabricated.
- Authenticated dashboard-RBAC endpoint /api/dashboard/sales-map: customer/city/territory/type, real non-cancelled sales in 30/90/365-day windows, projected city coordinates, country lookup, zero-filled monthly trends. Unknown cities retained in totals/list.
- Refresh every 15s while visible + on focus/manual; stale-data warning. Working search, area/type/period filters, export of filtered CSV, area ranking, customer-type distribution, trend and full customer list.
- Build passed. Browser verified: 2 refreshes, 2 customers correctly located in India, keyboard marker selection, empty search, 30-day selection, CSV download, 390px mobile with no horizontal overflow, unauthenticated redirect. No production writes.
- Preview: /home/user/deliverables/sales-intelligence-map-preview.png. NOT pushed/deployed.

## SuperGate rebrand + record images — local build, deployment blocked by repo auth
- Renamed visible app branding to SuperGate: login, dashboard, sidebar, footer, metadata and browser/application icons. Used uploaded orange icon at public/supergate-logo.webp, src/app/icon.png and apple-icon.png. Kept existing auth cookie/secret compatibility so current logins remain valid. Legal company identity/settings and real login emails preserved.
- Added optional Customer/Supplier/Employee.imageUrl and MediaAsset (scoped MIME + binary + uploader); additive Prisma db push completed on shared Neon. No demo rows seeded.
- ImageField supports upload/change/remove and previews for product, company, profile, team, customer and supplier forms. Browser optimizes PNG/JPEG/WebP to max 640px WebP. API validates role, scope, magic bytes, MIME and 1 MB limit; authenticated scoped image serving. Durable binary DB storage removes dependency on external upload credentials. Existing product storage keys/URLs remain compatible.
- Added /profile for all authenticated users, own-name/avatar update action; Settings admins can edit any user photo. Avatars display in directory stack, account menu, sidebar and user/team/customer/supplier lists. Company logo flows to shared print templates with app-logo fallback.
- Production build passed; browser verified all six upload forms, seven successful upload/read operations, profile save/reload/change/remove, invalid SVG rejection, unauthenticated redirect, and no visible TajNova branding on dashboard/login. Test avatar restored and all seven verification assets deleted. Preserved 2 customers, 2 products, 3 suppliers, 0 orders.
- Preview files: /home/user/deliverables/supergate-dashboard.png and supergate-profile-images.png (photo-upload verification screenshot).
- Existing live app unchanged; map commit 22badf9 and rebrand/image changes await authenticated push. Do not claim deployed.

## Production deployment verified — SuperGate + world sales map
- Pushed main e7149c6 (includes 22badf9 map update) using transient repository authentication; token was not stored in repository/config.
- Production https://superboard-cyan.vercel.app/dashboard returned HTTP 200 with SuperGate ERP branding and World Sales Map after deployment propagation.
- Verified HTTP 200 and image-upload controls on /profile, /customers/new, /suppliers/new, /employees/new, /inventory/new, /settings.
- Production /api/dashboard/sales-map returned HTTP 200 with 2 real customers. App logo, favicon and apple icon returned HTTP 200.
- No production verification/demo sales or customer rows were created.

## Detailed street / village / district / state map
- User chose OpenStreetMap-based street map + auto-location of saved customer addresses, replacing the relief illustration.
- Leaflet tiled map with drag/pinch, +/− zoom through level 19, wheel-zoom toggle, zoom-aware customer clusters, fit-customers control, customer details and visible OSM attribution. Tile source configurable using MAP_TILE_URL/MAP_TILE_ATTRIBUTION; no offline/prefetch feature.
- Added nullable Customer village/district/state/postalCode/country fields + GeocodeCache by normalized address hash; additive Prisma db push completed. Existing business records preserved.
- Village/district/state filters and regional revenue grouping; address/PIN search; coordinates/status exported to CSV. 15-second sales/customer refresh retained.
- Automatic geocoding supports Geoapify (GEOAPIFY_API_KEY or encrypted admin-saved key) or private HTTPS Nominatim (PRIVATE_NOMINATIM_URL). PUBLIC Nominatim deliberately blocked: https://operations.osmfoundation.org/policies/nominatim/ restricts automated bulk usage and confidential data. Provider configuration added under Settings → Map & automatic address lookup; AES-256-GCM encrypted key uses JWT_SECRET and is never returned to browser.
- Serial DB-backed lookup lease, immutable address-cache keys, 12s upstream timeout and retry delay for errors; ambiguous matches flagged. Changed addresses receive new cache entries. No provider configured currently, so 2 real customer locations remain explicitly marked city-centre approximate; no precise address results claimed.
- Browser tested using intercepted/mock map tiles to avoid automated requests to public OSM servers: Leaflet initialization + attribution, zoom 19, fit, selected approximate customer, empty search, state grouping, 2 automatic refreshes, 390px mobile without overflow, 5 new address fields, and missing-provider API 503. No browser errors. Real API returns 2 customers; no test rows or geocoding data created.
- Production build passed. Provider key is still required before actual automatic street-address placement can operate. OSM tile policy: https://operations.osmfoundation.org/policies/tiles/; standard browser caching and referrer retained.

## Detailed street map — deployed and production verified
- main 7d56bb7 pushed successfully with transient repository credential; production dashboard returned 200 with Street-Level Sales Map, state/district/village filters and regional grouping controls.
- Geoapify configuration saved via PRODUCTION Settings action so encryption uses production JWT_SECRET. Local and production JWT secrets differ: do not overwrite the encrypted provider setting using local encryption. Use the deployed Settings form for future key changes.
- Production sales-map API: HTTP 200, geocoderConfigured=true, 2 real customers, pending=0. Both cached results ambiguous/needs review, not exact-shop claims. New customer address fields confirmed live.
- No demo customer/order records were created. Temporary verification script removed; provider key never committed or returned in verification output.

## Reviewed Excel / PDF import centre — implementation and validation
- Added /imports, a sidebar entry and context-specific Import Data shortcuts on all requested module lists. Canonical destinations cover Leads/Pipeline, Orders, Estimates/Quotation, Proforma, Invoice, Payments, Delivery/Challan, Sales Return, Purchases, Products & SKU, BOM, Production Orders, Customers, Suppliers, Team and Finance (expenses).
- Excel (.xlsx)/UTF-8 CSV plus text PDF extraction and English scanned-PDF OCR. ExcelJS/PDF.js/Tesseract workers and English language data are self-hosted under public/import-workers with licence files. No external LLM or document-upload service used. PDF layout/OCR limitations are explicitly shown; extracted TSV can be corrected before mapping. Legacy .xls must be saved as .xlsx.
- Exact alias-based column suggestions, worksheet/header selection, editable field mapping, omitted-column warnings, strict numeric/date/reference validation, multi-line document grouping, per-module Excel templates and calculated financial preview.
- ImportBatch/ImportEntry additive tables applied to shared Neon; stage/review/apply audited per row. Duplicate comparisons default to Skip. Master-data updates require explicit selection and preserve unmapped/blank fields and existing product stock. Existing financial/manufacturing documents are not overwritten.
- Module-specific writers preserve normal initial workflow states: Pending Orders with stock deduction and one unpaid invoice; Draft quotations/proformas/BOM; Ordered purchases (no stock receipt); Dispatched challans (no second stock deduction); Requested returns (no restock); Planned production (no material issue). Standalone unpaid invoices, payments with current-balance checks, and expense imports supported. Financial/stock changes require an additional confirmation.
- Server authorization checks fresh DB role/active account; user-owned batches, CAS row claims, global import lease, re-validation and stale-update checks. Sequential writes only, no interactive transactions. Partial/interrupted entries remain needs_review/processing and are not automatically replayed. Order failure stock compensation tested. Downloadable results CSV and recent import history included.
- Production build passed after moving large browser readers to lazy-loaded local static assets (initial webpack-bundled readers exhausted build resources; resolved).
- ALL_IMPORT_INTEGRATION_TESTS_PASSED on an isolated PGlite database at localhost:5440: every destination, order replay idempotency, paid balances, purchase arithmetic, protected product stock, duplicate Skip/Update, stale update rejection, RBAC. Additional edge tests confirmed stock compensation, grouped lines, invalid date and missing-reference rejection.
- ALL_IMPORT_BROWSER_TESTS_PASSED: .xlsx, selectable-text PDF, scanned PDF English OCR, automatic required mappings, preview, template download, module shortcut, 390px mobile layout and no browser errors. Test fixtures and setup scripts live under scripts/tests; fixtures were never written to production.
- Production baseline checked after testing: 2 customers, 2 products, 3 suppliers, 0 orders, 0 ImportBatch rows. Preview screenshot: /home/user/deliverables/supergate-import-center.png.

## Embedded per-module imports
- Import Excel / PDF now opens inside each module, with a locked destination and module-specific template/mapping/history rather than navigation to the import center.
- Added fresh-RBAC own-user history endpoint; refresh module data after reviewed apply; prevent closing during active operations.
- Production build and TypeScript passed. Read-only Playwright validation passed on all 18 module routes, Excel automatic mapping, Escape close, mobile 390px width, and zero browser errors. No production test writes.
- Screenshots: /home/user/deliverables/module-import-desktop.png and module-import-mobile.png.
- Deployment remains blocked by the previously rejected GitHub credential; no new push attempted.

## Latest reference card design
- Supersedes cyan glass and blue wallet experiments with the supplied Teknova-style reference: white 22px cards, extremely light borders/shadows, peach/mint top highlights on overview/product panels, white summary tiles, neutral canvas.
- Shared Card/StatCard and standalone rounded-panel styles cover module surfaces. Existing Uiverse button animation remains as previously requested; no business logic/data changed.
- Production build passed; read-only browser checks passed on dashboard and all 18 module routes plus Imports, mobile390px and dialog close, zero page errors. Empty pipeline has no lead cards; rendered lead cards explicitly use reference class.
- Screenshot /home/user/deliverables/reference-cards-dashboard.png. Deployment still blocked by rejected credential; do not retry it.

## Golden Grain integration foundation — isolated, NOT LIVE
- Added mapping models, revisioned intake, Supabase bearer+approval verification,
  assigned-customer catalog, admin mapping/history reconciliation UI at
  /integrations/ledger, and additive SQL setup under docs/ledger-sync.
- Default disabled; no financial posting endpoints. Does NOT yet implement
  automatic confirmed sales, full reverse sync, grouped-history posting or tax UI.
- Counterpart Golden Grain branch adds transactional Supabase outbox, own-row RLS,
  historical capture, retry/ack delivery, and status panel. Production SQL NOT run.
- Passed both builds (SuperBoard retry after resource contention; stopping test DB
  freed build memory), TypeScript both repos, mobile17tests, service idempotency/
  permission/race tests, actual SQL RLS/outbox tests, HTTP RBAC/CSRF tests, admin
  screen desktop/mobile. Only isolated DB port5440 and in-memory DB were written.
- First simultaneous Next build SIGKILL; serial retry succeeded. HTTP initial
  alert-count assertion hit empty route announcer; alert text assertion passed.
- See docs/ledger-sync/README.md for exact remaining activation gates.

## Posting extension (still staged; not full two-way sync)
- Added feature-gated atomic single-line confirmed sales/invoices/initial payment/
  stock posting; PostgreSQL one-statement writes, no interactive transaction.
- Isolated tests: concurrent replay exactly once, GST split, shortage no-op,
  injected invoice failure rolls everything back, SuperBoard-wins conflict audit.
- Added grouped history linking with unique claim, group SKU/collection matching,
  and sticky historical flags. Group test linked2rows with zero stock effect.
- Mobile adds GST input modes with gross-ledger normalization, mapped selectors,
  retry continuation and read-only canonical server sales view.
- Remaining: purchase/amendment/ongoing payment workflows, unmapped old documents,
  canonical aggregate replacement, always-on server delivery; production disabled.
