import {Prisma} from '@prisma/client';
import {db} from '@/lib/db';
import {BridgeError} from './auth';
import {eventSchema} from './validation';
import {inspect} from './service';
/** Historical purchases link to a received bill only; never receive stock again. */
export async function linkPurchaseHistory(ids:string[],purchaseId:string,adminId:string,reason:string){
 if(!ids.length||ids.length>100||new Set(ids).size!==ids.length)throw new BridgeError('Choose 1–100 distinct review rows');
 const rows=await db.ledgerEvent.findMany({where:{id:{in:ids},state:'review',linkedPurchaseId:null,linkedOrderId:null}});if(rows.length!==ids.length)throw new BridgeError('Rows changed; refresh',409);
 const inputs=rows.map(r=>eventSchema.parse(r.payload)),first=inputs[0].entry,owner=rows[0].ownerId;
 if(inputs.some((i,n)=>i.operation!=='upsert'||i.entry.type!=='P'||rows[n].ownerId!==owner||i.entry.party!==first.party||i.entry.entry_date!==first.entry_date||i.entry.invoice!==first.invoice))throw new BridgeError('Group must be one supplier, creator, date and invoice');
 if(ids.length>1&&!first.invoice.trim())throw new BridgeError('Multi-line history needs an explicit invoice number');
 if(first.invoice){const siblings=await db.ledgerEvent.findMany({where:{ownerId:owner,state:'review',AND:[{payload:{path:['entry','invoice'],equals:first.invoice}},{payload:{path:['entry','entry_date'],equals:first.entry_date}},{payload:{path:['entry','type'],equals:'P'}}]},select:{id:true}});if(siblings.some(s=>!ids.includes(s.id)))throw new BridgeError('Select every reviewed row of this invoice');}
 const identity=await db.ledgerMapping.findUnique({where:{kind_externalKey:{kind:'identity',externalKey:owner}}});if(!identity?.active)throw new BridgeError('Identity mapping required');
 const reviews=await Promise.all(inputs.map(i=>inspect(i,identity.targetId)));
 for(const r of reviews){const issues=r.issues.filter(s=>!s.startsWith('Historical review:')&&!s.startsWith('Possible existing purchase:'));if(issues.length||!r.totals)throw new BridgeError(issues.join(' ')||'Tax review required');}
 const po=await db.purchaseOrder.findUnique({where:{id:purchaseId},include:{items:true,payments:true}});
 const total=reviews.reduce((s,r)=>s+r.totals!.total,0),tax=reviews.reduce((s,r)=>s+r.totals!.tax,0),paid=inputs.reduce((s,i,n)=>s+(i.entry.paid??reviews[n].totals!.total),0);
 if(!po||po.status!=='Received'||po.supplierId!==reviews[0].partyId||po.date.toISOString().slice(0,10)!==first.entry_date||Math.abs(po.total-total)>.01||Math.abs(po.taxTotal-tax)>.01||Math.abs(po.paidAmount-paid)>.01||Math.abs(po.payments.reduce((s,p)=>s+p.amount,0)-paid)>.01)throw new BridgeError('Purchase/supplier/date/tax/totals/payments mismatch; review opening balances');
 const expected=new Map<string,number>(),actual=new Map<string,number>();for(const r of reviews)expected.set(r.productId!, (expected.get(r.productId!)??0)+r.quantity);for(const i of po.items)actual.set(i.productId,(actual.get(i.productId)??0)+i.qty);
 if(expected.size!==actual.size||[...expected].some(([id,q])=>actual.get(id)!==q))throw new BridgeError('Invoice group SKU quantities do not match');
 const changed=await db.$queryRaw<{id:string}[]>(Prisma.sql`
 WITH locked_purchase AS MATERIALIZED(SELECT id FROM "PurchaseOrder" WHERE id=${po.id} AND "updatedAt"=${po.updatedAt} AND status='Received' AND "paidAmount"=${paid} FOR UPDATE),
 locked_events AS MATERIALIZED(SELECT id FROM "LedgerEvent" WHERE (${Prisma.join(rows.map(r=>Prisma.sql`(id=${r.id} AND revision=${r.revision} AND digest=${r.digest})`),' OR ')}) AND state='review' AND "linkedPurchaseId" IS NULL AND "linkedOrderId" IS NULL AND EXISTS(SELECT 1 FROM locked_purchase) FOR UPDATE),
 claim AS(INSERT INTO "LedgerPurchaseHistoryClaim"("purchaseId","eventIds","reviewedBy",reason) SELECT ${po.id},${JSON.stringify(ids)}::jsonb,${adminId},${reason} WHERE (SELECT COUNT(*) FROM locked_events)=${rows.length} AND NOT EXISTS(SELECT 1 FROM "LedgerEvent" WHERE "linkedPurchaseId"=${po.id}) ON CONFLICT DO NOTHING RETURNING "purchaseId"),
 changed AS(UPDATE "LedgerEvent" SET state='linked',"linkedPurchaseId"=${po.id},"reviewedBy"=${adminId},"reviewedAt"=NOW(),"updatedAt"=NOW(),issues=${JSON.stringify([reason])}::jsonb WHERE id IN(SELECT id FROM locked_events) AND EXISTS(SELECT 1 FROM claim) RETURNING id) SELECT id FROM changed`);
 if(changed.length!==rows.length)throw new BridgeError('Review/purchase changed or already linked; nothing linked',409);
 return {linked:changed.length,purchaseId:po.id,financialWrites:0};
}
