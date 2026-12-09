import { randomUUID } from "node:crypto";
import { Plus, IndianRupee, Wallet, Receipt, TrendingDown } from "lucide-react";
import { db } from "@/lib/db";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  PageHeader,
  Card,
  StatCard,
  StatusBadge,
  TableWrap,
  Th,
  Td,
  Field,
  inputClass,
  btnPrimary,
} from "@/components/ui";
import DeleteButton from "@/components/DeleteButton";
import { recordPayment, createExpense, deleteExpense } from "@/lib/actions";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function FinancePage() {
  { const _session = await getSession(); if (!_session || !canAccess(_session.role, "finance")) redirect("/dashboard"); }
  const [invoices, expenses] = await Promise.all([
    db.invoice.findMany({
      include: { customer: true },
      orderBy: { createdAt: "desc" },
    }),
    db.expense.findMany({ orderBy: { date: "desc" } }),
  ]);

  const receivables = invoices
    .filter((i) => i.status !== "Paid")
    .reduce((s, i) => s + (i.amount - i.paidAmount), 0);
  const collected = invoices.reduce((s, i) => s + i.paidAmount, 0);
  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
  const net = collected - totalExpenses;

  const now = new Date();
  const monthExpenses = expenses
    .filter((e) => e.date.getMonth() === now.getMonth() && e.date.getFullYear() === now.getFullYear())
    .reduce((s, e) => s + e.amount, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Money"
        title="Finance"
        subtitle="Invoices, payments and business expenses"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard label="Receivables" value={formatCurrency(receivables)} sub="Outstanding balance" icon={Receipt} tone="amber" />
        <StatCard label="Collected" value={formatCurrency(collected)} sub="Payments received" icon={IndianRupee} tone="emerald" />
        <StatCard label="Expenses (this month)" value={formatCurrency(monthExpenses)} sub={`${expenses.length} total records`} icon={TrendingDown} tone="rose" />
        <StatCard label="Net cash position" value={formatCurrency(net)} sub="Collected − expenses" icon={Wallet} tone="blue" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Invoices */}
        <Card className="xl:col-span-2">
          <div className="p-5 pb-3">
            <h2 className="font-bold text-ink-900">Invoices</h2>
            <p className="text-xs text-ink-500">Auto-created from sales orders · record payments here</p>
          </div>
          <TableWrap>
            <thead>
              <tr>
                <Th>Invoice</Th>
                <Th>Customer</Th>
                <Th>Due</Th>
                <Th>Status</Th>
                <Th className="text-right">Amount</Th>
                <Th className="text-right">Paid</Th>
                <Th className="text-right">Record payment</Th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-canvas/60">
                  <Td className="font-semibold text-brand-blue">{inv.number}</Td>
                  <Td>{inv.customer.name}</Td>
                  <Td className="text-ink-500">{formatDate(inv.dueDate)}</Td>
                  <Td>
                    <StatusBadge status={inv.status} />
                  </Td>
                  <Td className="text-right font-semibold">{formatCurrency(inv.amount)}</Td>
                  <Td className="text-right text-brand-emerald font-semibold">
                    {formatCurrency(inv.paidAmount)}
                  </Td>
                  <Td className="text-right">
                    {inv.status !== "Paid" ? (
                      <form action={recordPayment} className="flex gap-1.5 justify-end">
                <input type="hidden" name="requestId" value={randomUUID()} />
                  <select name="method" required aria-label="Collection method" className="rounded-lg border border-slate-200 px-2 text-sm">
                    <option value="">Method…</option>
                    {["Cash", "UPI", "Bank Transfer", "Cheque"].map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                        <input type="hidden" name="invoiceId" value={inv.id} />
                        <input
                          name="amount"
                          type="number"
                          min="0.01"
                          step="0.01"
                          required
                          placeholder="₹"
                          className="w-24 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm outline-none focus:border-brand-emerald"
                        />
                        <button type="submit" className="text-xs font-bold bg-brand-emerald/10 text-brand-emerald hover:bg-brand-emerald/20 rounded-lg px-2.5 py-1.5 transition">
                          Add
                        </button>
                      </form>
                    ) : (
                      <span className="text-xs text-ink-400">Fully paid</span>
                    )}
                  </Td>
                </tr>
              ))}
              {invoices.length === 0 && (
                <tr>
                  <Td colSpan={7} className="text-center text-ink-500 py-8">
                    No invoices yet. Create a sales order to generate one.
                  </Td>
                </tr>
              )}
            </tbody>
          </TableWrap>
        </Card>

        {/* Expenses */}
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="font-bold text-ink-900 mb-4">Add expense</h2>
            <form action={createExpense} className="space-y-3.5">
              <Field label="Title">
                <input name="title" required placeholder="e.g. Office rent" className={inputClass} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Category">
                  <select name="category" className={inputClass}>
                    <option>Rent</option>
                    <option>Salaries</option>
                    <option>Utilities</option>
                    <option>Transport</option>
                    <option>Marketing</option>
                    <option>Supplies</option>
                    <option>General</option>
                  </select>
                </Field>
                <Field label="Amount (₹)">
                  <input name="amount" type="number" min="0.01" step="0.01" required className={inputClass} />
                </Field>
              </div>
              <Field label="Date">
                <input name="date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} className={inputClass} />
              </Field>
              <button type="submit" className={btnPrimary + " w-full"}>
                <Plus size={15} /> Add expense
              </button>
            </form>
          </Card>

          <Card>
            <div className="p-5 pb-3">
              <h2 className="font-bold text-ink-900">Recent expenses</h2>
            </div>
            <ul className="px-5 pb-5 space-y-3">
              {expenses.slice(0, 8).map((e) => (
                <li key={e.id} className="flex items-center gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink-900 truncate">{e.title}</p>
                    <p className="text-xs text-ink-500">
                      {e.category} · {formatDate(e.date)}
                    </p>
                  </div>
                  <span className="ml-auto font-bold text-brand-rose shrink-0">
                    −{formatCurrency(e.amount)}
                  </span>
                  <DeleteButton action={deleteExpense} id={e.id} label="Delete expense" />
                </li>
              ))}
              {expenses.length === 0 && (
                <li className="text-sm text-ink-500 text-center py-4">No expenses recorded.</li>
              )}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
