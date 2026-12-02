# Isolated import validation

Never run import fixtures against production. Integration scripts refuse database
URLs that do not explicitly point to the isolated local port 5440.

1. From the project root, start `node scripts/tests/start-import-db.mjs`.
2. Point **both** DATABASE_URL and DATABASE_URL_UNPOOLED at
   `postgresql://postgres:postgres@127.0.0.1:5440/postgres?pgbouncer=true`.
3. On that isolated database only, run `prisma db push --force-reset --skip-generate`,
   then `node scripts/tests/setup-import-db.cjs` with DATABASE_URL set as above.
4. Build normally. Start the production build on port 3001 with both database
   URLs set to the isolated URL and JWT_SECRET set to
   `import-isolated-test-secret-not-production` (a deliberately public test secret).
5. With the isolated DATABASE_URL, run `node scripts/tests/import-integration.cjs`.
6. Optional browser tests use Playwright and files in `/home/user/import-tests`.
   Generate text/scanned PDFs with `python scripts/tests/create-import-fixtures.py`
   (requires reportlab and Pillow). Create customers.xlsx with the same three
   customer columns, plus City, and one non-production example row.
   Run `node scripts/tests/import-browser.cjs`.
7. Stop the isolated app/database. No fixture writes should touch production.

Integration covers every import destination, duplicate choices, idempotent order
replay, preserved stock on product updates, payment balances, stale-update blocking
and server RBAC. Browser checks cover Excel, text PDF, scanned-PDF English OCR,
mapping, templates, module shortcuts, preview and mobile width.
