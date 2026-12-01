import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Printer, Truck } from "lucide-react";
import { db } from "@/lib/db";
import {
  PageHeader,
  Card,
  StatusBadge,
  btnPrimary,
  btnSecondary,
  TableWrap,
  Th,
  Td,
} from "@/components/ui";
import DeleteButton from "@/components/DeleteButton";
import { setChallanStatus, deleteChallan } from "@/lib/actions";
import { formatDate } from "@/lib/utils";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ChallanDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard");

  const { id } = await params;
  const c = await db.deliveryChallan.findUnique({
    where: { id },
    include: {
      customer: true,
      order: { select: { id: true, number: true } },
      items: { include: { product: { select: { name: true, sku: true, unit: true } } } },
    },
  });
  if (!c) notFound();

  const totalQty = c.items.reduce((s, it) => s + it.qty, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Orders"
        title={c.number}
        subtitle={`Delivery challan · ${c.customer.shopName || c.customer.name} · ${formatDate(c.date)}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/challans" className={btnSecondary}>
              <ArrowLeft size={16} /> Challans
            </Link>
            <Link href={`/challans/${c.id}/print`} className={btnPrimary}>
              <Printer size={15} /> Print
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="xl:col-span-2">
          <div className="flex items-center justify-between p-5 pb-3">
            <h2 className="font-bold text-ink-900">Items dispatched · {totalQty} units</h2>
            <StatusBadge status={c.status} />
          </div>
          <TableWrap>
            <thead>
              <tr><Th>Product</Th><Th>Qty</Th><Th>Unit</Th></tr>
            </thead>
            <tbody>
              {c.items.map((it) => (
                <tr key={it.id}>
                  <Td>
                    <span className="font-semibold">{it.product.name}</span>
                    <span className="block text-[10px] text-ink-400 font-mono">{it.product.sku}</span>
                  </Td>
                  <Td className="font-bold">{it.qty}</Td>
                  <Td className="text-ink-500">{it.unit || it.product.unit}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="font-bold text-ink-900 flex items-center gap-2"><Truck size={16} /> Workflow</h2>
            <form action={setChallanStatus} className="mt-3 flex gap-2">
              <input type="hidden" name="id" value={c.id} />
              <select name="status" defaultValue={c.status} className="flex-1 rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm">
                {["Dispatched", "Delivered", "Cancelled"].map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
              <button type="submit" className={btnSecondary}>Update</button>
            </form>
            {c.status !== "Delivered" && (
              <div className="mt-3 pt-3 border-t border-canvas">
                <DeleteButton action={deleteChallan} id={c.id} label="Delete this challan" />
              </div>
            )}
          </Card>

          <Card className="p-5 text-[12px] space-y-2">
            <h2 className="font-bold text-ink-900 !mb-3">Transport</h2>
            <p className="flex justify-between"><span className="text-ink-500">Transporter</span><span className="font-semibold text-right">{c.carrier || "—"}</span></p>
            <p className="flex justify-between"><span className="text-ink-500">Vehicle no.</span><span className="font-semibold font-mono">{c.vehicleNo || "—"}</span></p>
            <p className="flex justify-between"><span className="text-ink-500">Driver</span><span className="font-semibold">{c.driverName || "—"}</span></p>
            <p className="flex justify-between"><span className="text-ink-500">Linked order</span><span className="font-semibold">{c.order ? <Link href={`/sales/${c.order.id}`} className="text-brand-emerald hover:underline">{c.order.number}</Link> : "—"}</span></p>
            {c.notes && <p className="pt-2 border-t border-canvas text-ink-600 whitespace-pre-line">{c.notes}</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}
