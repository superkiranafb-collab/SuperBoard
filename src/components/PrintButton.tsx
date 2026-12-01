"use client";

import { Printer } from "lucide-react";
import { btnPrimary } from "@/components/ui";

export default function PrintButton({ label = "Print" }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={`no-print ${btnPrimary}`}>
      <Printer size={15} /> {label}
    </button>
  );
}
