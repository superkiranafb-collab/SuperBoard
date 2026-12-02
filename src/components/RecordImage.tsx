"use client";
import { useState } from "react";
import { initials } from "@/lib/utils";
export default function RecordImage({src,name,className="w-10 h-10"}:{src?:string|null;name:string;className?:string}) {
 const [failed,setFailed]=useState<string|null>(null);
 return src && failed!==src ? <img src={src} alt={name} className={`${className} object-cover rounded-xl border border-line shrink-0 bg-white`} onError={()=>setFailed(src)}/> : <span title={name} className={`${className} rounded-xl bg-orange-50 text-orange-700 text-xs font-extrabold flex items-center justify-center shrink-0`}>{initials(name)}</span>;
}
