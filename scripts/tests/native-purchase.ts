import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {db} from '../../src/lib/db';
import {createNativePurchase,receiveNativePurchase} from '../../src/lib/golden-grain/native-purchase';
import {createNativeSupplierPayment} from '../../src/lib/golden-grain/native-supplier-payment';
async function main(){
 assert(process.env.DATABASE_URL?.includes('127.0.0.1:5440'),'LOCAL ONLY');
 const u=await db.user.create({data:{name:'Purchase test',email:randomUUID()+'@example.test',password:'not-a-login',role:'Admin'}});
 const supplier=await db.supplier.create({data:{name:'Isolated supplier'}});
 const product=await db.product.create({data:{name:'Test bag',sku:randomUUID(),unit:'Bag',costPrice:100,salePrice:120,gstRate:5,stock:10}});
 const input={requestId:randomUUID(),supplierId:supplier.id,billDate:'2026-11-30',discountPct:0,details:{notes:'isolated',billNumber:'SUP-001',paymentType:'Cash'},items:[{productId:product.id,qty:2,freeQty:1,unit:'Bag',count:0,price:100,discountPct:0,taxPct:5,taxLabel:'GST@5%',cessPct:0}]};
 const attempts=await Promise.all([createNativePurchase(input,u.id),createNativePurchase(input,u.id)]);const po=attempts[0];assert.equal(po.id,attempts[1].id);assert.equal(po.total,210);assert.equal(po.paidAmount,0);assert.equal(po.billNumber,'SUP-001');assert.equal((await db.product.findUniqueOrThrow({where:{id:product.id}})).stock,10);
 await assert.rejects(createNativePurchase({...input,discountPct:10},u.id),/different/);
 for(const patch of [{qty:1.5},{freeQty:0.5},{unit:'kg'},{taxPct:18,taxLabel:'GST@18%'},{taxLabel:'GST@18%'},{qty:-1}])await assert.rejects(createNativePurchase({...input,requestId:randomUUID(),items:[{...input.items[0],...patch}]},u.id));
 await db.$executeRawUnsafe(`CREATE FUNCTION purchase_item_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'purchase injected'; END $$`);await db.$executeRawUnsafe('CREATE TRIGGER purchase_item_failure BEFORE INSERT ON "PurchaseItem" FOR EACH ROW EXECUTE FUNCTION purchase_item_fail()');
 try{await assert.rejects(createNativePurchase({...input,requestId:randomUUID()},u.id),/purchase injected/);assert.equal(await db.purchaseOrder.count(),1);}finally{await db.$executeRawUnsafe('DROP TRIGGER purchase_item_failure ON "PurchaseItem"');await db.$executeRawUnsafe('DROP FUNCTION purchase_item_fail()');}
 await db.$executeRawUnsafe(`CREATE FUNCTION purchase_stock_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'purchase stock injected'; END $$`);await db.$executeRawUnsafe('CREATE TRIGGER purchase_stock_failure BEFORE INSERT ON "InventoryTransaction" FOR EACH ROW EXECUTE FUNCTION purchase_stock_fail()');
 try{await assert.rejects(receiveNativePurchase(po.id,u.id),/purchase stock injected/);assert.equal((await db.product.findUniqueOrThrow({where:{id:product.id}})).stock,10);assert.equal((await db.purchaseOrder.findUniqueOrThrow({where:{id:po.id}})).status,'Ordered');}finally{await db.$executeRawUnsafe('DROP TRIGGER purchase_stock_failure ON "InventoryTransaction"');await db.$executeRawUnsafe('DROP FUNCTION purchase_stock_fail()');}
 await Promise.all([receiveNativePurchase(po.id,u.id),receiveNativePurchase(po.id,u.id)]);assert.equal((await db.product.findUniqueOrThrow({where:{id:product.id}})).stock,13);assert.equal(await db.inventoryTransaction.count({where:{refId:po.id}}),1);
 const pay={requestId:randomUUID(),purchaseId:po.id,amount:60,method:'Bank Transfer',reference:'test',notes:'isolated',date:'2026-11-30'};
 const pays=await Promise.all([createNativeSupplierPayment(pay,u.id),createNativeSupplierPayment(pay,u.id)]);assert.equal(pays[0].id,pays[1].id);assert.equal((await db.purchaseOrder.findUniqueOrThrow({where:{id:po.id}})).paidAmount,60);
 await assert.rejects(createNativeSupplierPayment({...pay,amount:61},u.id),/different/);
 await db.$executeRawUnsafe(`CREATE FUNCTION supplier_pay_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'supplier payment injected'; END $$`);await db.$executeRawUnsafe('CREATE TRIGGER supplier_pay_failure BEFORE INSERT ON "PurchasePayment" FOR EACH ROW EXECUTE FUNCTION supplier_pay_fail()');
 try{await assert.rejects(createNativeSupplierPayment({...pay,requestId:randomUUID()},u.id),/supplier payment injected/);assert.equal((await db.purchaseOrder.findUniqueOrThrow({where:{id:po.id}})).paidAmount,60);}finally{await db.$executeRawUnsafe('DROP TRIGGER supplier_pay_failure ON "PurchasePayment"');await db.$executeRawUnsafe('DROP FUNCTION supplier_pay_fail()');}
 const race=await Promise.allSettled([createNativeSupplierPayment({...pay,requestId:randomUUID(),amount:100},u.id),createNativeSupplierPayment({...pay,requestId:randomUUID(),amount:100},u.id)]);assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
 await createNativeSupplierPayment({...pay,requestId:randomUUID(),amount:50},u.id);const final=await db.purchaseOrder.findUniqueOrThrow({where:{id:po.id},include:{payments:true}});assert.equal(final.paidAmount,210);assert.equal(final.payments.reduce((s,p)=>s+p.amount,0),210);
 await assert.rejects(createNativeSupplierPayment({...pay,requestId:randomUUID(),method:'Credit'},u.id));
 await db.user.update({where:{id:u.id},data:{active:false}});await assert.rejects(createNativePurchase({...input,requestId:randomUUID()},u.id),/Active/);await assert.rejects(receiveNativePurchase(po.id,u.id),/Active/);await assert.rejects(createNativeSupplierPayment(pay,u.id),/active/);
 console.log('PASS purchase: concurrent create once; metadata preserved; explicit base-unit/GST/integer validation; item failure rolls bill back; receiving twice adds paid+free stock once; payment retry once; receipt failure rolls paidAmount back; competing overpayments prevented; final receipt sum reconciles; Credit/inactive actor rejected');
}
main().finally(()=>db.$disconnect()).catch(e=>{console.error(e);process.exit(1)});
