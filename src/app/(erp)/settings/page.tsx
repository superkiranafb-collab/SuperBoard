import { geocoderConfig } from "@/lib/address-geocoding";
import ImageField from "@/components/ImageField";
import RecordImage from "@/components/RecordImage";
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
import { updateSettings, createUser, deleteUser, changePassword, updateUserImage, updateMapGeocoding } from "@/lib/actions";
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
  const mapConfigured = !!(await geocoderConfig());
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
            <div className="sm:col-span-2"><ImageField scope="company" name="company_logo" initialValue={s.company_logo} initialPreviewUrl={s.company_logo || "/supergate-logo.webp"} label="Company logo" /></div>
            <Field label="Company name">
              <input name="company_name" defaultValue={(s.company_name || "SuperGate").replace(/tajnova/ig, "SuperGate")} className={inputClass} />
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
            <p className="text-xs text-ink-500">People who can sign in to SuperGate ERP</p>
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
                      <RecordImage src={u.avatar} name={u.name} />
                      <span>
                        <span className="block font-semibold text-ink-900">{u.name}</span>
                        <span className="block text-xs text-ink-500">{u.email}</span>
                        <details className="mt-2"><summary className="text-xs text-orange-600 cursor-pointer">Change photo</summary><form action={updateUserImage} className="mt-2 space-y-2"><input type="hidden" name="id" value={u.id}/><ImageField scope="user" name="avatar" initialValue={u.avatar} label="User photo"/><button type="submit" className={btnPrimary}>Save photo</button></form></details>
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

        <Card className="p-6 xl:col-span-2">
          <h2 className="font-bold text-ink-900">Map & automatic address lookup</h2>
          <p className="text-xs text-ink-500 mt-2">Status: {mapConfigured ? "Provider configured" : "Provider key required"}. The street map works without a geocoding key; shop-level address matching needs a provider.</p>
          <p className="text-xs text-ink-500 mt-2">Create a Geoapify account at <a className="underline" href="https://myprojects.geoapify.com/" target="_blank" rel="noopener noreferrer">myprojects.geoapify.com</a>, create a project and copy its API key. Saved business addresses are sent to that provider for matching. Check its current plan, privacy terms and limits.</p>
          <form action={updateMapGeocoding} className="space-y-3 mt-4 max-w-xl">
            <Field label="Geoapify API key"><input name="geoapify_key" type="password" autoComplete="new-password" placeholder={mapConfigured ? "Leave blank to keep current key" : "Paste provider API key"} className={inputClass}/></Field>
            <p className="text-[10px] text-ink-400">Stored encrypted on the server; never returned to the dashboard or included in map tile requests. A private Nominatim endpoint can instead be configured by your deployment administrator.</p>
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="remove_geocoder"/>Remove saved provider key</label>
            <button type="submit" className={btnPrimary}>Save map configuration</button>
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
