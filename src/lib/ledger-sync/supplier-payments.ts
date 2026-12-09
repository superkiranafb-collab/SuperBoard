import { createHash,randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { BridgeError } from './auth';
import type { z } from 'zod';
import type { collectionSchema } from './payments';
export async function paySupplier(input:z.infer<typeof collectionSchema>,ownerId:string,employeeId:string,purchaseId:string){
 const identity=await db.ledgerMapping.findUnique({where:{kind_externalKey:{kind:'identity',externalKey:ownerId}}});
 const employee=await db.employee.findUnique({where:{id:employeeId}});
 if(!identity?.active||identity.targetId!==employeeId||(identity.config as {canPurchase?:boolean})?.canPurchase!==true||!employee?.active||employee.status!=='Active')throw new BridgeError('Purchasing permission required',403);
 const number='GG-SPAY-'+input.requestId,reference=createHash('sha256').update(JSON.stringify({ownerId,...input})).digest('hex');
 const replay=async()=>{const p=await db.purchasePayment.findUnique({where:{number}});if(!p)return null;if(p.reference!==reference)throw new BridgeError('Payment request ID reused with different content',409);return {paymentId:p.id,replay:true};};
 const prior=await replay();if(prior)return prior;
 try{
 const rows=await db.$queryRaw<{paymentId:string}[]>(Prisma.sql`
 WITH locked AS MATERIALIZED(
 SELECT p.id,p.total,p."paidAmount" FROM "PurchaseOrder" p
 JOIN "LedgerEvent" ev ON ev."linkedPurchaseId"=p.id AND ev."externalId"=${input.externalId} AND ev."ownerId"=${ownerId}
 JOIN "LedgerMapping" im ON im.kind='identity' AND im."externalKey"=${ownerId} AND im."targetId"=${employeeId} AND im.active=true AND im.config->>'canPurchase'='true'
 JOIN "Employee" emp ON emp.id=im."targetId" AND emp.active=true AND emp.status='Active'
 WHERE p.id=${purchaseId} AND p.status='Received' FOR UPDATE OF p,ev,im,emp
 ), balance AS(
 UPDATE "PurchaseOrder" p SET "paidAmount"=round((p."paidAmount"+${input.amount})::numeric,2)::double precision,"updatedAt"=NOW() FROM locked l
 WHERE p.id=l.id AND round((l.total-l."paidAmount")::numeric,2)>=${input.amount}
 AND NOT EXISTS(SELECT 1 FROM "PurchasePayment" WHERE number=${number}) RETURNING p.id
 ), payment AS(
 INSERT INTO "PurchasePayment"(id,number,"purchaseId",amount,method,reference,notes,date,"createdAt")
 SELECT ${randomUUID()},${number},id,${input.amount},${input.method},${reference},'Golden Grain later supplier payment',NOW(),NOW() FROM balance RETURNING id
 ) SELECT id AS "paymentId" FROM payment`);
 if(rows.length)return {...rows[0],replay:false};
 }catch(e){const winner=await replay();if(winner)return winner;throw e;}
 const winner=await replay();if(winner)return winner;
 throw new BridgeError('Supplier balance or permission changed; no payment recorded',409);
}
