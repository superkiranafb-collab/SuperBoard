import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { importAccess } from "@/lib/imports/auth";
import { importContext, prepareRecord } from "@/lib/imports/prepare";
export const maxDuration=60;
export async function POST(req:Request){try{
 if(req.headers.get("sec-fetch-site")==="cross-site")return NextResponse.json({error:"Forbidden"},{status:403});
 const raw=await req.text();if(raw.length>2000000)throw Error("Preview is limited to 2 MB of extracted data. Split the file.");
 const input=JSON.parse(raw);const {user,spec}=await importAccess(String(input.module));
 const table=input.table as unknown;
 if(!Array.isArray(table)||table.length<2||table.length>501||table.some(r=>!Array.isArray(r)||r.length>60||r.some(c=>typeof c!=="string"||c.length>4000)))throw Error("Use 1–500 data rows, up to 60 columns, and cells under 4,000 characters. Split larger files.");
 const mapping=input.mapping as Record<string,string>;
 if(!mapping||typeof mapping!=="object"||Array.isArray(mapping))throw Error("Invalid column mapping.");
 for(const f of spec.fields){const col=mapping[f.key];if(f.required&&(col===undefined||col===""))throw Error(`Map required field: ${f.label}`);if(col!==undefined&&col!==""&&(!/^\d+$/.test(String(col))||Number(col)>59))throw Error("Invalid source column.");}
 const indices=Object.values(mapping).filter(v=>v!=="");if(new Set(indices).size!==indices.length)throw Error("Each source column can only map to one field.");
 const rows=(table as string[][]).slice(1).map((row,index)=>({line:index+2,values:Object.fromEntries(spec.fields.filter(f=>mapping[f.key]!==undefined&&mapping[f.key]!=="").map(f=>[f.key,(row[Number(mapping[f.key])]||"").trim()]))})).filter(r=>Object.values(r.values).some(Boolean));
 if(!rows.length)throw Error("No non-empty data rows found.");
 const grouped=new Map<string,typeof rows>();
 for(const r of rows){const key=spec.lines&&r.values.number?`doc:${r.values.number.toLowerCase()}`:`row:${r.line}`;const group=grouped.get(key)||[];group.push(r);grouped.set(key,group);}
 const ctx=await importContext();
 const seen=new Map<string,number>();const entries=[];
 for(const group of grouped.values()){
  const result=prepareRecord(spec,group.map(r=>r.values),ctx);
  const key=result.matchedId||String(result.payload.values.sku||result.payload.values.customerCode||result.payload.values.email||result.payload.values.number||result.payload.values.phone||result.payload.values.name||JSON.stringify(result.payload.values)).toLowerCase();
  if(seen.has(key)){result.issues.push(`Another record in this file uses the same identity (row ${seen.get(key)}). Resolve before import.`);}else seen.set(key,group[0].line);
  if(new Set(group.map(r=>JSON.stringify(r.values))).size!==group.length)result.issues.push("Identical duplicate line items found in this document. Remove duplicate source rows.");
  if(input.ocr)result.warnings.push("OCR used: verify every extracted value against the original PDF before confirming.");
  entries.push({line:group[0].line,sourceLines:group.map(r=>r.line),payload:result.payload,issues:result.issues,warnings:result.warnings,matchedId:result.matchedId,matched:result.matched||undefined,status:result.issues.length?"invalid":"ready"});
 }
 const batch=await db.importBatch.create({data:{userId:user.id,module:spec.id,fileName:String(input.fileName||"Upload").slice(0,180),fileHash:String(input.fileHash||"").slice(0,80),sourceType:String(input.sourceType||"spreadsheet").slice(0,30),mapping,entries:{create:JSON.parse(JSON.stringify(entries))}},include:{entries:{orderBy:{line:"asc"}}}});
 return NextResponse.json(batch);
}catch(e){const error=e instanceof Error?e.message:"Preview failed";return NextResponse.json({error},{status:error==="Unauthorized"?401:error==="Forbidden"?403:400});}}
