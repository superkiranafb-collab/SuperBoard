# First-time customer inline in a sales order

This update adds an inline first-time customer mode to the existing native Sales Order form. Selecting “Add first-time customer” collects contact/shop name and optional contact details. Submitting the order saves the customer to Customers and creates the order linked to that customer. The active customer then appears in the existing-customer selector for future orders (shown as Shop — Contact).

Customer creation uses the same sales request UUID to make retries idempotent. If the order itself is rejected after the customer has been saved (for example, insufficient stock), the customer remains in Customers and the user can select it on retry. Existing-customer sales are unchanged. Inactive customers/products are not offered.

## Install and test
Apply these files on `feature/golden-grain-review-bridge`; no schema migration or environment-variable change is needed. Run `pnpm exec tsc --noEmit`, `pnpm exec tsx scripts/tests/native-sale-customer.ts` against an isolated local DB, then `pnpm build`. Deploy to Preview, verify the inline form, create only a `QA-` customer/order in isolated staging, and confirm it appears in Customers and can be selected for a second order. This patch is not yet in the already deployed Production commit `07fc522`.
