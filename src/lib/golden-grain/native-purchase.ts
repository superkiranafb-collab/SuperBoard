import {createHash,randomUUID} from 'node:crypto';
import {Prisma} from '@prisma/client';
import {z} from 'zod';
import {db} from '@/lib/db';
import {purchaseLine,purchaseTotals,purchaseMoney as money} from './purchase-math';
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s=>Number.isFinite(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s,'Invalid calendar date');
const optionalDay=z.union([day,z.literal('')]);
const line=z.object({productId:z.string().min(1),qty:z.number().int().positive().max(1000000),price:z.number().finite().min(0).max(1e8),count:z.number().int().min(0).max(1000000).optional(),freeQty:z.number().int().min(0).max(1000000).optional(),unit:z.string().min(1).max(40),batchNo:z.string().max(200).optional(),mfgDate:optionalDay.optional(),expDate:optionalDay.optional(),discountPct:z.number().finite().min(0).max(100),taxPct:z.number().finite().min(0).max(40),taxLabel:z.string().min(1).max(40),cessPct:z.number().finite().min(0).max(100)}).strict();
const schema=z.object({requestId:z.string().uuid(),supplierId:z.string().min(1),billDate:day,discountPct:z.number().finite().min(0).max(100),items:z.array(line).min(1).max(100),details:z.record(z.string()).default({})}).strict();
const textKeys=['notes','supplierPoNo','billNumber','billTime','stateOfSupply','ewayBillNo','transportName','vehicleNo','deliveryLocation','termsTitle','terms','referenceNo'] as const;
const dateKeys=['dueDate','supplierPoDate','deliveryDate'] as const;
const roles=['Admin','Manager','Purchase','Accounts'];
export async function purchaseActor(userId:string){const u=await db.user.findUnique({where:{id:userId}});if(!u?.active||!roles.includes(u.role))throw Error('Active purchase access required');return u;}
export async function createNativePurchase(raw:unknown,userId:string){
 const x=schema.parse(raw);await purchaseActor(userId);
 const allowed=new Set<string>([...textKeys,...dateKeys,'reverseCharge','copies','paymentTerms','paymentType']);for(const k of Object.keys(x.details))if(!allowed.has(k))throw Error('Unsupported purchase detail');
 const id='purchase-'+createHash('sha256').update(userId+':'+x.requestId).digest('hex').slice(0,40);const marker='[native-purchase:'+createHash('sha256').update(JSON.stringify(x)).digest('hex')+']';
 const replay=async()=>{const p=await db.purchaseOrder.findUnique({where:{id}});if(!p)return null;if(!p.notes?.startsWith(marker))throw Error('Submission key reused with different purchase details');return p;};const existing=await replay();if(existing)return existing;
 const products=await db.product.findMany({where:{id:{in:x.items.map(i=>i.productId)},active:true}});
 for(const i of x.items){const p=products.find(p=>p.id===i.productId);if(!p||p.unit!==i.unit)throw Error('Use an active product and its base stock unit; conversions are not configured');if(i.taxPct!==p.gstRate)throw Error('Purchase GST must match the product master rate');if(i.mfgDate&&i.expDate&&i.expDate<i.mfgDate)throw Error('Expiry cannot precede manufacture date');const match=i.taxLabel.match(/^(?:I?GST)@([\d.]+)%$/);if(!(match&&Number(match[1])===i.taxPct)&&!(['- NONE','Exempted'].includes(i.taxLabel)&&i.taxPct===0))throw Error('GST label and rate disagree');}
 const items=x.items.map(i=>{const {taxable,tax,cess}=purchaseLine(i.qty,i.price,i.discountPct,i.taxPct,i.cessPct);return {id:randomUUID(),purchaseId:id,productId:i.productId,qty:i.qty,price:i.price,total:money(taxable+tax+cess),count:i.count||1,unit:i.unit,batchNo:i.batchNo||null,mfgDate:i.mfgDate?i.mfgDate+'T00:00:00+05:30':null,expDate:i.expDate?i.expDate+'T00:00:00+05:30':null,freeQty:i.freeQty||0,discountPct:i.discountPct,taxLabel:i.taxLabel,taxPct:i.taxPct,cessPct:i.cessPct,tax,cess};});
 const totals=purchaseTotals(items.map(i=>({amount:i.total,tax:i.tax,cess:i.cess})),x.discountPct);const {total,grand,billDiscount:discount}=totals;if(total<=0||total>1e10)throw Error('Invalid purchase total');
 const order:Record<string,unknown>={id,number:'PO-'+x.billDate.slice(0,4)+'-'+id.slice(-12).toUpperCase(),supplierId:x.supplierId,date:x.billDate+'T00:00:00+05:30',billDate:x.billDate+'T00:00:00+05:30',status:'Ordered',total,paidAmount:0,discountPct:x.discountPct,discountAmt:discount,taxTotal:money(items.reduce((s,i)=>s+i.tax,0)),cessTotal:money(items.reduce((s,i)=>s+i.cess,0)),roundOff:money(total-grand),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
 for(const k of textKeys){const v=x.details[k]||'';if(v.length>4000)throw Error('Purchase text too long');order[k]=v||null;}order.notes=marker+'\nActor: '+userId+'\n'+(x.details.notes||'');
 for(const k of dateKeys){const v=x.details[k]||'';optionalDay.parse(v);order[k]=v?v+'T00:00:00+05:30':null;}
 order.reverseCharge=['on','true','1'].includes(x.details.reverseCharge||'');order.copies=z.coerce.number().int().min(1).max(10).parse(x.details.copies||1);
 order.paymentTerms=z.enum(['Custom','Due On Receipt','Net 15','Net 30','Net 45','Net 60']).parse(x.details.paymentTerms||'Custom');order.paymentType=z.enum(['Credit','Cash','UPI','Bank Transfer','Cheque','RTGS','NEFT']).parse(x.details.paymentType||'Credit');
 // Payment type is a bill term only, never evidence of money paid. Use supplier-payment posting.
 const orderCols=Prisma.join(Object.keys(order).map(k=>Prisma.raw('"'+k+'"')));
 const rows=items.map(({tax,cess,...i})=>i);const itemCols=Prisma.join(Object.keys(rows[0]).map(k=>Prisma.raw('"'+k+'"')));
 try{const result=await db.$queryRaw<{id:string}[]>(Prisma.sql`
 WITH actor AS MATERIALIZED(SELECT id FROM "User" WHERE id=${userId} AND active=true AND role IN ('Admin','Manager','Purchase','Accounts') FOR UPDATE),
 supplier AS MATERIALIZED(SELECT id FROM "Supplier" WHERE id=${x.supplierId} FOR UPDATE),
 data AS MATERIALIZED(SELECT * FROM jsonb_populate_recordset(NULL::"PurchaseItem",${JSON.stringify(rows)}::jsonb)),
 products AS MATERIALIZED(SELECT p.id FROM "Product" p WHERE p.id IN(SELECT "productId" FROM data) AND p.active=true AND NOT EXISTS(SELECT 1 FROM data d WHERE d."productId"=p.id AND (d.unit<>p.unit OR d."taxPct"<>p."gstRate")) ORDER BY p.id FOR UPDATE),
 ord AS(INSERT INTO "PurchaseOrder"(${orderCols}) SELECT ${orderCols} FROM jsonb_populate_record(NULL::"PurchaseOrder",${JSON.stringify(order)}::jsonb) WHERE EXISTS(SELECT 1 FROM actor) AND EXISTS(SELECT 1 FROM supplier) AND (SELECT COUNT(*) FROM products)=${new Set(x.items.map(i=>i.productId)).size} RETURNING id),
 inserted AS(INSERT INTO "PurchaseItem"(${itemCols}) SELECT ${itemCols} FROM data WHERE EXISTS(SELECT 1 FROM ord) RETURNING id)
 SELECT id FROM ord WHERE (SELECT COUNT(*) FROM inserted)=${rows.length}`);if(!result.length)throw Error('Purchase master data or access changed; nothing posted');return await db.purchaseOrder.findUniqueOrThrow({where:{id}});
 }catch(e){const p=await replay();if(p)return p;throw e;}
}
export async function receiveNativePurchase(id:string,userId:string){
 await purchaseActor(userId);
 // Lock purchase first, then all affected product rows in a deterministic order.
 const result=await db.$queryRaw<{id:string}[]>(Prisma.sql`
 WITH actor AS MATERIALIZED(SELECT id FROM "User" WHERE id=${userId} AND active=true AND role IN ('Admin','Manager','Purchase','Accounts') FOR UPDATE),
 po AS MATERIALIZED(SELECT id,status FROM "PurchaseOrder" WHERE id=${id} AND status IN ('Ordered','Received') AND EXISTS(SELECT 1 FROM actor) FOR UPDATE),
 quantities AS MATERIALIZED(SELECT "productId",SUM(qty+"freeQty")::bigint AS qty FROM "PurchaseItem" WHERE "purchaseId" IN(SELECT id FROM po) GROUP BY "productId" HAVING bool_and(qty>0 AND "freeQty">=0 AND "freeQty"=floor("freeQty"))),
 locked AS MATERIALIZED(SELECT p.id FROM "Product" p JOIN quantities q ON q."productId"=p.id WHERE p.active=true AND NOT EXISTS(SELECT 1 FROM "PurchaseItem" i WHERE i."purchaseId"=${id} AND i."productId"=p.id AND i.unit IS DISTINCT FROM p.unit) AND q.qty>0 AND p.stock::bigint+q.qty<=2147483647 ORDER BY p.id FOR UPDATE OF p),
 received AS(UPDATE "PurchaseOrder" SET status='Received',"updatedAt"=NOW() WHERE id IN(SELECT id FROM po WHERE status='Ordered') AND (SELECT COUNT(*) FROM locked)=(SELECT COUNT(*) FROM quantities) AND (SELECT COUNT(*) FROM quantities)>0 AND NOT EXISTS(SELECT 1 FROM "PurchaseItem" WHERE "purchaseId"=${id} AND (qty<=0 OR "freeQty"<0 OR "freeQty"<>floor("freeQty"))) RETURNING id),
 stock AS(UPDATE "Product" p SET stock=(p.stock+q.qty)::integer,"updatedAt"=NOW() FROM quantities q WHERE p.id=q."productId" AND EXISTS(SELECT 1 FROM received) RETURNING p.id),
 journal AS(INSERT INTO "InventoryTransaction"(id,"productId",delta,reason,"refId",note,"createdAt") SELECT ${'purchase-receipt:'+id+':'}||q."productId",q."productId",q.qty::integer,'PurchaseReceipt',${id},${'Native purchase receipt by '+userId},NOW() FROM quantities q WHERE q."productId" IN(SELECT id FROM stock) RETURNING id)
 SELECT id FROM received WHERE (SELECT COUNT(*) FROM journal)=(SELECT COUNT(*) FROM quantities)
 UNION ALL SELECT id FROM po WHERE status='Received'`);
 if(!result.length)throw Error('Purchase cannot be received: check status, quantities, active products and access');
}
