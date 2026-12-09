import {createHash,randomUUID} from 'node:crypto';
import {Prisma} from '@prisma/client';
import {db} from '@/lib/db';
import {z} from 'zod';
const inputSchema=z.object({requestId:z.string().uuid(),customerId:z.string().min(1),salesmanId:z.string().nullable(),expectedDelivery:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),status:z.enum(['Pending','Confirmed','Processing','Shipped','Delivered']),discount:z.number().finite().min(0).max(100),tax:z.number().finite().min(0).max(40),taxMode:z.enum(['exclusive','inclusive','none']),paid:z.number().finite().min(0),method:z.enum(['Cash','Credit','UPI','Bank Transfer','Cheque']),notes:z.string().max(2000),items:z.array(z.object({productId:z.string().min(1),qty:z.number().int().positive().max(1000000),price:z.number().finite().positive().max(1e8)}).strict()).min(1).max(100)}).strict();
export type NativeSaleInput=z.infer<typeof inputSchema>;
const money=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;
export function validateNativeSale(raw:unknown){const input=inputSchema.parse(raw);if(new Set(input.items.map(x=>x.productId)).size!==input.items.length)throw Error('Combine duplicate product lines before saving');if(input.taxMode==='none'&&input.tax!==0)throw Error('Non-tax invoice must have zero GST');if(input.paid>0&&input.method==='Credit')throw Error('Choose the actual collection method');for(const date of [input.date,input.expectedDelivery].filter(Boolean) as string[]){if(!Number.isFinite(Date.parse(date))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)throw Error('Invalid order date');}return input;}
export async function createNativeSale(raw:unknown,userId:string){
 const input=validateNativeSale(raw);
 const user=await db.user.findUnique({where:{id:userId}});if(!user?.active||!['Admin','Manager','Accounts'].includes(user.role))throw Error('Native sales posting is currently limited to active administrators, managers and accounts users');
 const id='native-'+createHash('sha256').update(userId+':'+input.requestId).digest('hex').slice(0,40);
 const digest=createHash('sha256').update(JSON.stringify(input)).digest('hex');const marker='[native-sale:'+digest+']';
 const replay=async()=>{const existing=await db.order.findUnique({where:{id}});if(!existing)return null;if(!existing.notes?.startsWith(marker))throw Error('This submission key was already used for different details. Refresh before creating another sale.');return existing;};
 const existing=await replay();if(existing)return {orderId:existing.id,replay:true};
 const products=await db.product.findMany({where:{id:{in:input.items.map(x=>x.productId)},active:true}});if(products.length!==input.items.length)throw Error('A product is inactive or missing');
 for(const p of products){if(input.taxMode!=='none'&&p.gstRate!==input.tax)throw Error('GST must match each selected product master rate; use separate orders for different GST rates until mixed-rate entry is supported');}
 const lines=input.items.map(x=>{const amount=money(x.qty*x.price*(1-input.discount/100));const net=input.taxMode==='inclusive'?money(amount/(1+input.tax/100)):amount;const tax=input.taxMode==='none'?0:input.taxMode==='inclusive'?money(amount-net):money(net*input.tax/100);return {...x,id:randomUUID(),net,tax,total:money(net+tax)};});
 const net=money(lines.reduce((s,x)=>s+x.net,0));const tax=money(lines.reduce((s,x)=>s+x.tax,0));const total=money(net+tax);const paid=money(input.paid);if(!Number.isSafeInteger(Math.round(total*100))||total<=0||total>1e10||paid>total)throw Error('Received amount must be between zero and invoice total');
 const status=paid>=total?'Paid':paid>0?'Partial':'Unpaid';const date=new Date(input.date+'T00:00:00+05:30');const due=new Date(+date+15*86400000);const number='SO-'+input.date.slice(0,4)+'-'+id.slice(-12).toUpperCase();const invoiceId=randomUUID();const snapshot=JSON.stringify({actor:userId,taxMode:input.taxMode,discountPct:input.discount,lines:lines.map(x=>({...x,unit:products.find(p=>p.id===x.productId)!.unit,gstRate:input.tax}))});
 try{
 const result=await db.$queryRaw<{id:string}[]>(Prisma.sql`
 WITH data AS MATERIALIZED(SELECT * FROM jsonb_to_recordset(${JSON.stringify(lines)}::jsonb) AS x(id text,"productId" text,qty integer,price double precision,net double precision,tax double precision,total double precision)),
 locked AS MATERIALIZED(SELECT p.id FROM "Product" p JOIN data d ON d."productId"=p.id WHERE p.active=true AND p.stock>=d.qty AND (${input.taxMode==='none'} OR p."gstRate"=${input.tax}) ORDER BY p.id FOR UPDATE OF p),
 customer AS MATERIALIZED(SELECT c.id FROM "Customer" c WHERE c.id=${input.customerId} AND c.active=true FOR UPDATE),
 actor AS MATERIALIZED(SELECT u.id FROM "User" u WHERE u.id=${userId} AND u.active=true AND u.role IN ('Admin','Manager','Accounts') FOR UPDATE),
 employee AS MATERIALIZED(SELECT e.id FROM "Employee" e WHERE e.id=${input.salesmanId} AND e.active=true AND e.status='Active' FOR UPDATE),
 stock AS(UPDATE "Product" p SET stock=p.stock-d.qty,"updatedAt"=NOW() FROM data d WHERE p.id=d."productId" AND (SELECT COUNT(*) FROM locked)=${lines.length} AND EXISTS(SELECT 1 FROM customer) AND EXISTS(SELECT 1 FROM actor) AND (${input.salesmanId===null} OR EXISTS(SELECT 1 FROM employee)) RETURNING p.id),
 ord AS(INSERT INTO "Order"(id,number,"customerId","salesmanId",date,"expectedDelivery",status,"paymentStatus","paymentMethod",subtotal,discount,tax,total,notes,"createdAt","updatedAt") SELECT ${id},${number},${input.customerId},${input.salesmanId},${date},${input.expectedDelivery?new Date(input.expectedDelivery+'T00:00:00+05:30'):null},${input.status},${status},${input.method},${net},0,${tax},${total},${marker+'\n'+input.notes+'\n'+snapshot},NOW(),NOW() WHERE (SELECT COUNT(*) FROM stock)=${lines.length} RETURNING id),
 item AS(INSERT INTO "OrderItem"(id,"orderId","productId",qty,price,total) SELECT d.id,o.id,d."productId",d.qty,d.net/d.qty,d.net FROM data d CROSS JOIN ord o RETURNING id),
 inv AS(INSERT INTO "Invoice"(id,number,"orderId","customerId",amount,"paidAmount",status,"dueDate","createdAt","updatedAt") SELECT ${invoiceId},${'INV-'+number},id,${input.customerId},${total},${paid},${status},${due},NOW(),NOW() FROM ord WHERE (SELECT COUNT(*) FROM item)=${lines.length} RETURNING id),
 payment AS(INSERT INTO "Payment"(id,number,"invoiceId",amount,method,reference,notes,date,"createdAt") SELECT ${randomUUID()},${'PAY-'+number},id,${paid},${input.method},${input.requestId},'Native SuperBoard sale initial collection',${date},NOW() FROM inv WHERE ${paid}>0 RETURNING id)
 SELECT id FROM ord WHERE EXISTS(SELECT 1 FROM inv)`);
 if(!result.length)throw Error('Stock, customer, salesperson or access changed. Nothing was posted.');return {orderId:id,replay:false};
 }catch(error){const found=await replay();if(found)return {orderId:found.id,replay:true};throw error;}
}
