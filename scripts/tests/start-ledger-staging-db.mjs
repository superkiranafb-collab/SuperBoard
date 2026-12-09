import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
// Memory-only database: never loads .env or contacts a hosted database.
const db = new PGlite();
await db.waitReady;
const server = new PGLiteSocketServer({ db, port: 5440, host: '127.0.0.1', maxConnections: 10 });
await server.start();
console.log('ISOLATED_LEDGER_STAGING_DATABASE_READY');
