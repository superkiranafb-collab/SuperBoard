import {createHash} from 'node:crypto';
import {Prisma} from '@prisma/client';
import {z} from 'zod';
import {db} from '@/lib/db';
const schema=z.object({requestId:z.string().uuid(),purchaseId:z.string().min(1),amount:z.number().finite().positive().max(1e10),method:z.enum(['Cash','UPI','Bank Transfer','Cheque','RTGS','NEFT']),reference:z.string().max(200),notes:z.string().max(2000),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)}).strict();
export async function createNativeSupplierPayment(raw:unknown,userId:string){
 const x=schema.parse(raw);if(!Number.isFinite(Date.parse(x.date))||new Date(x.date+'T00:00:00Z').toISOString().slice(0,10)!==x.date)throw Error('Invalid supplier payment date');
 const amount=Math.round((x.amount+Number.EPSILON)*100)/100;if(amount<=0||Math.abs(amount-x.amount)>1e-7)throw Error('Use a positive two-decimal amount');
 const user=await db.user.findUnique({where:{id:userId}});if(!user?.active||!['Admin','Manager','Accounts'].includes(user.role))throw Error('Supplier payments require active accounts access');
 const id='supplier-pay-'+createHash('sha256').update(userId+':'+x.requestId).digest('hex').slice(0,40);const marker='[supplier-payment:'+createHash('sha256').update(JSON.stringify(x)).digest('hex')+']';
 const replay=async()=>{const p=await db.purchasePayment.findUnique({where:{id}});if(!p)return null;if(!p.notes?.startsWith(marker))throw Error('Submission key reused with different details');return p;};const existing=await replay();if(existing)return existing;
 try{const result=await db.$queryRaw<{id:string}[]>(Prisma.sql`
 WITH actor AS MATERIALIZED(SELECT id FROM "User" WHERE id=${userId} AND active=true AND role IN ('Admin','Manager','Accounts') FOR UPDATE),
 updated AS(UPDATE "PurchaseOrder" SET "paidAmount"=ROUND(("paidAmount"+${amount})::numeric,2)::double precision,"updatedAt"=NOW() WHERE id=${x.purchaseId} AND status IN ('Ordered','Received') AND "paidAmount">=0 AND ROUND(("paidAmount"+${amount})::numeric,2)<=ROUND(total::numeric,2) AND EXISTS(SELECT 1 FROM actor) RETURNING id),
 payment AS(INSERT INTO "PurchasePayment"(id,number,"purchaseId",amount,method,reference,notes,date,"createdAt") SELECT ${id},${'SPAY-'+id.slice(-16).toUpperCase()},id,${amount},${x.method},${x.reference||null},${marker+'\nActor: '+userId+'\n'+x.notes},${new Date(x.date+'T00:00:00+05:30')},NOW() FROM updated RETURNING id)
 SELECT id FROM payment`);
 if(!result.length)throw Error('Purchase unavailable, cancelled, overpayment or access changed; nothing posted');return await db.purchasePayment.findUniqueOrThrow({where:{id}});
 }catch(e){const p=await replay();if(p)return p;throw e;}
}
