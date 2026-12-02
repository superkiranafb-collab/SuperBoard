"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Upload } from "lucide-react";
const paths:Record<string,string>={"/leads":"leads","/leads/pipeline":"leads","/sales":"orders","/quotations":"quotations","/proforma":"proforma","/invoices":"invoices","/payments":"payments","/challans":"challans","/returns":"returns","/purchases":"purchases","/inventory":"products","/manufacturing":"bom","/manufacturing/bom":"bom","/manufacturing/production-orders":"production","/customers":"customers","/suppliers":"suppliers","/employees":"team","/finance":"finance"};
export default function ImportShortcut(){const module=paths[usePathname()];return module?<Link href={`/imports?module=${module}`} className="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2.5 text-xs font-bold text-ink-700 hover:bg-canvas"><Upload size={15}/>Import Data</Link>:null;}
