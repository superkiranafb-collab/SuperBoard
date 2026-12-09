import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {db} from '../../src/lib/db';
import {eventSchema,externalKey,taxBreakdown} from '../../src/lib/ledger-sync/validation';
import {receive} from '../../src/lib/ledger-sync/service';
import {mobileAccess} from '../../src/lib/ledger-sync/auth';
async function main(){
assert(process.env.DATABASE_URL?.includes('127.0.0.1:5440'),'ISOLATED DB ONLY');
const suffix=randomUUID(),uid=randomUUID(),other=randomUUID();
const employee=await db.employee.create({data:{name:'ISOLATED BRIDGE '+suffix,department:'Sales',role:'Salesperson',salary:0}});
const product=await db.product.create({data:{sku:'BRIDGE-'+suffix,name:'Test item '+suffix,stock:100,costPrice:10,salePrice:20,unit:'g'}});
const customer=await db.customer.create({data:{name:'Test party '+suffix,assignedSalesmanId:employee.id}});
await db.ledgerMapping.create({data:{kind:'identity',externalKey:uid,targetId:employee.id,config:{}}});
await db.ledgerMapping.create({data:{kind:'product',externalKey:externalKey(product.name,'kg'),targetId:product.id,config:{unitFactor:1000}}});
await db.ledgerMapping.create({data:{kind:'customer',externalKey:externalKey(customer.name),targetId:customer.id,config:{}}});
const input=eventSchema.parse({externalId:randomUUID(),revision:1,historical:true,operation:'upsert',entry:{entry_date:'2026-01-15',type:'S',item:product.name,category:'Atta',qty:.5,unit:'kg',rate:20,amount:10,paid:null,party:customer.name,invoice:'',created_by:uid,taxMode:'inclusive',gstRate:5,paymentMethod:'Cash'}});
const baseline=await db.order.count();const first=await receive(input,uid,employee.id);assert.equal(first.state,'review');assert.equal((await receive(input,uid,employee.id)).replay,true);
await assert.rejects(receive({...input,entry:{...input.entry,amount:11}},uid,employee.id),/Revision reused/);
await assert.rejects(receive(input,other,employee.id),/another salesperson/);
const newer={...input,revision:2};await receive(newer,uid,employee.id);await assert.rejects(receive(input,uid,employee.id),/Stale/);
const parallel={...input,externalId:randomUUID()};const race=await Promise.all([receive(parallel,uid,employee.id),receive(parallel,uid,employee.id)]);assert.equal(race.filter(r=>!r.replay).length,1);
await db.customer.update({where:{id:customer.id},data:{assignedSalesmanId:null}});await assert.rejects(receive({...input,externalId:randomUUID()},uid,employee.id),/not assigned/);await db.customer.update({where:{id:customer.id},data:{assignedSalesmanId:employee.id}});
assert.deepEqual(taxBreakdown(105,'inclusive',5),{subtotal:100,tax:5,total:105});assert.deepEqual(taxBreakdown(100,'exclusive',5),{subtotal:100,tax:5,total:105});assert.deepEqual(taxBreakdown(100,'exempt',0),{subtotal:100,tax:0,total:100});assert(!eventSchema.safeParse({...input,entry:{...input.entry,entry_date:'2026-02-31'}}).success);
assert.equal(await db.order.count(),baseline);assert.equal((await db.product.findUniqueOrThrow({where:{id:product.id}})).stock,100);
const originalFetch=globalThis.fetch;process.env.LEDGER_SUPABASE_URL='https://isolated.invalid';process.env.LEDGER_SUPABASE_PUBLISHABLE_KEY='public-test-key';
try{delete process.env.LEDGER_BRIDGE_INTAKE_ENABLED;await assert.rejects(mobileAccess(new Request('https://app.invalid')),/disabled/);process.env.LEDGER_BRIDGE_INTAKE_ENABLED='true';await assert.rejects(mobileAccess(new Request('https://app.invalid')),/Unauthorized/);globalThis.fetch=async(input)=>new Response(JSON.stringify(String(input).includes('/auth/')?{id:uid}:[{approved:true}]));const access=await mobileAccess(new Request('https://app.invalid',{headers:{Authorization:'Bearer test'}}));assert.equal(access.employee.id,employee.id);globalThis.fetch=async(input)=>new Response(JSON.stringify(String(input).includes('/auth/')?{id:uid}:[{approved:false}]));await assert.rejects(mobileAccess(new Request('https://app.invalid',{headers:{Authorization:'Bearer test'}})),/not approved/);}finally{globalThis.fetch=originalFetch;}
console.log('PASS: idempotency, revision conflicts, concurrent retries, assignment, approval auth, disabled gate, tax calculations, no financial/stock writes');
}
main().finally(()=>db.$disconnect()).catch(e=>{console.error(e);process.exit(1)});
