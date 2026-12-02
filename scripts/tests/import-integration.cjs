// Run only against the isolated localhost import-validation database/server.
const assert=require('node:assert/strict');const fs=require('node:fs');const {PrismaClient}=require('@prisma/client');
if(!process.env.DATABASE_URL?.includes('127.0.0.1:5440'))throw Error('Refusing to run integration fixtures outside isolated port 5440');
const db=new PrismaClient();const base='http://localhost:3001';const token=fs.readFileSync('/tmp/import-test-admin-token','utf8');const headers={'Content-Type':'application/json',Cookie:'tajnova_token='+token};
async function post(path,data,auth=headers){const r=await fetch(base+path,{method:'POST',headers:auth,body:JSON.stringify(data)});const j=await r.json();if(!r.ok)throw Error(`${path}: ${r.status} ${j.error}`);return j;}
async function stage(module,rows){const cols=[...new Set(rows.flatMap(Object.keys))];return post('/api/imports/preview',{module,fileName:module+'-isolated.csv',fileHash:'isolated-test',mapping:Object.fromEntries(cols.map((k,i)=>[k,String(i)])),table:[cols,...rows.map(r=>cols.map(k=>String(r[k]??'')))]});}
async function apply(batch,operation){const decisions=Object.fromEntries(batch.entries.filter(e=>e.status==='ready').map(e=>[e.id,operation||(e.matchedId?'skip':'create')]));await post('/api/imports/commit',{batchId:batch.id,decisions,confirm:true,confirmImpact:true});const fresh=await fetch(base+'/api/imports/'+batch.id,{headers}).then(r=>r.json());for(const e of fresh.entries)assert.ok(['imported','updated','skipped'].includes(e.status),JSON.stringify(e));console.log(batch.module,fresh.entries.map(e=>e.status).join(','));return fresh;}
async function run(module,rows){const b=await stage(module,rows);for(const e of b.entries)assert.deepEqual(e.issues,[],JSON.stringify(e.issues));return apply(b);}
(async()=>{try{
 await run('customers',[{name:'Isolated Customer',shopName:'Isolated Shop',phone:'9876500001',email:'customer@example.invalid',city:'Vadodara'}]);
 await run('suppliers',[{name:'Isolated Supplier',email:'supplier@example.invalid'}]);
 await run('products',[{sku:'FIN-I',name:'Finished Import Product',costPrice:'5',salePrice:'10',stock:'100',unit:'pcs'},{sku:'RAW-I',name:'Raw Import Product',costPrice:'20',salePrice:'25',stock:'100',unit:'kg'}]);
 await run('team',[{name:'Isolated Employee',email:'employee@example.invalid',department:'Sales',role:'Salesman',salary:'20000',joinDate:'30/11/2026'}]);
 await run('leads',[{name:'Isolated Lead',email:'lead@example.invalid',status:'Qualified'}]);
 const orderRow={number:'SO-I-001',customer:'customer@example.invalid',sku:'FIN-I',qty:'2',price:'10',date:'2026-11-30',taxPercent:'18',discountPercent:'10'};
 const order=await stage('orders',[orderRow]);assert.deepEqual(order.entries[0].issues,[]);assert.equal(order.entries[0].payload.summary.total,21.24);
 let response=await fetch(base+'/api/imports/commit',{method:'POST',headers,body:JSON.stringify({batchId:order.id,decisions:{[order.entries[0].id]:'create'},confirm:false,confirmImpact:true})});assert.equal(response.status,400);assert.equal(await db.order.count(),0);
 await apply(order);assert.equal((await db.product.findUnique({where:{sku:'FIN-I'}})).stock,98);assert.equal((await db.invoice.findUnique({where:{number:'IMP-SO-I-001'}})).amount,21.24);
 await apply(order);assert.equal(await db.order.count(),1);assert.equal((await db.product.findUnique({where:{sku:'FIN-I'}})).stock,98);console.log('Order replay idempotent');
 await run('quotations',[{...orderRow,number:'QT-I-001',qty:'1'}]);await run('proforma',[{...orderRow,number:'PF-I-001',qty:'1'}]);
 await run('invoices',[{number:'INV-I-001',customer:'customer@example.invalid',amount:'50',dueDate:'2026-12-15'}]);
 await run('payments',[{number:'PAY-I-001',invoice:'IMP-SO-I-001',amount:'10',method:'UPI',date:'2026-11-30'}]);assert.equal((await db.invoice.findUnique({where:{number:'IMP-SO-I-001'}})).paidAmount,10);
 await run('challans',[{number:'DC-I-001',customer:'customer@example.invalid',sku:'FIN-I',qty:'2',order:'SO-I-001'}]);
 await run('returns',[{number:'SR-I-001',customer:'customer@example.invalid',sku:'FIN-I',qty:'1',price:'10',reason:'Damaged'}]);assert.equal((await db.product.findUnique({where:{sku:'FIN-I'}})).stock,98);
 await run('purchases',[{number:'PO-I-001',supplier:'supplier@example.invalid',sku:'RAW-I',qty:'3',price:'20',taxPercent:'18',discountPercent:'5',cessPercent:'1'}]);assert.equal((await db.purchaseOrder.findUnique({where:{number:'PO-I-001'}})).total,67.83);assert.equal((await db.product.findUnique({where:{sku:'RAW-I'}})).stock,100);
 await run('bom',[{number:'BOM-I-001',name:'Import Formula',finishedSku:'FIN-I',componentSku:'RAW-I',qtyPerUnit:'2'}]);
 await run('production',[{number:'MO-I-001',sku:'FIN-I',qty:'5',bom:'BOM-I-001'}]);
 await run('finance',[{title:'Isolated Freight',category:'Transport',amount:'75',date:'30/11/2026'}]);
 let duplicate=await stage('customers',[{name:'Isolated Customer',shopName:'Isolated Shop',phone:'9876500001',email:'customer@example.invalid',city:'Ahmedabad'}]);assert.ok(duplicate.entries[0].matchedId);await apply(duplicate);assert.equal((await db.customer.findFirst()).city,'Vadodara');
 duplicate=await stage('customers',[{name:'Isolated Customer',shopName:'Isolated Shop',phone:'9876500001',email:'customer@example.invalid',city:'Ahmedabad'}]);await apply(duplicate,'update');assert.equal((await db.customer.findFirst()).city,'Ahmedabad');console.log('Duplicate skip + explicit update verified');
 const updateProduct=await stage('products',[{sku:'FIN-I',name:'Finished Import Product',costPrice:'5',salePrice:'12',stock:'999'}]);await apply(updateProduct,'update');assert.equal((await db.product.findUnique({where:{sku:'FIN-I'}})).stock,98);
 const invalid=await stage('orders',[{...orderRow,number:'SO-I-BAD',qty:'999'}]);assert.equal(invalid.entries[0].status,'invalid');
 const stale=await stage('customers',[{name:'Isolated Customer',shopName:'Isolated Shop',phone:'9876500001',city:'Surat'}]);await db.customer.update({where:{id:stale.entries[0].matchedId},data:{city:'Rajkot'}});await post('/api/imports/commit',{batchId:stale.id,decisions:{[stale.entries[0].id]:'update'},confirm:true});const staleEntry=await db.importEntry.findUnique({where:{id:stale.entries[0].id}});assert.equal(staleEntry.status,'needs_review');assert.equal((await db.customer.findFirst()).city,'Rajkot');console.log('Stale update blocked');
 const staffToken=fs.readFileSync('/tmp/import-test-distributor-token','utf8');response=await fetch(base+'/api/imports/preview',{method:'POST',headers:{...headers,Cookie:'tajnova_token='+staffToken},body:JSON.stringify({module:'finance'})});assert.equal(response.status,403);console.log('Server RBAC verified');
 console.log('ALL_IMPORT_INTEGRATION_TESTS_PASSED');
}finally{await db.$disconnect();}})().catch(e=>{console.error(e);process.exit(1)});
