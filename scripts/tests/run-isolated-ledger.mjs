import { spawnSync } from 'node:child_process';
// Run only while start-ledger-staging-db.mjs is listening. Never inherit prod URLs.
const local = 'postgresql://postgres:postgres@127.0.0.1:5440/postgres?pgbouncer=true';
const env = { ...process.env, DATABASE_URL: local, DATABASE_URL_UNPOOLED: local,
  LEDGER_BRIDGE_INTAKE_ENABLED: 'false', LEDGER_FINANCIAL_POSTING_ENABLED: 'false' };
const commands = [
  ['corepack', ['pnpm', 'exec', 'prisma', 'db', 'push', '--skip-generate']],
  ...['ledger-bridge.ts', 'ledger-posting.ts', 'ledger-history.ts', 'ledger-payments.ts', 'ledger-purchases.ts', 'ledger-purchase-history.ts', 'ledger-reversals.ts', 'ledger-groups.ts', 'ledger-worker.ts', 'ledger-amendments.ts', 'ledger-shared.ts'].map(file =>
    ['corepack', ['pnpm', 'exec', 'tsx', `scripts/tests/${file}`]]),
  ['node', ['scripts/tests/ledger-upgrades.mjs']],
  ['node', ['scripts/tests/ledger-policies.mjs']],
  ['node', ['scripts/tests/ledger-collection-policies.mjs']],
  ['node', ['scripts/tests/ledger-invoice-policies.mjs']],
];
for (const [command, args] of commands) {
  const result = spawnSync(command, args, { env, stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status || 1);
}
console.log('PASS: isolated ledger validation suite; production URLs never used');
