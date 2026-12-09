import { createHash, randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { BridgeError } from './auth';
import { eventSchema } from './validation';
import { inspect } from './service';
/** One SQL statement is atomic in PostgreSQL; no interactive transaction.
 * Claim, stock deduction, order, line, invoice, payment and audit either all
 * succeed or all roll back. A crash after commit is handled by the event link. */
export async function postSale(eventId:string){
 if(process.env.LEDGER_FINANCIAL_POSTING_ENABLED!=='true')throw new BridgeError('Financial posting disabled',503);
 const event=await db.ledgerEvent.findUnique({where:{id:eventId}});if(!event)throw new BridgeError('Event not found',404);
 if(event.linkedOrderId)return {orderId:event.linkedOrderId,replay:true};
 const cutover=process.env.LEDGER_CUTOVER_DATE;if(!cutover||!/^\d{4}-\d{2}-\d{2}$/.test(cutover))throw new BridgeError('Configure reviewed cutover date before posting',503);const input=eventSchema.parse(event.payload);if(input.entry.entry_date<cutover||input.historical||input.operation!=='upsert'||input.entry.type!=='S')throw new BridgeError('History, purchases and reversals require administrator reconciliation',409);
 const identity=await db.ledgerMapping.findUnique({where:{kind_externalKey:{kind:'identity',externalKey:event.ownerId}}});if(!identity?.active)throw new BridgeError('Identity mapping inactive',403);
 const review=await inspect(input,identity.targetId);if(review.issues.length||!review.totals||!review.productId||!review.partyId){const winner=await db.ledgerEvent.findUnique({where:{id:event.id}});if(winner?.linkedOrderId)return {orderId:winner.linkedOrderId,replay:true};throw new BridgeError(review.issues.join(' ')||'Unresolved mapping',409);}
 const {subtotal,tax,total}=review.totals,e=input.entry,paid=e.paid??total;
 if(total<=0||paid<0||paid>total||!Number.isFinite(paid))throw new BridgeError('Invalid collected amount',409);
 if(paid>0&&['Credit','Unknown'].includes(e.paymentMethod))throw new BridgeError('Choose actual payment method',409);
 const orderId=randomUUID(),lineId=randomUUID(),invoiceId=randomUUID(),paymentId=randomUUID(),number='GG-'+event.externalId;
 const claimKey=e.invoice.trim()?createHash('sha256').update(JSON.stringify(['sale',review.partyId,e.invoice.trim().toLowerCase()])).digest('hex'):'sale-event:'+event.externalId;
 const date=new Date(e.entry_date),due=new Date(+date+15*86400000),status=paid>=total?'Paid':paid>0?'Partial':'Unpaid';
 const results=await db.$queryRaw<{orderId:string}[]>(Prisma.sql`
 WITH locked AS MATERIALIZED (
 SELECT ev.id,p.id AS pid FROM "LedgerEvent" ev
 JOIN "Product" p ON p.id=${review.productId}
 JOIN "Customer" c ON c.id=${review.partyId}
 JOIN "Employee" emp ON emp.id=${identity.targetId}
 JOIN "LedgerMapping" im ON im.kind='identity' AND im."externalKey"=${event.ownerId} AND im."targetId"=emp.id AND im.active=true
 JOIN "LedgerMapping" pm ON pm.kind='product' AND pm."targetId"=p.id AND pm."externalKey"=${JSON.stringify([e.item.trim().toLowerCase().replace(/\s+/g,' '),e.unit])} AND pm.active=true
 JOIN "LedgerMapping" cm ON cm.kind='customer' AND cm."targetId"=c.id AND cm."externalKey"=${JSON.stringify([e.party.trim().toLowerCase().replace(/\s+/g,' ')])} AND cm.active=true
 WHERE ev.id=${event.id} AND ev.revision=${event.revision} AND ev.digest=${event.digest}
 AND ev.state='review' AND ev."linkedOrderId" IS NULL AND p.active=true AND p."gstRate"=${e.gstRate!} AND p.stock>=${review.quantity}
 AND c.active=true AND c."assignedSalesmanId"=emp.id AND emp.active=true AND emp.status='Active'
 AND pm.config=${JSON.stringify({unitFactor:review.quantity/e.qty})}::jsonb
 FOR UPDATE OF ev,p,c,emp,im,pm,cm
 ), claim AS (
 INSERT INTO "LedgerDocumentClaim"(key,"eventId","documentId","createdAt") SELECT ${claimKey},${event.id},${orderId},NOW() FROM locked ON CONFLICT DO NOTHING RETURNING key
 ), stock AS (
 UPDATE "Product" p SET stock=stock-${review.quantity},"updatedAt"=NOW() FROM locked l WHERE p.id=l.pid AND EXISTS(SELECT 1 FROM claim) RETURNING p.id
 ), ord AS (
 INSERT INTO "Order"(id,number,"customerId","salesmanId",date,status,"paymentStatus","paymentMethod",subtotal,discount,tax,total,notes,"createdAt","updatedAt")
 SELECT ${orderId},${number},${review.partyId},${identity.targetId},${date},'Confirmed',${status},${e.paymentMethod},${subtotal},0,${tax},${total},${'Golden Grain '+event.externalId},NOW(),NOW() FROM stock RETURNING id
 ), line AS (
 INSERT INTO "OrderItem"(id,"orderId","productId",qty,price,total)
 SELECT ${lineId},id,${review.productId},${review.quantity},${subtotal/review.quantity},${subtotal} FROM ord RETURNING id
 ), inv AS (
 INSERT INTO "Invoice"(id,number,"orderId","customerId",amount,"paidAmount",status,"dueDate","createdAt","updatedAt")
 SELECT ${invoiceId},${number},id,${review.partyId},${total},${paid},${status},${due},NOW(),NOW() FROM ord WHERE EXISTS(SELECT 1 FROM line) RETURNING id
 ), pay AS (
 INSERT INTO "Payment"(id,number,"invoiceId",amount,method,reference,notes,date,"createdAt")
 SELECT ${paymentId},${number},id,${paid},${e.paymentMethod},${event.externalId},'Golden Grain initial collection',${date},NOW() FROM inv WHERE ${paid}>0 RETURNING id
 ), audit AS (
 UPDATE "LedgerEvent" ev SET state='posted',"linkedOrderId"=${orderId},issues='[]'::jsonb,"updatedAt"=NOW()
 WHERE ev.id=${event.id} AND EXISTS(SELECT 1 FROM inv) RETURNING "linkedOrderId" AS "orderId"
 ) SELECT "orderId" FROM audit`);
 if(results.length)return {...results[0],replay:false};
 const fresh=await db.ledgerEvent.findUniqueOrThrow({where:{id:event.id}});if(fresh.linkedOrderId)return {orderId:fresh.linkedOrderId,replay:true};
 throw new BridgeError('Stock, assignment, mapping or event changed; nothing posted',409);
}
