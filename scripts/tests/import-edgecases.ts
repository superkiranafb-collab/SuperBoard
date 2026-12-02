import assert from 'node:assert/strict';
import { db } from '../../src/lib/db';
import { applyImportedRecord } from '../../src/lib/imports/write';
import { importSpec } from '../../src/lib/imports/catalog';
import { importContext,prepareRecord } from '../../src/lib/imports/prepare';
async function main(){
 if(!process.env.DATABASE_URL?.includes('127.0.0.1:5440'))throw Error('Use isolated test database only');
 const before=await db.product.findUniqueOrThrow({where:{sku:'FIN-I'}});
 await assert.rejects(()=>applyImportedRecord(importSpec('orders')!,{sourceRows:[],values:{number:'ROLLBACK-VALIDATION'},links:{customerId:'deliberately-invalid-test-reference'},items:[{productId:before.id,qty:1,price:10,unit:'pcs',discountPercent:0,taxPercent:0,cessPercent:0,scrapPct:0,qtyPerUnit:0}]},null));
 assert.equal((await db.product.findUniqueOrThrow({where:{id:before.id}})).stock,before.stock);assert.equal(await db.order.count({where:{number:'ROLLBACK-VALIDATION'}}),0);
 const ctx=await importContext();const multi=prepareRecord(importSpec('quotations')!,[{number:'MULTI-LINE',customer:'customer@example.invalid',sku:'FIN-I',qty:'1',price:'10'},{number:'MULTI-LINE',customer:'customer@example.invalid',sku:'RAW-I',qty:'2',price:'20'}],ctx);assert.deepEqual(multi.issues,[]);assert.equal(multi.payload.items.length,2);assert.equal(multi.payload.summary?.total,50);
 assert.ok(prepareRecord(importSpec('finance')!,[{title:'Bad date',category:'General',amount:'1',date:'31/02/2026'}],ctx).issues.length);
 assert.ok(prepareRecord(importSpec('orders')!,[{number:'MISSING-REF',customer:'no-such-customer',sku:'FIN-I',qty:'1',price:'10'}],ctx).issues.length);
 console.log('Stock compensation, grouped lines, invalid dates and missing references passed');
}
main().finally(()=>db.$disconnect()).catch(e=>{console.error(e);process.exitCode=1});
