import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {db} from '../../src/lib/db';import {receive} from '../../src/lib/ledger-sync/service';import {postPurchase} from '../../src/lib/ledger-sync/purchases';import {collectPayment} from '../../src/lib/ledger-sync/payments';import {eventSchema,externalKey} from '../../src/lib/ledger-sync/validation';
async function main(){
 assert(process.env.DATABASE_URL?.includes('127.0.0.1:5440'),'ISOLATED ONLY');
 const owner=randomUUID(),emp=await db.employee.create({data:{name:'ISOLATED procurement',department:'Procurement',role:'Staff',salary:0}}),p=await db.product.create({data:{name:'ISOLATED '+randomUUID(),sku:randomUUID(),stock:10,costPrice:50,salePrice:100,gstRate:5}}),s=await db.supplier.create({data:{name:'Supplier '+randomUUID()}});
 const identity=await db.ledgerMapping.create({data:{kind:'identity',externalKey:owner,targetId:emp.id,config:{canPurchase:false}}});
 await db.ledgerMapping.create({data:{kind:'product',externalKey:externalKey(p.name,'bag'),targetId:p.id,config:{unitFactor:1}}});await db.ledgerMapping.create({data:{kind:'supplier',externalKey:externalKey(s.name),targetId:s.id,config:{}}});
 const input=eventSchema.parse({externalId:randomUUID(),revision:1,historical:false,operation:'upsert',entry:{entry_date:'2026-01-15',type:'P',item:p.name,category:'Atta',qty:2,unit:'bag',rate:52.5,amount:105,paid:25,party:s.name,invoice:'',created_by:owner,taxMode:'inclusive',gstRate:5,paymentMethod:'Cash'}});
 await assert.rejects(receive(input,owner,emp.id),/Purchasing/);
 await db.ledgerMapping.update({where:{id:identity.id},data:{config:{canPurchase:true}}});
 const event=await receive(input,owner,emp.id);delete process.env.LEDGER_FINANCIAL_POSTING_ENABLED;await assert.rejects(postPurchase(event.id),/disabled/);process.env.LEDGER_FINANCIAL_POSTING_ENABLED='true';process.env.LEDGER_CUTOVER_DATE='2026-01-01';
 const results=await Promise.all([postPurchase(event.id),postPurchase(event.id)]);assert.equal(results[0].purchaseId,results[1].purchaseId);
 const po=await db.purchaseOrder.findUniqueOrThrow({where:{id:results[0].purchaseId},include:{items:true,payments:true}});assert.equal(po.status,'Received');assert.equal(po.total,105);assert.equal(po.taxTotal,5);assert.equal(po.paidAmount,25);assert.equal(po.payments.length,1);assert.equal((await db.product.findUniqueOrThrow({where:{id:p.id}})).stock,12);
 const cmd={requestId:randomUUID(),externalId:input.externalId,amount:30,method:'UPI'};const pay=await Promise.all([collectPayment(cmd,owner,emp.id),collectPayment(cmd,owner,emp.id)]);assert.equal(pay[0].paymentId,pay[1].paymentId);
 assert.equal((await db.purchaseOrder.findUniqueOrThrow({where:{id:po.id}})).paidAmount,55);
 const competition=await Promise.allSettled([1,2].map(()=>collectPayment({...cmd,requestId:randomUUID(),amount:40},owner,emp.id)));assert.equal(competition.filter(r=>r.status==='fulfilled').length,1);
 await assert.rejects(collectPayment({...cmd,requestId:randomUUID(),amount:11},owner,emp.id),/no payment/);
 assert.equal((await db.product.findUniqueOrThrow({where:{id:p.id}})).stock,12);
 const conflict=await receive({...input,revision:2,entry:{...input.entry,qty:3,amount:157.5}},owner,emp.id);assert.equal(conflict.conflict,'superboard_wins');
 const historical=await receive({...input,externalId:randomUUID(),historical:true},owner,emp.id);await assert.rejects(postPurchase(historical.id),/Historical/);
 // Inject a line failure after receipt/stock operations: all effects must roll back.
 const crashInput={...input,externalId:randomUUID(),entry:{...input.entry,qty:3,amount:157.5}};const crash=await receive(crashInput,owner,emp.id);
 await db.$executeRawUnsafe(`CREATE FUNCTION isolated_purchase_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'purchase failure injection'; END $$`);await db.$executeRawUnsafe('CREATE TRIGGER isolated_purchase_failure BEFORE INSERT ON "PurchaseItem" FOR EACH ROW EXECUTE FUNCTION isolated_purchase_failure()');
 try{const n=await db.purchaseOrder.count();await assert.rejects(postPurchase(crash.id),/purchase failure/);assert.equal(await db.purchaseOrder.count(),n);assert.equal((await db.product.findUniqueOrThrow({where:{id:p.id}})).stock,12);}finally{await db.$executeRawUnsafe('DROP TRIGGER isolated_purchase_failure ON "PurchaseItem"');await db.$executeRawUnsafe('DROP FUNCTION isolated_purchase_failure()');}
 const invoiceKey='INVOICE-'+randomUUID();const duplicateInput={...input,entry:{...input.entry,qty:4,amount:210,invoice:invoiceKey}};
 const dupA=await receive({...duplicateInput,externalId:randomUUID()},owner,emp.id),dupB=await receive({...duplicateInput,externalId:randomUUID()},owner,emp.id);
 const dupe=await Promise.allSettled([postPurchase(dupA.id),postPurchase(dupB.id)]);assert.equal(dupe.filter(r=>r.status==='fulfilled').length,1);assert.equal((await db.product.findUniqueOrThrow({where:{id:p.id}})).stock,16);
 console.log('PASS procurement: explicit permission, single receipt/stock/payment on replay, GST, later supplier payment idempotency and concurrent balance limit, conflict audit, historical gate, injected rollback');
}
main().finally(()=>db.$disconnect()).catch(e=>{console.error(e);process.exit(1)});
