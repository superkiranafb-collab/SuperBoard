import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { db } from '../../src/lib/db';
import { collectPayment } from '../../src/lib/ledger-sync/payments';
async function main(){
 assert(process.env.DATABASE_URL?.includes('127.0.0.1:5440'),'ISOLATED ONLY');
 const owner=randomUUID(), externalId=randomUUID();
 const employee=await db.employee.create({data:{name:'ISOLATED collection',department:'Sales',role:'Sales',salary:0}});
 const customer=await db.customer.create({data:{name:'ISOLATED '+owner,assignedSalesmanId:employee.id}});
 const product=await db.product.create({data:{name:'ISOLATED '+owner,sku:randomUUID(),stock:10,costPrice:10,salePrice:100}});
 await db.ledgerMapping.create({data:{kind:'identity',externalKey:owner,targetId:employee.id,config:{}}});
 const order=await db.order.create({data:{number:randomUUID(),customerId:customer.id,salesmanId:employee.id,status:'Confirmed',subtotal:100,tax:0,total:100,paymentStatus:'Unpaid',items:{create:{productId:product.id,qty:1,price:100,total:100}},invoice:{create:{number:randomUUID(),customerId:customer.id,amount:100,paidAmount:0,status:'Unpaid',dueDate:new Date()}}},include:{invoice:true}});
 await db.ledgerEvent.create({data:{externalId,ownerId:owner,revision:1,digest:'fixture',payload:{},historical:false,state:'posted',issues:[],candidateIds:[],linkedOrderId:order.id}});
 const cmd={requestId:randomUUID(),externalId,amount:25,method:'Cash'};
 delete process.env.LEDGER_FINANCIAL_POSTING_ENABLED;
 await assert.rejects(collectPayment(cmd,owner,employee.id),/disabled/);
 process.env.LEDGER_FINANCIAL_POSTING_ENABLED='true';
 await assert.rejects(collectPayment(cmd,randomUUID(),employee.id),/not found/);
 const results=await Promise.all([collectPayment(cmd,owner,employee.id),collectPayment(cmd,owner,employee.id)]);
 assert.equal(results[0].paymentId,results[1].paymentId);
 assert.equal(await db.payment.count({where:{invoiceId:order.invoice!.id}}),1);
 await assert.rejects(collectPayment({...cmd,amount:26},owner,employee.id),/reused/);
 await assert.rejects(collectPayment({...cmd,requestId:randomUUID(),amount:76},owner,employee.id),/no payment/);
 assert.equal((await db.invoice.findUniqueOrThrow({where:{id:order.invoice!.id}})).paidAmount,25);
 // Distinct simultaneous requests must not overcollect the remaining balance.
 const competing=await Promise.allSettled([1,2].map(()=>collectPayment({...cmd,requestId:randomUUID(),amount:50},owner,employee.id)));
 assert.equal(competing.filter(r=>r.status==='fulfilled').length,1);
 await collectPayment({...cmd,requestId:randomUUID(),amount:25},owner,employee.id);
 assert.equal((await db.invoice.findUniqueOrThrow({where:{id:order.invoice!.id}})).paidAmount,100);
 assert.equal((await db.order.findUniqueOrThrow({where:{id:order.id}})).paymentStatus,'Paid');
 assert.equal((await db.product.findUniqueOrThrow({where:{id:product.id}})).stock,10);
 await db.customer.update({where:{id:customer.id},data:{assignedSalesmanId:null}});
 await assert.rejects(collectPayment(cmd,owner,employee.id),/not assigned/);
 console.log('PASS later collections: feature gate, owner/assignment, replay, changed-payload rejection, overcollection, competing requests, fully paid status, stock unchanged');
}
main().finally(()=>db.$disconnect()).catch(e=>{console.error(e);process.exit(1)});
