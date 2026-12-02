import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { importAccess } from "@/lib/imports/auth";
import { importContext,prepareRecord,type Payload } from "@/lib/imports/prepare";
import { applyImportedRecord } from "@/lib/imports/write";
import { revalidatePath } from "next/cache";
export const maxDuration=60;
export async function POST(req:Request){let lease:string|null=null;const lockKey="import_apply_lease";try{
 if(req.headers.get("sec-fetch-site")==="cross-site")return NextResponse.json({error:"Forbidden"},{status:403});
 const input=await req.json();const batch=await db.importBatch.findUnique({where:{id:String(input.batchId)},include:{entries:true}});if(!batch)throw Error("Import batch not found.");
 const {user,spec}=await importAccess(batch.module);if(user.id!==batch.userId&&user.role!=="Admin")throw Error("Forbidden");
 if(input.confirm!==true)throw Error("Confirm that you reviewed the mapping and extracted values.");
 if(["orders","invoices","payments","purchases","finance"].includes(spec.id)&&input.confirmImpact!==true)throw Error("Confirm the financial/stock impact first.");
 const decisions=input.decisions as Record<string,string>;if(!decisions||typeof decisions!=="object")throw Error("Choose actions before importing.");
 const ids=Object.keys(decisions);if(ids.length>10)throw Error("Process up to 10 records per request.");
 await db.setting.upsert({where:{key:lockKey},create:{key:lockKey,value:"0"},update:{}});
 const lock=await db.setting.findUniqueOrThrow({where:{key:lockKey}});
 if(Number(lock.value)>Date.now())throw Error("Another import is applying records. Wait a moment, then continue this preview.");
 const proposed=String(Date.now()+90000);const locked=await db.setting.updateMany({where:{key:lockKey,value:lock.value},data:{value:proposed}});
 if(!locked.count)throw Error("Another import started. Try again shortly.");lease=proposed;
 for(const id of ids){const entry=batch.entries.find(e=>e.id===id);if(!entry)throw Error("Invalid row selection.");const operation=decisions[id];if(!["create","skip","update"].includes(operation))throw Error("Invalid import action.");
  if(entry.status!=="ready")continue;
  if(operation==="skip"){await db.importEntry.updateMany({where:{id,status:"ready"},data:{status:"skipped",result:"Skipped by reviewer"}});continue;}
  if(entry.matchedId&&operation!=="update")throw Error("Matched records must be skipped or explicitly updated.");
  if(operation==="update"&&(!spec.update||!entry.matchedId))throw Error("This record cannot be updated by import.");
  const claim=await db.importEntry.updateMany({where:{id,status:"ready"},data:{status:"processing",result:"Applying reviewed record; interrupted writes must be inspected, not retried."}});if(!claim.count)continue;
  try{
   const stored=entry.payload as unknown as Payload;const ctx=await importContext();const fresh=prepareRecord(spec,stored.sourceRows,ctx);
   if(fresh.issues.length)throw Error(fresh.issues.join(" "));
   if(fresh.matchedId!==entry.matchedId)throw Error("Existing records changed since preview. Generate a new preview.");
   if(operation==="update"&&JSON.stringify(Object.entries(fresh.matched||{}).sort(([a],[b])=>a.localeCompare(b)))!==JSON.stringify(Object.entries((entry.matched as Record<string,unknown>)||{}).sort(([a],[b])=>a.localeCompare(b))))throw Error("The matched record changed since preview. Review it again before updating.");
   const target=await applyImportedRecord(spec,fresh.payload,operation==="update"?entry.matchedId:null);
   await db.importEntry.update({where:{id},data:{status:operation==="update"?"updated":"imported",targetId:target.id,result:"Applied successfully"}});
  }catch(e){await db.importEntry.update({where:{id},data:{status:"needs_review",result:e instanceof Error?e.message:"Could not apply record. Inspect before retrying."}});}
 }
 const remaining=await db.importEntry.count({where:{batchId:batch.id,status:{in:["ready","processing"]}}});await db.importBatch.update({where:{id:batch.id},data:{state:remaining?"review":"completed"}});
 revalidatePath("/","layout");return NextResponse.json({ok:true,remaining});
}catch(e){const error=e instanceof Error?e.message:"Import failed";return NextResponse.json({error},{status:error==="Unauthorized"?401:error==="Forbidden"?403:400});}finally{if(lease)await db.setting.updateMany({where:{key:lockKey,value:lease},data:{value:"0"}});}}
