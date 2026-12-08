import {createHash,randomUUID} from 'node:crypto';
import {Prisma} from '@prisma/client';
import {db} from '@/lib/db';
import {BridgeError} from './auth';
import {eventSchema,externalKey} from './validation';
import {inspect} from './service';
/** Explicit finalisation: all selected source lines become ONE financial document. */
export async function postInvoiceGroup(ids:string[],ownerId?:string,expected?:{externalId:string;revision:number}[]){
 if(process.env.LEDGER_FINANCIAL_POSTING_ENABLED!=='true')throw new BridgeError('Financial posting disabled',503);
 if(!ids.length||ids.length>100||new Set(ids).size!==ids.length)throw new BridgeError('Choose 1–100 distinct lines');
 const rows=await db.ledgerEvent.findMany({where:{id:{in:ids},...(ownerId?{ownerId}:{})},orderBy:{id:'asc'}});if(rows.length!==ids.length)throw new BridgeError('Invoice lines unavailable',404);
 if(expected&&(expected.length!==rows.length||rows.some(r=>!expected.some(e=>e.externalId===r.externalId&&e.revision===r.revision))))throw new BridgeError('Invoice changed after finalisation; review and finalise the current lines again',409);
 const linked=rows.map(r=>r.linkedOrderId||r.linkedPurchaseId);
 if(linked.every(Boolean)&&new Set(linked).size===1){const count=await db.ledgerEvent.count({where:{OR:[{linkedOrderId:linked[0]},{linkedPurchaseId:linked[0]}]}});if(count!==ids.length)throw new BridgeError('Select the entire posted invoice',409);return {documentId:linked[0]!,replay:true};}
 if(rows.some(r=>r.state!=='review'||r.linkedOrderId||r.linkedPurchaseId))throw new BridgeError('Invoice contains already reviewed lines',409);
 const inputs=rows.map(r=>eventSchema.parse(r.payload)),first=inputs[0].entry,owner=rows[0].ownerId,purchase=first.type==='P';
 if(!first.invoice.trim())throw new BridgeError('Explicit invoice number required for grouped posting');
 if(inputs.some((i,n)=>i.operation!=='upsert'||i.historical||i.entry.type!==first.type||i.entry.created_by!==owner||rows[n].ownerId!==owner||i.entry.entry_date!==first.entry_date||i.entry.party!==first.party||i.entry.invoice!==first.invoice))throw new BridgeError('Choose one new invoice, party, date, type and owner');
 const cutover=process.env.LEDGER_CUTOVER_DATE;if(!cutover||first.entry_date<cutover)throw new BridgeError('Pre-cutover invoice requires historical reconciliation',409);
 const siblings=await db.ledgerEvent.findMany({where:{ownerId:owner,state:'review',AND:[{payload:{path:['entry','invoice'],equals:first.invoice}},{payload:{path:['entry','entry_date'],equals:first.entry_date}},{payload:{path:['entry','type'],equals:first.type}},{payload:{path:['entry','party'],equals:first.party}}]},select:{id:true}});
 if(siblings.some(s=>!ids.includes(s.id)))throw new BridgeError('Select every received line of this invoice',409);
 const identity=await db.ledgerMapping.findUnique({where:{kind_externalKey:{kind:'identity',externalKey:owner}}});if(!identity?.active)throw new BridgeError('Identity mapping required',403);
 if(purchase&&(identity.config as {canPurchase?:boolean})?.canPurchase!==true)throw new BridgeError('Purchasing permission required',403);
 const reviews=await Promise.all(inputs.map(i=>inspect(i,identity.targetId)));
 for(const r of reviews)if(r.issues.length||!r.productId||!r.partyId||!r.totals)throw new BridgeError(r.issues.join(' ')||'Resolve mappings',409);
 const round=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;
 const lines=inputs.map((i,n)=>({lineId:randomUUID(),eventId:rows[n].id,revision:rows[n].revision,digest:rows[n].digest,productId:reviews[n].productId!,qty:reviews[n].quantity,factor:reviews[n].quantity/i.entry.qty,key:externalKey(i.entry.item,i.entry.unit),unit:i.entry.unit,gst:i.entry.gstRate!,subtotal:reviews[n].totals!.subtotal,tax:reviews[n].totals!.tax,total:reviews[n].totals!.total}));
 const total=round(reviews.reduce((s,r)=>s+r.totals!.total,0)),subtotal=round(reviews.reduce((s,r)=>s+r.totals!.subtotal,0)),tax=round(reviews.reduce((s,r)=>s+r.totals!.tax,0)),paid=round(inputs.reduce((s,i,n)=>s+(i.entry.paid??reviews[n].totals!.total),0));
 const paidMethods=[...new Set(inputs.filter((i,n)=>(i.entry.paid??reviews[n].totals!.total)>0).map(i=>i.entry.paymentMethod))];
 if(total<=0||paid>total||paidMethods.some(m=>['Unknown','Credit'].includes(m))||paidMethods.length>1)throw new BridgeError('Choose one actual payment method for this invoice; split tender needs review',409);
 const method=paidMethods[0]||'Credit',status=paid>=total?'Paid':paid>0?'Partial':'Unpaid',id=randomUUID(),invoiceId=randomUUID(),number=(purchase?'GG-PG-':'GG-SG-')+rows[0].externalId;
 const claimKey=createHash('sha256').update(JSON.stringify([purchase?'purchase':'sale',reviews[0].partyId,first.invoice.trim().toLowerCase()])).digest('hex');
 const header=purchase?Prisma.sql`
 INSERT INTO "PurchaseOrder"(id,number,"supplierId",date,status,total,"paidAmount","taxTotal","billNumber","billDate","paymentType",notes,"createdAt","updatedAt")
 SELECT ${id},${number},${reviews[0].partyId},${new Date(first.entry_date)},'Received',${total},${paid},${tax},${first.invoice},${new Date(first.entry_date)},${method},'Golden Grain grouped invoice',NOW(),NOW() WHERE (SELECT count(*) FROM stock)=(SELECT count(*) FROM quantities) RETURNING id`
 :Prisma.sql`
 INSERT INTO "Order"(id,number,"customerId","salesmanId",date,status,"paymentStatus","paymentMethod",subtotal,discount,tax,total,notes,"createdAt","updatedAt")
 SELECT ${id},${number},${reviews[0].partyId},${identity.targetId},${new Date(first.entry_date)},'Confirmed',${status},${method},${subtotal},0,${tax},${total},${'Golden Grain invoice '+first.invoice},NOW(),NOW() WHERE (SELECT count(*) FROM stock)=(SELECT count(*) FROM quantities) RETURNING id`;
 const lineInsert=purchase?Prisma.sql`
 INSERT INTO "PurchaseItem"(id,"purchaseId","productId",qty,price,total,unit,"taxPct","taxLabel")
 SELECT l."lineId",h.id,l."productId",l.qty,l.subtotal/l.qty,l.total,l.unit,l.gst,'GST@'||l.gst::text||'%' FROM source l CROSS JOIN header h RETURNING id`
 :Prisma.sql`
 INSERT INTO "OrderItem"(id,"orderId","productId",qty,price,total)
 SELECT l."lineId",h.id,l."productId",l.qty,l.subtotal/l.qty,l.subtotal FROM source l CROSS JOIN header h RETURNING id`;
 const invoice=purchase?Prisma.sql`SELECT id FROM header WHERE (SELECT count(*) FROM line_insert)=${lines.length}`:Prisma.sql`
 INSERT INTO "Invoice"(id,number,"orderId","customerId",amount,"paidAmount",status,"dueDate","createdAt","updatedAt")
 SELECT ${invoiceId},${number},id,${reviews[0].partyId},${total},${paid},${status},${new Date(+new Date(first.entry_date)+15*86400000)},NOW(),NOW() FROM header WHERE (SELECT count(*) FROM line_insert)=${lines.length} RETURNING id`;
 const payment=purchase?Prisma.sql`
 INSERT INTO "PurchasePayment"(id,number,"purchaseId",amount,method,reference,notes,date,"createdAt") SELECT ${randomUUID()},${number},id,${paid},${method},${first.invoice},'Grouped invoice initial disbursement',${new Date(first.entry_date)},NOW() FROM invoice WHERE ${paid}>0 RETURNING id`
 :Prisma.sql`
 INSERT INTO "Payment"(id,number,"invoiceId",amount,method,reference,notes,date,"createdAt") SELECT ${randomUUID()},${number},id,${paid},${method},${first.invoice},'Grouped invoice initial collection',${new Date(first.entry_date)},NOW() FROM invoice WHERE ${paid}>0 RETURNING id`;
 const partyTable=purchase?Prisma.raw('"Supplier"'):Prisma.raw('"Customer"');
 const result=await db.$queryRaw<{id:string}[]>(Prisma.sql`
 WITH source AS(SELECT * FROM jsonb_to_recordset(${JSON.stringify(lines)}::jsonb) AS x("lineId" text,"eventId" text,revision integer,digest text,"productId" text,qty integer,factor numeric,key text,unit text,gst numeric,subtotal double precision,tax double precision,total double precision)),
 identity_lock AS MATERIALIZED(SELECT im.id FROM "LedgerMapping" im JOIN "Employee" e ON e.id=im."targetId" WHERE im.kind='identity' AND im."externalKey"=${owner} AND im."targetId"=${identity.targetId} AND im.active=true AND e.active=true AND e.status='Active' AND (${!purchase} OR im.config->>'canPurchase'='true') FOR UPDATE OF im,e),
 party_lock AS MATERIALIZED(SELECT p.id FROM ${partyTable} p JOIN "LedgerMapping" pm ON pm."targetId"=p.id AND pm.kind=${purchase?'supplier':'customer'} AND pm."externalKey"=${externalKey(first.party)} AND pm.active=true WHERE p.id=${reviews[0].partyId} ${purchase?Prisma.sql``:Prisma.sql`AND p.active=true AND p."assignedSalesmanId"=${identity.targetId}`} FOR UPDATE OF p,pm),
 event_lock AS MATERIALIZED(SELECT ev.id FROM "LedgerEvent" ev JOIN source s ON ev.id=s."eventId" AND ev.revision=s.revision AND ev.digest=s.digest WHERE ev.state='review' AND ev."linkedOrderId" IS NULL AND ev."linkedPurchaseId" IS NULL ORDER BY ev.id FOR UPDATE OF ev),
 mapping_lock AS MATERIALIZED(SELECT m.id FROM "LedgerMapping" m JOIN source s ON m.kind='product' AND m."externalKey"=s.key AND m."targetId"=s."productId" AND m.active=true AND (m.config->>'unitFactor')::numeric=s.factor FOR UPDATE OF m),
 quantities AS(SELECT "productId",sum(qty)::integer qty FROM source GROUP BY "productId"),
 product_lock AS MATERIALIZED(SELECT p.id,p.stock,q.qty FROM "Product" p JOIN quantities q ON p.id=q."productId" WHERE p.active=true AND NOT EXISTS(SELECT 1 FROM source s WHERE s."productId"=p.id AND s.gst<>p."gstRate") ORDER BY p.id FOR UPDATE OF p),
 claim AS(INSERT INTO "LedgerDocumentClaim"(key,"eventId","documentId","createdAt") SELECT ${claimKey},${rows[0].id},${id},NOW() WHERE EXISTS(SELECT 1 FROM identity_lock) AND EXISTS(SELECT 1 FROM party_lock) AND (SELECT count(*) FROM event_lock)=${lines.length} AND (SELECT count(*) FROM mapping_lock)=${lines.length} AND (SELECT count(*) FROM product_lock)=(SELECT count(*) FROM quantities) AND (${purchase} OR NOT EXISTS(SELECT 1 FROM product_lock WHERE stock<qty)) ON CONFLICT DO NOTHING RETURNING key),
 stock AS(UPDATE "Product" p SET stock=p.stock+(${purchase?1:-1}*q.qty),"updatedAt"=NOW() FROM product_lock q WHERE p.id=q.id AND EXISTS(SELECT 1 FROM claim) RETURNING p.id),
 header AS(${header}),line_insert AS(${lineInsert}),invoice AS(${invoice}),payment AS(${payment}),
 audit AS(UPDATE "LedgerEvent" SET state='posted',${purchase?Prisma.sql`"linkedPurchaseId"=${id}`:Prisma.sql`"linkedOrderId"=${id}`},issues='[]'::jsonb,"updatedAt"=NOW() WHERE id IN(SELECT id FROM event_lock) AND EXISTS(SELECT 1 FROM invoice) RETURNING id)
 SELECT id FROM audit`);
 if(result.length===ids.length)return {documentId:id,replay:false};
 const winners=await db.ledgerEvent.findMany({where:{id:{in:ids}}});const docs=winners.map(r=>r.linkedOrderId||r.linkedPurchaseId);if(docs.every(Boolean)&&new Set(docs).size===1)return {documentId:docs[0]!,replay:true};
 throw new BridgeError('Invoice identity, stock, mapping or review changed; nothing posted',409);
}
