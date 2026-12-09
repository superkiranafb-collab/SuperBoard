import {createHash,randomUUID} from 'node:crypto';
import {Prisma} from '@prisma/client';
import {z} from 'zod';
import {db} from '@/lib/db';
import {BridgeError} from './auth';
export const reversalSchema=z.object({requestId:z.string().uuid(),externalId:z.string().uuid(),reason:z.string().trim().min(5).max(1000),stockReturned:z.literal(true),refundConfirmed:z.boolean(),refundMethod:z.enum(['Cash','UPI','Bank Transfer','Cheque'])}).strict();
// Administrator-only caller. This is a FULL reversal, never an implicit mobile edit.
export async function reverseDocument(raw:unknown,adminId:string){
 if(process.env.LEDGER_FINANCIAL_POSTING_ENABLED!=='true')throw new BridgeError('Financial posting disabled',503);
 const input=reversalSchema.parse(raw),fingerprint=createHash('sha256').update(JSON.stringify(input)).digest('hex');
 const replay=async()=>{const prior=await db.ledgerReversal.findUnique({where:{requestId:input.requestId}});if(!prior)return null;if(prior.fingerprint!==fingerprint)throw new BridgeError('Reversal request ID reused with different content',409);return {reversalId:prior.id,replay:true};};
 const previous=await replay();if(previous)return previous;
 const event=await db.ledgerEvent.findUnique({where:{externalId:input.externalId}});
 if(!event||(!event.linkedOrderId&&!event.linkedPurchaseId))throw new BridgeError('Linked document not found',404);
 const purchase=Boolean(event.linkedPurchaseId),sourceId=(event.linkedPurchaseId||event.linkedOrderId)!;
 const po=purchase?await db.purchaseOrder.findUnique({where:{id:sourceId},include:{items:true,payments:true}}):null;
 const order=!purchase?await db.order.findUnique({where:{id:sourceId},include:{items:true,invoice:{include:{payments:true}},salesReturns:true}}):null;
 if(purchase?!po||po.status!=='Received':!order||!['Confirmed','Processing','Shipped','Delivered'].includes(order.status)||!order.invoice||order.salesReturns.length>0)throw new BridgeError('Document already reversed, unposted, or has returns; reconcile manually',409);
 const paid=po?.paidAmount??order!.invoice!.paidAmount;
 if(paid>0&&!input.refundConfirmed)throw new BridgeError('Confirm the actual customer refund or supplier repayment before reversal',409);
 const lines=po?.items??order!.items;
 const quantities=new Map<string,number>();for(const line of lines)quantities.set(line.productId,(quantities.get(line.productId)||0)+line.qty);
 if(!quantities.size)throw new BridgeError('Document has no stock lines',409);
 const items=[...quantities].map(([productId,qty])=>({productId,qty}));
 const snapshot=JSON.parse(JSON.stringify(po||order)),id=randomUUID(),number='GG-REFUND-'+input.requestId;
 const header=purchase?Prisma.raw('"PurchaseOrder"'):Prisma.raw('"Order"');
 const expectedStatus=po?.status??order!.status;
 const expectedUpdatedAt=po?.updatedAt??order!.updatedAt;
 const invoiceLock=purchase?Prisma.sql``:Prisma.sql`, invoice_locked AS MATERIALIZED(SELECT id FROM "Invoice" WHERE id=${order!.invoice!.id} AND "updatedAt"=${order!.invoice!.updatedAt} AND "paidAmount"=${paid} FOR UPDATE)`;
 const prerequisites=purchase?Prisma.sql`h."paidAmount"=${paid}`:Prisma.sql`EXISTS(SELECT 1 FROM invoice_locked) AND NOT EXISTS(SELECT 1 FROM "SalesReturn" WHERE "orderId"=h.id)`;
 const refund=purchase?Prisma.sql`
 INSERT INTO "PurchasePayment"(id,number,"purchaseId",amount,method,reference,notes,date,"createdAt")
 SELECT ${randomUUID()},${number},${sourceId},${-paid},${input.refundMethod},${fingerprint},${input.reason},NOW(),NOW() FROM audit WHERE ${paid}>0 RETURNING id`
 :Prisma.sql`
 INSERT INTO "Payment"(id,number,"invoiceId",amount,method,reference,notes,date,"createdAt")
 SELECT ${randomUUID()},${number},${order!.invoice!.id},${-paid},${input.refundMethod},${fingerprint},${input.reason},NOW(),NOW() FROM audit WHERE ${paid}>0 RETURNING id`;
 const balance=purchase?Prisma.sql`
 SELECT id FROM header_locked WHERE EXISTS(SELECT 1 FROM audit)`
 :Prisma.sql`
 UPDATE "Invoice" SET amount=0,"paidAmount"=0,status='Cancelled',"updatedAt"=NOW() WHERE id=${order!.invoice!.id} AND EXISTS(SELECT 1 FROM audit) RETURNING id`;
 try{
 const rows=await db.$queryRaw<{reversalId:string}[]>(Prisma.sql`
 WITH requested AS(SELECT * FROM jsonb_to_recordset(${JSON.stringify(items)}::jsonb) AS x("productId" text,qty integer)),
 header_locked AS MATERIALIZED(SELECT * FROM ${header} WHERE id=${sourceId} AND status=${expectedStatus} AND "updatedAt"=${expectedUpdatedAt} FOR UPDATE)
 ${invoiceLock},
 product_locked AS MATERIALIZED(SELECT p.id,p.stock,r.qty FROM "Product" p JOIN requested r ON r."productId"=p.id ORDER BY p.id FOR UPDATE OF p),
 audit AS(
 INSERT INTO "LedgerReversal"(id,"requestId","sourceType","sourceId",fingerprint,reason,"reviewedBy","refundedAmount",snapshot,"createdAt")
 SELECT ${id},${input.requestId},${purchase?'purchase':'sale'},${sourceId},${fingerprint},${input.reason},${adminId},${paid},${JSON.stringify(snapshot)}::jsonb,NOW()
 FROM header_locked h WHERE ${prerequisites}
 AND (SELECT count(*) FROM product_locked)=${items.length}
 AND (${!purchase} OR NOT EXISTS(SELECT 1 FROM product_locked WHERE stock<qty))
 ON CONFLICT DO NOTHING RETURNING id
 ),stock AS(
 UPDATE "Product" p SET stock=p.stock+(${purchase?-1:1}*l.qty),"updatedAt"=NOW() FROM product_locked l WHERE p.id=l.id AND EXISTS(SELECT 1 FROM audit) RETURNING p.id
 ),refund AS(${refund}),balance AS(${balance}),
 source_update AS(
 UPDATE ${header} SET status='Cancelled',"updatedAt"=NOW() ${purchase?Prisma.sql`,"paidAmount"=0`:Prisma.sql`,"paymentStatus"=${paid>0?'Refunded':'Unpaid'}`}
 WHERE id=${sourceId} AND EXISTS(SELECT 1 FROM balance) AND (SELECT count(*) FROM stock)=${items.length} RETURNING id
 ),events AS(
 UPDATE "LedgerEvent" SET state='reversed',"reviewedBy"=${adminId},"reviewedAt"=NOW(),"updatedAt"=NOW(),issues=${JSON.stringify([input.reason])}::jsonb
 WHERE ${purchase?Prisma.sql`"linkedPurchaseId"=${sourceId}`:Prisma.sql`"linkedOrderId"=${sourceId}`} AND EXISTS(SELECT 1 FROM source_update) RETURNING id
 ) SELECT id AS "reversalId" FROM audit WHERE EXISTS(SELECT 1 FROM source_update)`);
 if(rows.length)return {...rows[0],replay:false};
 }catch(e){const winner=await replay();if(winner)return winner;throw e;}
 const winner=await replay();if(winner)return winner;
 throw new BridgeError('Document, refund, or stock changed; nothing reversed',409);
}
