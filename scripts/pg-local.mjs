// Starts a local Postgres-compatible server using PGlite (WASM Postgres).
// This lets you run SuperGate ERP without Docker. For production / Docker,
// use docker-compose.yml instead and point DATABASE_URL at port 5432.
//
// Usage: pnpm pg:local   (keep this running in a separate terminal)
import { createRequire } from "module";
import { mkdirSync, readFileSync, existsSync } from "fs";

// Minimal .env loader (no dependency) so `node scripts/pg-local.mjs` honours
// PG_PORT — the app reads .env via Next, plain node does not.
if (existsSync(".env")) {
  for (const raw of readFileSync(".env", "utf8").split("\n")) {
    const m = raw.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const key = m[1];
    let value = m[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

// PGlite requires the data directory's parent to exist — create it wholesale
// so first runs work from a fresh clone.
mkdirSync("data/pglite", { recursive: true });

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

console.log(`SuperGate local Postgres (PGlite) listening on ${HOST}:${PORT}`);
console.log(`DATABASE_URL=postgresql://postgres:postgres@${HOST}:${PORT}/postgres`);
