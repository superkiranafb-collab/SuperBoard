import { formatCurrency, formatDate } from "@/lib/utils";

export type PrintRow = {
  name: string;
  sku?: string | null;
  qty: number;
  unit?: string | null;
  price?: number;
  amount?: number;
};

/**
 * Print-ready commercial document (A4): company header (from Settings),
 * bill-to, item table, totals. Chrome is hidden via @media print rules.
 */
export default function PrintDoc({
  title,
  number,
  date,
  status,
  company,
  party,
  rows,
  totals,
  notes,
  footerNote,
  showPrices = true,
}: {
  title: string;
  number: string;
  date: Date | string;
  status?: string;
  company: { name: string; address?: string; phone?: string; email?: string; gstin?: string };
  party: { name: string; lines?: string[] };
  rows: PrintRow[];
  totals?: { label: string; value: string; strong?: boolean }[];
  notes?: string | null;
  footerNote?: string;
  showPrices?: boolean;
}) {
  return (
    <div className="bg-white text-ink-900 border border-line rounded-2xl p-6 sm:p-8 max-w-4xl mx-auto print:border-0 print:rounded-none print:p-0 print:max-w-none">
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
          <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-ink-400">{title}</p>
          <p className="mt-1 text-2xl font-black tracking-tight">{number}</p>
          <p className="mt-1 text-[11px] text-ink-500">Date: {formatDate(date)}</p>
          {status && (
            <span className="inline-block mt-1.5 text-[10px] font-extrabold uppercase tracking-wider border border-ink-900 rounded px-2 py-0.5">
              {status}
            </span>
          )}
        </div>
      </div>

      {/* Bill to */}
      <div className="mt-5 flex flex-wrap justify-between gap-6">
        <div className="max-w-xs">
          <p className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-ink-400">Bill to</p>
          <p className="mt-1 font-bold">{party.name}</p>
          {party.lines?.map((l, i) => (
            <p key={i} className="text-[11px] text-ink-500 leading-snug">{l}</p>
          ))}
        </div>
      </div>

      {/* Items */}
      <table className="mt-5 w-full text-[11px] border-collapse">
        <thead>
          <tr className="border-y-2 border-ink-900 text-left">
            <th className="py-2 pr-2 w-8">#</th>
            <th className="py-2 pr-2">Item</th>
            <th className="py-2 pr-2 text-right">Qty</th>
            {showPrices && <th className="py-2 pr-2 text-right">Rate (₹)</th>}
            {showPrices && <th className="py-2 text-right">Amount (₹)</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-line align-top">
              <td className="py-2 pr-2 text-ink-400">{i + 1}</td>
              <td className="py-2 pr-2">
                <span className="font-semibold">{r.name}</span>
                {r.sku && <span className="block text-[9px] text-ink-400 font-mono">{r.sku}</span>}
              </td>
              <td className="py-2 pr-2 text-right">
                {r.qty}{r.unit ? ` ${r.unit}` : ""}
              </td>
              {showPrices && <td className="py-2 pr-2 text-right">{r.price !== undefined ? formatCurrency(r.price) : "—"}</td>}
              {showPrices && <td className="py-2 text-right font-semibold">{r.amount !== undefined ? formatCurrency(r.amount) : "—"}</td>}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={showPrices ? 5 : 3} className="py-6 text-center text-ink-400">
                No line items.
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {/* Totals */}
      {totals && totals.length > 0 && (
        <div className="mt-4 flex justify-end">
          <div className="w-64 text-[11px] space-y-1.5">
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

      {notes && (
        <div className="mt-5 border border-line rounded-xl p-3">
          <p className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-ink-400">Notes</p>
          <p className="mt-1 text-[11px] text-ink-600 whitespace-pre-line">{notes}</p>
        </div>
      )}

      <p className="mt-6 border-t border-line pt-3 text-center text-[9px] text-ink-400">
        {footerNote || "This is a computer-generated document and does not require a signature."}
      </p>
    </div>
  );
}
