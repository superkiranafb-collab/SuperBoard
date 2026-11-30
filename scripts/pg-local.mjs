// Starts a local Postgres-compatible server using PGlite (WASM Postgres).
// This lets you run TajNova ERP without Docker. For production / Docker,
// use docker-compose.yml instead and point DATABASE_URL at port 5432.
//
// Usage: pnpm pg:local   (keep this running in a separate terminal)
import { createRequire } from "module";

const require = createRequire(import.meta.url);
// NOTE: hold modules in variables instead of destructuring — the PGlite
// CJS build uses lazy getter exports, so immediate destructuring can
// observe `undefined` for PGlite.
const pglite = require("@electric-sql/pglite");
const socket = require("@electric-sql/pglite-socket");

const PORT = Number(process.env.PG_PORT || 5433);
const HOST = "127.0.0.1";

// Persistent data directory — your data survives restarts.
const db = new pglite.PGlite("data/pglite");
await db.waitReady;

// Multiple connections are OK because DATABASE_URL sets pgbouncer=true,
// which disables Prisma prepared statements (PGlite shares one session, so
// prepared statement names would collide across connections).
const server = new socket.PGLiteSocketServer({
  db,
  port: PORT,
  host: HOST,
  maxConnections: 10,
  debug: process.env.PG_DEBUG === "1",
});
await server.start();

console.log(`TajNova local Postgres (PGlite) listening on ${HOST}:${PORT}`);
console.log(`DATABASE_URL=postgresql://postgres:postgres@${HOST}:${PORT}/postgres`);
