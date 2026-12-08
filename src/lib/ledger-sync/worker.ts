import {db} from '@/lib/db';
import {eventSchema} from './validation';
import {receive} from './service';
import {postSale} from './post';
import {postPurchase} from './purchases';
import {postInvoiceGroup} from './groups';
import {z} from 'zod';
import {collectPayment} from './payments';
import {BridgeError} from './auth';
export type QueueJob={id:string;owner_id:string;created_at:string;entry_id?:string;lines?:{externalId:string;revision:number}[];revision?:number;historical?:boolean;operation?:string;entry_snapshot?:Record<string,unknown>;amount?:number|string;method?:string};
export interface QueueSource{page:(queue:string,cursor:{createdAt:Date|null;jobId:string|null}|null)=>Promise<QueueJob[]>;approved:(owner:string)=>Promise<boolean>;ack:(queue:string,job:QueueJob)=>Promise<void>}
const queues=['superboard_outbox','superboard_collection_queue','superboard_invoice_queue'] as const;
export async function runDeliveryWorker(source:QueueSource){
 if(process.env.LEDGER_BRIDGE_INTAKE_ENABLED!=='true')throw new BridgeError('Ledger integration is disabled',503);
 const counts={received:0,posted:0,review:0,failed:0};
 for(const queue of queues){
  const cursor=await db.ledgerWorkerCursor.findUnique({where:{queue}}),jobs=await source.page(queue,cursor);
  for(const job of jobs){try{
   if(!await source.approved(job.owner_id))throw new BridgeError('Owner approval revoked or pending',403);
   const identity=await db.ledgerMapping.findUnique({where:{kind_externalKey:{kind:'identity',externalKey:job.owner_id}}});if(!identity?.active)throw new BridgeError('Identity mapping inactive',403);
   const emp=await db.employee.findUnique({where:{id:identity.targetId}});if(!emp?.active||emp.status!=='Active')throw new BridgeError('Employee inactive; administrator reconciliation required',403);
   if(queue==='superboard_invoice_queue'){
    const lines=z.array(z.object({externalId:z.string().uuid(),revision:z.number().int().positive()}).strict()).min(1).max(100).parse(job.lines);
    if(new Set(lines.map(l=>l.externalId)).size!==lines.length)throw new BridgeError('Duplicate finalised lines');
    const events=await db.ledgerEvent.findMany({where:{ownerId:job.owner_id,externalId:{in:lines.map(l=>l.externalId)}},select:{id:true}});
    if(events.length!==lines.length)throw new BridgeError('Finalised lines have not all arrived; retry pending',409);
    await postInvoiceGroup(events.map(e=>e.id),job.owner_id,lines);counts.posted++;
   }else if(queue==='superboard_collection_queue'){
    await collectPayment({requestId:job.id,externalId:job.entry_id,amount:Number(job.amount),method:job.method},job.owner_id,emp.id);counts.posted++;
   }else{
    const e=job.entry_snapshot;if(!e)throw new BridgeError('Missing source snapshot');
    const input=eventSchema.parse({externalId:job.entry_id,revision:Number(job.revision),historical:job.historical,operation:job.operation,entry:{entry_date:e['entry_date'],type:e['type'],item:e['item'],category:e['category'],qty:Number(e['qty']),unit:e['unit'],rate:Number(e['rate']),amount:Number(e['amount']),paid:e['paid']==null?null:Number(e['paid']),party:e['party'],invoice:e['invoice']??'',created_by:e['created_by'],taxMode:e['tax_mode']==='exclusive'?'inclusive':e['tax_mode']??'unknown',inputTaxMode:e['tax_mode']??'unknown',...(e['gst_rate']==null?{}:{gstRate:Number(e['gst_rate'])}),paymentMethod:e['payment_method']??'Unknown'}});
    const receipt=await receive(input,job.owner_id,emp.id);counts.received++;
    const saved=await db.ledgerEvent.findUniqueOrThrow({where:{id:receipt.id}});
    if(!input.historical&&input.operation==='upsert'&&(!input.entry.invoice.trim()||saved.linkedOrderId||saved.linkedPurchaseId)&&process.env.LEDGER_FINANCIAL_POSTING_ENABLED==='true'){
     await (input.entry.type==='P'?postPurchase(receipt.id):postSale(receipt.id));counts.posted++;
    }else counts.review++;
   }
   await source.ack(queue,job);
   await db.ledgerDeliveryIssue.updateMany({where:{id:queue+':'+job.id},data:{resolved:true}});
  }catch(error){counts.failed++;const message=error instanceof BridgeError?error.message:'Queue delivery failed; retry or review required';await db.ledgerDeliveryIssue.upsert({where:{id:queue+':'+job.id},create:{id:queue+':'+job.id,ownerId:job.owner_id,queue,jobId:job.id,message},update:{message,resolved:false,attempts:{increment:1}}});}}
  const last=jobs.at(-1);await db.ledgerWorkerCursor.upsert({where:{queue},create:{queue,createdAt:last?new Date(last.created_at):null,jobId:last?.id??null},update:{createdAt:last?new Date(last.created_at):null,jobId:last?.id??null}});
 }
 return counts;
}
export function supabaseQueueSource():QueueSource{
 const raw=process.env.LEDGER_SUPABASE_URL?.replace(/\/$/,''),key=process.env.LEDGER_SUPABASE_SERVICE_ROLE_KEY;
 if(!raw||!key)throw new BridgeError('Background queue credentials are not configured',503);
 const url=new URL(raw);if(url.protocol!=='https:'||!url.hostname.endsWith('.supabase.co')||url.origin!==raw)throw new BridgeError('Use the configured Supabase project HTTPS origin',503);
 const call=async(path:string,init:RequestInit={})=>{const res=await fetch(raw+'/rest/v1/'+path,{...init,headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',...init.headers},cache:'no-store',signal:AbortSignal.timeout(15000)});if(!res.ok)throw new BridgeError('Supabase queue request failed',502);return res;};
 return {
  page:async(queue,cursor)=>{const params=new URLSearchParams({select:'*',acknowledged_at:'is.null',order:'created_at.asc,id.asc',limit:'50'});if(cursor?.createdAt&&cursor.jobId)params.set('or',`(created_at.gt.${cursor.createdAt.toISOString()},and(created_at.eq.${cursor.createdAt.toISOString()},id.gt.${cursor.jobId}))`);return (await call(queue+'?'+params)).json();},
  approved:async owner=>{const params=new URLSearchParams({select:'approved',id:'eq.'+owner});const rows=await (await call('profiles?'+params)).json();return rows[0]?.approved===true;},
  ack:async(queue,job)=>{const params=new URLSearchParams({id:'eq.'+job.id,owner_id:'eq.'+job.owner_id,acknowledged_at:'is.null'});await call(queue+'?'+params,{method:'PATCH',body:JSON.stringify({acknowledged_at:new Date().toISOString()})});},
 };
}
