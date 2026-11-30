"use client";

import { Printer } from "lucide-react";
import { btnSecondary } from "@/components/ui";

export default function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className={btnSecondary}
      type="button"
    >
      <Printer size={16} /> Print
    </button>
  );
}
