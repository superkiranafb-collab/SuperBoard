import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {db} from '../../src/lib/db';
import {createNativePayment} from '../../src/lib/golden-grain/native-payment';
async function main(){
 assert(process.env.DATABASE_URL?.includes('127.0.0.1:5440'),'LOCAL ONLY');
 const user=await db.user.create({data:{name:'Payment test',email:randomUUID()+'@example.test',password:'not-a-login',role:'Accounts'}});
 const customer=await db.customer.create({data:{name:'Payment test customer'}});
 const order=await db.order.create({data:{number:randomUUID(),customerId:customer.id,subtotal:100,total:100}});
 const invoice=await db.invoice.create({data:{number:randomUUID(),orderId:order.id,customerId:customer.id,amount:100,dueDate:new Date()}});
 const x={requestId:randomUUID(),invoiceId:invoice.id,amount:30,method:'Cash',reference:'test',notes:'isolated',date:'2026-11-30'};
 const results=await Promise.all([createNativePayment(x,user.id),createNativePayment(x,user.id)]);assert.equal(results[0].id,results[1].id);assert.equal(await db.payment.count({where:{invoiceId:invoice.id}}),1);
 assert.equal((await db.invoice.findUniqueOrThrow({where:{id:invoice.id}})).paidAmount,30);
 assert.equal((await db.order.findUniqueOrThrow({where:{id:order.id}})).paymentStatus,'Partial');
 await assert.rejects(createNativePayment({...x,amount:31},user.id),/different details/);
 for(const patch of [{amount:71},{amount:-1},{amount:NaN},{amount:0.001},{method:'Credit'},{date:'2026-02-30'}])await assert.rejects(createNativePayment({...x,requestId:randomUUID(),...patch},user.id));
 await db.$executeRawUnsafe(`CREATE FUNCTION payment_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'payment injected'; END $$`);
 await db.$executeRawUnsafe('CREATE TRIGGER payment_fail_trigger BEFORE INSERT ON "Payment" FOR EACH ROW EXECUTE FUNCTION payment_fail()');
 try{await assert.rejects(createNativePayment({...x,requestId:randomUUID()},user.id),/payment injected/);assert.equal((await db.invoice.findUniqueOrThrow({where:{id:invoice.id}})).paidAmount,30);}finally{await db.$executeRawUnsafe('DROP TRIGGER payment_fail_trigger ON "Payment"');await db.$executeRawUnsafe('DROP FUNCTION payment_fail()');}
 const concurrent=await Promise.allSettled([createNativePayment({...x,requestId:randomUUID(),amount:50},user.id),createNativePayment({...x,requestId:randomUUID(),amount:50},user.id)]);assert.equal(concurrent.filter(r=>r.status==='fulfilled').length,1);
 assert.equal((await db.invoice.findUniqueOrThrow({where:{id:invoice.id}})).paidAmount,80);
 await createNativePayment({...x,requestId:randomUUID(),amount:20},user.id);
 const final=await db.invoice.findUniqueOrThrow({where:{id:invoice.id},include:{payments:true}});assert.equal(final.paidAmount,100);assert.equal(final.status,'Paid');assert.equal(final.payments.reduce((s,p)=>s+p.amount,0),100);assert.equal((await db.order.findUniqueOrThrow({where:{id:order.id}})).paymentStatus,'Paid');
 await db.user.update({where:{id:user.id},data:{active:false}});await assert.rejects(createNativePayment(x,user.id),/active/);
 console.log('PASS payment: concurrent retry once; changed payload rejected; concurrent distinct overpayment prevented; invalid/credit/sub-cent/date rejected; injected insert rolls back invoice; invoice/order synchronized; final payment sum equals paidAmount; inactive actor rejected');
}
main().finally(()=>db.$disconnect()).catch(e=>{console.error(e);process.exit(1)});
