# Mobile usability and installable app pass

## What changed

- Added an installable web-app manifest, Android/PWA icons, Apple touch icon, standalone display settings, and a home-screen install action with Android/browser and iOS Safari instructions.
- Added a device-width viewport and safe-area handling for notches, home indicators, and compact landscape layouts. On touch devices, common controls receive a larger tap target and inputs avoid iOS focus zoom.
- Made shared page headers/actions, shell padding, tables, line editors, and details workflows usable on small screens. The Sales Order **Order Items** section now uses mobile cards that keep product, quantity, unit price, line amount, and remove action visible together without horizontal swiping. The large native purchase bill editor switches to labelled mobile cards below desktop width; it retains every field and existing calculation/submit path.
- Added a mobile stage selector to the CRM pipeline as a touch-friendly alternative to drag-and-drop. The original desktop drag-and-drop remains available.
- Added a once-daily in-app attendance reminder at 9:30 AM Asia/Kolkata: employees with a unique login-email ↔ employee-email match can self-mark Present with their IST check-in time; Admin/Manager users are prompted while any active team member remains unmarked. The reminder clears when today's record is saved and refreshes for the next India-local day. It is intentionally an in-app popup, not an OS push notification; if the app is closed at 9:30, it appears when they next open/use the app.
- Added stable mobile drawer behavior (focus, tab containment, Escape close, body-scroll lock) and preserved role-gated navigation and native forms.
- Constrained page-level horizontal overflow without disabling nested table/editor scrolling; horizontal data regions remain touch-scrollable and keyboard-focusable.

## Verification performed

- `corepack pnpm exec tsc --noEmit`, `git diff --check`, and `corepack pnpm build` pass.
- Browser matrix used Playwright Chromium against an isolated local test database with seeded test data. **45 module/list/new routes** were checked at **320, 360, 390, 768, and 1024 CSS px**; no document-level horizontal overflow or browser runtime errors were observed. After the Order Items card change, the full matrix and workflow checks passed again; the mobile Order Items editor was additionally checked at 320, 360, and 390 px for field visibility, live line amount, remove action, and absence of horizontal overflow.
- Seven available detail/edit views (sales, purchases, invoices, customers, suppliers, employees, and leads) were checked at 320, 390, 768, and 1024 px.
- Mobile interactions checked: drawer focus/scroll locking/Escape behavior; the Sales Order item card exposes product, quantity, unit price, amount, and remove action together at phone width without horizontal scrolling; purchase bill item add and live tax calculation; moving a CRM lead with the mobile selector and verifying the persisted stage after reload; import dialog full-screen/Escape behavior; install instructions; manifest and icon HTTP responses.
- Attendance reminder was tested in a local browser with the clock advanced from 9:29 to 9:30 AM IST; the Admin/Manager team reminder appeared at the scheduled time. The email-matched employee self-check-in wrote a Present status and check-in time to the isolated test database; temporary QA records were removed afterward.
- `scripts/tests/mobile-workflow-smoke.mjs` created and opened a sale and purchase at a phone viewport and checked both detail pages at 320/360/390/768/1024 px. It only permits mutations when `MOBILE_QA_ALLOW_MUTATIONS=1` and the server origin is localhost/127.0.0.1; tests ran against the isolated in-memory database, never a hosted database.

## Operating notes and limits

- This is an installable **online PWA/web app**, not a separately published native iOS/Android binary. Offline data entry/sync is intentionally not enabled because this ERP has financial and stock actions that must remain server-authoritative and idempotent.
- Hosted Preview/Production was not changed or tested in this pass. Production deployment/cutover remains unauthorized. Verify installation and sign-in on actual iOS Safari and Android Chrome before announcing availability to staff.
- Device/browser checks used an Admin test account in the isolated local database. Role permissions were not changed, but sign-off should still sample the role-specific navigation and authorized actions on the actual Preview deployment.
