"use client";

import { Trash2 } from "lucide-react";
import { btnDanger } from "@/components/ui";

export default function DeleteButton({
  action,
  id,
  label = "Delete",
}: {
  action: (formData: FormData) => Promise<void>;
  id: string;
  label?: string;
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(`Are you sure you want to ${label.toLowerCase()}?`)) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" className={btnDanger} title={label}>
        <Trash2 size={15} />
      </button>
    </form>
  );
}
