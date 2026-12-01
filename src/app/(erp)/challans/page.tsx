import Link from "next/link";
import { Plus, PackageCheck } from "lucide-react";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/utils";
import {
  PageHeader,
  Card,
  StatusBadge,
  TableWrap,
  Th,
  Td,
  EmptyState,
  NewButton,
} from "@/components/ui";
import CsvButton from "@/components/CsvButton";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ChallansPage() {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard");

  const challans = await db.deliveryChallan.findMany({
    include: {
      customer: { select: { id: true, name: true, shopName: true } },
      order: { select: { id: true, number: true } },
      items: true,
    },
    orderBy: { date: "desc" },
  });
  const inTransit = challans.filter((c) => c.status === "Dispatched").length;

  return (
    <div>
      <PageHeader
        eyebrow="Orders"
        title="Delivery Challans"
        subtitle={`${challans.length} challans · ${inTransit} in transit`}
        action={
          <NewButton href="/challans/new">
            <Plus size={16} /> Add Challan
          </NewButton>
        }
      />

      <Card>
        <div className="flex items-center justify-between p-5 pb-3">
          <h2 className="font-bold text-ink-900">All challans</h2>
          <CsvButton
            filename="delivery-challans.csv"
            rows={challans.map((c) => ({
              Number: c.number,
              Customer: c.customer.shopName || c.customer.name,
              Order: c.order?.number || "",
              Date: formatDate(c.date),
              Items: c.items.length,
              Carrier: c.carrier || "",
              Vehicle: c.vehicleNo || "",
              Status: c.status,
            }))}
          />
        </div>
        <TableWrap>
          <thead>
            <tr>
              <Th>Number</Th>
              <Th>Customer</Th>
              <Th>Order</Th>
              <Th>Date</Th>
              <Th>Items</Th>
              <Th>Vehicle</Th>
              <Th>Status</Th>
              <Th className="text-right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {challans.map((c) => (
              <tr key={c.id} className="hover:bg-canvas/60">
                <Td className="font-mono font-bold text-[13px]">{c.number}</Td>
                <Td className="font-semibold">{c.customer.shopName || c.customer.name}</Td>
                <Td className="text-ink-500">{c.order?.number || "—"}</Td>
                <Td className="text-ink-500">{formatDate(c.date)}</Td>
                <Td>{c.items.length}</Td>
                <Td className="font-mono text-[12px]">{c.vehicleNo || "—"}</Td>
                <Td><StatusBadge status={c.status} /></Td>
                <Td className="text-right">
                  <Link href={`/challans/${c.id}`} className="text-[12px] font-bold text-brand-emerald hover:underline">
                    Open →
                  </Link>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
        {challans.length === 0 && (
          <EmptyState
            title="No delivery challans yet"
            description="Create a challan when goods leave the warehouse — link it to an order to pre-fill items."
            action={
              <NewButton href="/challans/new">
                <Plus size={16} /> Add Challan
              </NewButton>
            }
          />
        )}
      </Card>
    </div>
  );
}
