import {PGlite} from '@electric-sql/pglite';import {readFile} from 'node:fs/promises';import assert from 'node:assert/strict';
const db=new PGlite();await db.waitReady;
await db.exec('CREATE TABLE "PurchaseOrder"(id text PRIMARY KEY);');
for(const name of ['superboard-setup.sql','procurement-upgrade.sql','workflow-upgrade.sql'])await db.exec(await readFile(new URL('../../docs/ledger-sync/'+name,import.meta.url),'utf8'));
const {rows}=await db.query("SELECT tablename FROM pg_tables WHERE schemaname='public'");for(const table of ['LedgerReversal','LedgerAmendment','LedgerDocumentClaim','LedgerWorkerCursor','LedgerDeliveryIssue','PurchasePayment'])assert(rows.some(r=>r.tablename===table));await db.close();console.log('PASS sequential additive backend upgrade SQL on disposable PostgreSQL engine; no business seed');
