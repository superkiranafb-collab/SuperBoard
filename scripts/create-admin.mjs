// Create (or update) the first admin account on a fresh install.
// Usage:
//   ADMIN_EMAIL=you@company.com ADMIN_PASSWORD='long-random' node scripts/create-admin.mjs
// Never run this against a shared production database without care — it grants full admin access.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || "";
const name = (process.env.ADMIN_NAME || "Super Kirana").trim();

if (!email || !password) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD (ADMIN_NAME optional).");
  process.exit(1);
}
if (password.length < 8) {
  console.error("ADMIN_PASSWORD must be at least 8 characters.");
  process.exit(1);
}

const db = new PrismaClient();
const hash = await bcrypt.hash(password, 10);
const user = await db.user.upsert({
  where: { email },
  create: { name, email, password: hash, role: "Admin", active: true },
  update: { password: hash, role: "Admin", active: true },
  select: { email: true, role: true, active: true },
});
console.log("admin ready:", user);
await db.$disconnect();
