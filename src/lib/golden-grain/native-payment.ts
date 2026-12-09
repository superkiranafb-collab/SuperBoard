import {createHash} from 'node:crypto';
import {Prisma} from '@prisma/client';
import {z} from 'zod';
import {db} from '@/lib/db';
const schema=z.object({requestId:z.string().uuid(),invoiceId:z.string().min(1),amount:z.number().finite().positive().max(1e10),method:z.enum(['Cash','UPI','Bank Transfer','Cheque']),reference:z.string().max(200),notes:z.string().max(2000),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)}).strict();
export async function createNativePayment(raw:unknown,userId:string){
 const x=schema.parse(raw);if(new Date(x.date+'T00:00:00Z').toISOString().slice(0,10)!==x.date)throw Error('Invalid payment date');
 const amount=Math.round((x.amount+Number.EPSILON)*100)/100;if(amount<=0||Math.abs(amount-x.amount)>1e-7)throw Error('Use a positive amount with at most two decimal places');
 const user=await db.user.findUnique({where:{id:userId}});if(!user?.active||!['Admin','Manager','Accounts'].includes(user.role))throw Error('Payments require active Admin, Manager or Accounts access');
 const id='collection-'+createHash('sha256').update(userId+':'+x.requestId).digest('hex').slice(0,40);const marker='[collection:'+createHash('sha256').update(JSON.stringify(x)).digest('hex')+']';
 const replay=async()=>{const p=await db.payment.findUnique({where:{id}});if(!p)return null;if(!p.notes?.startsWith(marker))throw Error('Submission key reused with different details; reload the form');return p;};
 const existing=await replay();if(existing)return existing;
 try{
 const result=await db.$queryRaw<{id:string}[]>(Prisma.sql`
 WITH actor AS MATERIALIZED(SELECT id FROM "User" WHERE id=${userId} AND active=true AND role IN ('Admin','Manager','Accounts') FOR UPDATE),
 orderlock AS MATERIALIZED(SELECT o.id,o.status FROM "Order" o WHERE o.id=(SELECT "orderId" FROM "Invoice" WHERE id=${x.invoiceId}) FOR UPDATE),
 updated AS(UPDATE "Invoice" SET "paidAmount"=ROUND(("paidAmount"+${amount})::numeric,2)::double precision,status=CASE WHEN ROUND(("paidAmount"+${amount})::numeric,2)>=ROUND(amount::numeric,2) THEN 'Paid' ELSE 'Partial' END,"updatedAt"=NOW()
 WHERE id=${x.invoiceId} AND status IN ('Unpaid','Partial') AND "paidAmount">=0 AND ROUND(("paidAmount"+${amount})::numeric,2)<=ROUND(amount::numeric,2) AND EXISTS(SELECT 1 FROM actor) AND ("orderId" IS NULL OR EXISTS(SELECT 1 FROM orderlock WHERE status<>'Cancelled')) RETURNING id,"orderId",status),
 payment AS(INSERT INTO "Payment"(id,number,"invoiceId",amount,method,reference,notes,date,"createdAt") SELECT ${id},${'PAY-'+id.slice(-16).toUpperCase()},id,${amount},${x.method},${x.reference||null},${marker+'\nActor: '+userId+'\n'+x.notes},${new Date(x.date+'T00:00:00+05:30')},NOW() FROM updated RETURNING id),
 ord AS(UPDATE "Order" o SET "paymentStatus"=u.status,"updatedAt"=NOW() FROM updated u WHERE o.id=u."orderId" AND EXISTS(SELECT 1 FROM payment) RETURNING o.id)
 SELECT id FROM payment`);
 if(!result.length)throw Error('Invoice unavailable, already paid, overpayment, or access changed. Nothing posted.');return await db.payment.findUniqueOrThrow({where:{id}});
 }catch(error){const found=await replay();if(found)return found;throw error;}
}
