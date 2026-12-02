import { formatCurrency, formatDate } from "@/lib/utils";

export type PurchaseDocItem = {
  name: string;
  sku?: string | null;
  unit?: string | null;
  qty: number;
  freeQty: number;
  batchNo?: string | null;
  mfgDate?: Date | string | null;
  expDate?: Date | string | null;
  price: number;
  discountPct: number;
  taxLabel: string;
  taxPct: number;
  cessPct: number;
  amount: number;
};

/**
 * Print-ready GST Purchase Bill (A4 landscape-friendly):
 * supplier header, transport block, line tax breakup, totals, RCM notice, T&C.
 */
export default function PurchaseBillDoc({
  number,
  date,
  billDate,
  status,
  company,
  supplier,
  transport,
  items,
  totals,
  reverseCharge,
  termsTitle,
  terms,
  paymentType,
  referenceNo,
  copies,
  notes,
}: {
  number: string;
  date: Date | string;
  billDate?: Date | string | null;
  status?: string;
  company: { name: string; address?: string; phone?: string; email?: string; gstin?: string };
  supplier: { name: string; lines?: string[] };
  transport: {
    transportName?: string | null;
    vehicleNo?: string | null;
    deliveryDate?: Date | string | null;
    deliveryLocation?: string | null;
    ewayBillNo?: string | null;
  };
  items: PurchaseDocItem[];
  totals: { label: string; value: string; strong?: boolean }[];
  reverseCharge?: boolean;
  termsTitle?: string | null;
  terms?: string | null;
  paymentType?: string | null;
  referenceNo?: string | null;
  copies?: number | null;
  notes?: string | null;
}) {
  return (
    <div className="bg-white text-ink-900 border border-line rounded-2xl p-6 sm:p-8 max-w-5xl mx-auto print:border-0 print:rounded-none print:p-0 print:max-w-none">
      {/* Company + doc header */}
      <div className="flex flex-wrap items-start justify-between gap-6 border-b-2 border-ink-900 pb-5">
        <div className="flex items-start gap-3 max-w-md">
          <span className="w-11 h-11 rounded-2xl bg-brand-black text-white flex items-center justify-center font-extrabold text-lg shrink-0">
            {company.name.trim().charAt(0).toUpperCase() || "T"}
          </span>
          <span>
            <span className="block font-extrabold text-[15px] leading-tight">{company.name}</span>
            {company.address && <span className="block text-[10px] text-ink-500 leading-snug mt-1">{company.address}</span>}
            <span className="block text-[10px] text-ink-500 mt-1">
              {company.phone && <>📞 {company.phone}</>}
              {company.phone && company.email && "  ·  "}
              {company.email && <>✉ {company.email}</>}
            </span>
            {company.gstin && <span className="block text-[10px] font-bold text-ink-700 mt-0.5">GSTIN: {company.gstin}</span>}
          </span>
        </div>
        <div className="text-right">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-ink-400">Purchase Bill</p>
          <p className="mt-1 text-2xl font-black tracking-tight">{number}</p>
          <p className="mt-1 text-[11px] text-ink-500">Bill Date: {formatDate(billDate || date)}</p>
          {status && (
            <span className="inline-block mt-1.5 text-[10px] font-extrabold uppercase tracking-wider border border-ink-900 rounded px-2 py-0.5">
              {status}
            </span>
          )}
        </div>
      </div>

      {/* Supplier + transport */}
      <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-6 text-[11px]">
        <div>
          <p className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-ink-400">Supplier (Bill from)</p>
          <p className="mt-1 font-bold">{supplier.name}</p>
          {supplier.lines?.map((l, i) => (
            <p key={i} className="text-ink-500 leading-snug">{l}</p>
          ))}
        </div>
        <div className="md:text-right">
          <p className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-ink-400">Transport &amp; Delivery</p>
          <div className="mt-1 space-y-0.5 text-ink-600">
            {transport.transportName && <p><span className="text-ink-400">Transport:</span> {transport.transportName}</p>}
            {transport.vehicleNo && <p><span className="text-ink-400">Vehicle No.:</span> {transport.vehicleNo}</p>}
            {transport.deliveryDate && <p><span className="text-ink-400">Delivery:</span> {formatDate(transport.deliveryDate)}{transport.deliveryLocation ? ` · ${transport.deliveryLocation}` : ""}</p>}
            {transport.ewayBillNo && <p><span className="text-ink-400">E-Way Bill:</span> {transport.ewayBillNo}</p>}
            {!transport.transportName && !transport.vehicleNo && !transport.ewayBillNo && <p className="text-ink-400">—</p>}
          </div>
        </div>
      </div>

      {/* Items with tax breakup */}
      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[860px] text-[10.5px] border-collapse">
          <thead>
            <tr className="border-y-2 border-ink-900 text-left">
              <th className="py-2 pr-2 w-7">#</th>
              <th className="py-2 pr-2">Item</th>
              <th className="py-2 pr-2">Batch</th>
              <th className="py-2 pr-2">Exp.</th>
              <th className="py-2 pr-2 text-right">Qty</th>
              <th className="py-2 pr-2 text-right">Rate</th>
              <th className="py-2 pr-2 text-right">Disc %</th>
              <th className="py-2 pr-2">Tax</th>
              <th className="py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={i} className="border-b border-line align-top">
                <td className="py-2 pr-2 text-ink-400">{i + 1}</td>
                <td className="py-2 pr-2">
                  <span className="font-semibold">{it.name}</span>
                  {it.sku && <span className="block text-[8.5px] text-ink-400 font-mono">{it.sku}</span>}
                  {it.freeQty > 0 && <span className="block text-[8.5px] text-ink-500">Free: {it.freeQty}{it.unit ? ` ${it.unit}` : ""}</span>}
                </td>
                <td className="py-2 pr-2">{it.batchNo || "—"}</td>
                <td className="py-2 pr-2">{it.expDate ? formatDate(it.expDate) : "—"}</td>
                <td className="py-2 pr-2 text-right">{it.qty}{it.unit ? ` ${it.unit}` : ""}</td>
                <td className="py-2 pr-2 text-right">{formatCurrency(it.price)}</td>
                <td className="py-2 pr-2 text-right">{it.discountPct > 0 ? `${it.discountPct}%` : "—"}</td>
                <td className="py-2 pr-2">{it.taxLabel}{it.cessPct > 0 ? ` +${it.cessPct}% cess` : ""}</td>
                <td className="py-2 text-right font-semibold">{formatCurrency(it.amount)}</td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={9} className="py-6 text-center text-ink-400">No line items.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Totals */}
      {totals.length > 0 && (
        <div className="mt-4 flex justify-end">
          <div className="w-72 text-[11px] space-y-1.5">
            {totals.map((t, i) => (
              <p
                key={i}
                className={
                  t.strong
                    ? "flex justify-between border-t-2 border-ink-900 pt-2 text-sm font-black"
                    : "flex justify-between text-ink-600"
                }
              >
                <span>{t.label}</span>
                <span>{t.value}</span>
              </p>
            ))}
          </div>
        </div>
      )}

      {reverseCharge && (
        <p className="mt-3 text-[10px] font-extrabold uppercase tracking-wider text-ink-900 border border-ink-900 rounded-lg px-3 py-1.5 inline-block">
          Tax payable on reverse charge basis (RCM)
        </p>
      )}

      {/* Payment + T&C */}
      <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="border border-line rounded-xl p-3 text-[11px]">
          <p className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-ink-400">Payment</p>
          <div className="mt-1 space-y-0.5 text-ink-600">
            <p><span className="text-ink-400">Payment Type:</span> {paymentType || "Credit"}</p>
            {referenceNo && <p><span className="text-ink-400">Reference No.:</span> {referenceNo}</p>}
            {copies && copies > 1 && <p><span className="text-ink-400">Copies:</span> {copies}</p>}
          </div>
        </div>
        {(termsTitle || terms) && (
          <div className="border border-line rounded-xl p-3 text-[11px]">
            <p className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-ink-400">{termsTitle || "Terms & Conditions"}</p>
            {terms && <p className="mt-1 text-ink-600 whitespace-pre-line leading-snug">{terms}</p>}
          </div>
        )}
      </div>

      {notes && (
        <div className="mt-4 border border-line rounded-xl p-3">
          <p className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-ink-400">Notes</p>
          <p className="mt-1 text-[11px] text-ink-600 whitespace-pre-line">{notes}</p>
        </div>
      )}

      <p className="mt-6 border-t border-line pt-3 text-center text-[9px] text-ink-400">
        This is a computer-generated purchase bill and does not require a signature.
      </p>
    </div>
  );
}
