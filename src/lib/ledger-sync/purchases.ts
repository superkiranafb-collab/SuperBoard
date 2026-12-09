import { createHash, randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { BridgeError } from './auth';
import { eventSchema, externalKey } from './validation';
import { inspect } from './service';

/** Receipt, stock, supplier payment and source link commit as a single statement. */
export async function postPurchase(eventId:string){
 if(process.env.LEDGER_FINANCIAL_POSTING_ENABLED!=='true')throw new BridgeError('Financial posting disabled',503);
 const event=await db.ledgerEvent.findUnique({where:{id:eventId}});if(!event)throw new BridgeError('Event not found',404);
 if(event.linkedPurchaseId)return {purchaseId:event.linkedPurchaseId,replay:true};
 const input=eventSchema.parse(event.payload),e=input.entry,cutover=process.env.LEDGER_CUTOVER_DATE;
 if(!cutover||!/^\d{4}-\d{2}-\d{2}$/.test(cutover))throw new BridgeError('Reviewed cutover required',503);
 if(input.historical||e.entry_date<cutover||e.type!=='P'||input.operation!=='upsert')throw new BridgeError('Historical purchases and reversals require reconciliation',409);
 const identity=await db.ledgerMapping.findUnique({where:{kind_externalKey:{kind:'identity',externalKey:event.ownerId}}});
 if(!identity?.active||(identity.config as {canPurchase?:boolean})?.canPurchase!==true)throw new BridgeError('Purchasing permission required',403);
 const review=await inspect(input,identity.targetId);
 if(review.issues.length||!review.totals||!review.productId||!review.partyId){const winner=await db.ledgerEvent.findUnique({where:{id:event.id}});if(winner?.linkedPurchaseId)return {purchaseId:winner.linkedPurchaseId,replay:true};throw new BridgeError(review.issues.join(' ')||'Unresolved mapping',409);}
 const {subtotal,tax,total}=review.totals,paid=e.paid??total;
 if(total<=0||paid<0||paid>total||(paid>0&&['Unknown','Credit'].includes(e.paymentMethod)))throw new BridgeError('Invalid supplier payment',409);
 const id=randomUUID(),number='GG-P-'+event.externalId;
 const claimKey=e.invoice.trim()?createHash('sha256').update(JSON.stringify(['purchase',review.partyId,e.invoice.trim().toLowerCase()])).digest('hex'):'purchase-event:'+event.externalId;
 const result=await db.$queryRaw<{purchaseId:string}[]>(Prisma.sql`
 WITH locked AS MATERIALIZED(
 SELECT ev.id,p.id AS pid FROM "LedgerEvent" ev
 JOIN "Product" p ON p.id=${review.productId} AND p.active=true AND p."gstRate"=${e.gstRate!}
 JOIN "Supplier" s ON s.id=${review.partyId}
 JOIN "Employee" emp ON emp.id=${identity.targetId} AND emp.active=true AND emp.status='Active'
 JOIN "LedgerMapping" im ON im.kind='identity' AND im."externalKey"=${event.ownerId} AND im."targetId"=emp.id AND im.active=true AND im.config->>'canPurchase'='true'
 JOIN "LedgerMapping" pm ON pm.kind='product' AND pm."externalKey"=${externalKey(e.item,e.unit)} AND pm."targetId"=p.id AND pm.active=true AND (pm.config->>'unitFactor')::numeric=${review.quantity/e.qty}
 JOIN "LedgerMapping" sm ON sm.kind='supplier' AND sm."externalKey"=${externalKey(e.party)} AND sm."targetId"=s.id AND sm.active=true
 WHERE ev.id=${event.id} AND ev.revision=${event.revision} AND ev.digest=${event.digest} AND ev.state='review' AND ev."linkedPurchaseId" IS NULL AND ev."linkedOrderId" IS NULL
 FOR UPDATE OF ev,p,s,emp,im,pm,sm
 ), claim AS(
 INSERT INTO "LedgerDocumentClaim"(key,"eventId","documentId","createdAt") SELECT ${claimKey},${event.id},${id},NOW() FROM locked ON CONFLICT DO NOTHING RETURNING key
 ), stock AS(
 UPDATE "Product" p SET stock=stock+${review.quantity},"updatedAt"=NOW() FROM locked l WHERE p.id=l.pid AND EXISTS(SELECT 1 FROM claim) RETURNING p.id
 ), receipt AS(
 INSERT INTO "PurchaseOrder"(id,number,"supplierId",date,status,total,"paidAmount",notes,"billNumber","billDate","paymentType","taxTotal","createdAt","updatedAt")
 SELECT ${id},${number},${review.partyId},${new Date(e.entry_date)},'Received',${total},${paid},${'Golden Grain '+event.externalId},${e.invoice||null},${new Date(e.entry_date)},${e.paymentMethod},${tax},NOW(),NOW() FROM stock RETURNING id
 ), line AS(
 INSERT INTO "PurchaseItem"(id,"purchaseId","productId",qty,price,total,unit,"taxPct","taxLabel")
 SELECT ${randomUUID()},id,${review.productId},${review.quantity},${subtotal/review.quantity},${total},${e.unit},${e.gstRate!},${'GST@'+e.gstRate+'%'} FROM receipt RETURNING id
 ), payment AS(
 INSERT INTO "PurchasePayment"(id,number,"purchaseId",amount,method,reference,notes,date,"createdAt")
 SELECT ${randomUUID()},${number},id,${paid},${e.paymentMethod},${event.externalId},'Golden Grain initial supplier payment',${new Date(e.entry_date)},NOW() FROM receipt WHERE ${paid}>0 AND EXISTS(SELECT 1 FROM line) RETURNING id
 ), audit AS(
 UPDATE "LedgerEvent" ev SET state='posted',"linkedPurchaseId"=${id},issues='[]'::jsonb,"updatedAt"=NOW()
 WHERE ev.id=${event.id} AND EXISTS(SELECT 1 FROM line) RETURNING "linkedPurchaseId" AS "purchaseId"
 ) SELECT "purchaseId" FROM audit`);
 if(result.length)return {...result[0],replay:false};
 const winner=await db.ledgerEvent.findUniqueOrThrow({where:{id:event.id}});if(winner.linkedPurchaseId)return {purchaseId:winner.linkedPurchaseId,replay:true};
 throw new BridgeError('Purchase/mapping changed; nothing received',409);
}
