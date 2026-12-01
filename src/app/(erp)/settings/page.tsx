import { Plus, KeyRound } from "lucide-react";
import { db } from "@/lib/db";
import { formatDate, initials } from "@/lib/utils";
import {
  PageHeader,
  Card,
  StatusBadge,
  TableWrap,
  Th,
  Td,
  Field,
  inputClass,
  btnPrimary,
} from "@/components/ui";
import DeleteButton from "@/components/DeleteButton";
import DocumentsPanel from "@/components/DocumentsPanel";
import NeonServicesCard from "@/components/NeonServicesCard";
import { updateSettings, createUser, deleteUser, changePassword } from "@/lib/actions";
import { canAccess, ROLES } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getSession();
  if (!session || !canAccess(session.role, "settings")) redirect("/dashboard");
  const [settings, users] = await Promise.all([
    db.setting.findMany(),
    db.user.findMany({ orderBy: { createdAt: "asc" } }),
  ]);
  const s = Object.fromEntries(settings.map((x) => [x.key, x.value]));

  return (
    <div>
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        subtitle="Company profile, user accounts and security"
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Company profile */}
        <Card className="p-6">
          <h2 className="font-bold text-ink-900 mb-1">Company profile</h2>
          <p className="text-xs text-ink-500 mb-5">
            Shown on printed invoices and documents.
          </p>
          <form action={updateSettings} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Company name">
              <input name="company_name" defaultValue={s.company_name || "TajNova Enterprises"} className={inputClass} />
            </Field>
            <Field label="GSTIN">
              <input name="company_gstin" defaultValue={s.company_gstin || ""} placeholder="24ABCDE1234F1Z5" className={inputClass} />
            </Field>
            <Field label="Email">
              <input name="company_email" type="email" defaultValue={s.company_email || ""} className={inputClass} />
            </Field>
            <Field label="Phone">
              <input name="company_phone" defaultValue={s.company_phone || ""} className={inputClass} />
            </Field>
            <Field label="Monthly sales target (₹)">
              <input name="monthly_sales_target" type="number" min={0} step="1000" defaultValue={s.monthly_sales_target || "1000000"} className={inputClass} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Address">
                <textarea name="company_address" rows={2} defaultValue={s.company_address || ""} className={inputClass} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <button type="submit" className={btnPrimary}>
                Save profile
              </button>
            </div>
          </form>
        </Card>

        {/* Change password */}
        <Card className="p-6">
          <h2 className="font-bold text-ink-900 mb-1 flex items-center gap-2">
            <KeyRound size={17} className="text-brand-emerald" /> Change password
          </h2>
          <p className="text-xs text-ink-500 mb-5">
            Signed in as {session?.email}
          </p>
          <form action={changePassword} className="space-y-4">
            <Field label="Current password">
              <input name="currentPassword" type="password" required className={inputClass} />
            </Field>
            <Field label="New password (min 6 characters)">
              <input name="newPassword" type="password" required minLength={6} className={inputClass} />
            </Field>
            <button type="submit" className={btnPrimary}>
              Update password
            </button>
          </form>
        </Card>

        {/* Users */}
        <Card className="xl:col-span-2">
          <div className="p-5 pb-3">
            <h2 className="font-bold text-ink-900">User accounts</h2>
            <p className="text-xs text-ink-500">People who can sign in to TajNova ERP</p>
          </div>
          <TableWrap>
            <thead>
              <tr>
                <Th>User</Th>
                <Th>Role</Th>
                <Th>Joined</Th>
                <Th>Status</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-canvas/60">
                  <Td>
                    <div className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-full bg-pastel-blue text-pastel-blue-ink text-xs font-extrabold flex items-center justify-center">
                        {initials(u.name)}
                      </span>
                      <span>
                        <span className="block font-semibold text-ink-900">{u.name}</span>
                        <span className="block text-xs text-ink-500">{u.email}</span>
                      </span>
                    </div>
                  </Td>
                  <Td>
                    <StatusBadge status={u.role} />
                  </Td>
                  <Td className="text-ink-500">{formatDate(u.createdAt)}</Td>
                  <Td>
                    <StatusBadge status={u.active ? "Active" : "Inactive"} />
                  </Td>
                  <Td className="text-right">
                    {session?.id === u.id ? (
                      <span className="text-xs text-ink-400">You</span>
                    ) : (
                      <DeleteButton action={deleteUser} id={u.id} label="Delete user" />
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>

          <form action={createUser} className="border-t border-slate-100 p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <Field label="Name">
              <input name="name" required placeholder="Full name" className={inputClass} />
            </Field>
            <Field label="Email">
              <input name="email" type="email" required placeholder="name@company.com" className={inputClass} />
            </Field>
            <Field label="Password">
              <input name="password" type="password" required minLength={6} placeholder="Min 6 chars" className={inputClass} />
            </Field>
            <div className="flex gap-2">
              <select name="role" className={inputClass + " w-auto"}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <button type="submit" className={btnPrimary + " shrink-0"}>
                <Plus size={15} /> Add
              </button>
            </div>
          </form>
        </Card>

        <NeonServicesCard
          branch={process.env.NEON_BRANCH || "production"}
          storageConfigured={!!process.env.AWS_ACCESS_KEY_ID}
          realtimeConfigured={!!process.env.NEON_REALTIME_SECRET}
          gatewayConfigured={!!process.env.NEON_AI_GATEWAY_TOKEN}
        />
        <DocumentsPanel />
      </div>
    </div>
  );
}
