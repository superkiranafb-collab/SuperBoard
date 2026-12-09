import {Prisma} from '@prisma/client';
import {randomUUID} from 'node:crypto';
import {db} from '@/lib/db';
import {PRODUCTION_STAGES} from '@/lib/workflow-constants';
const productionRoles=['Admin','Manager','Production','Inventory'];
async function actor(userId:string,roles=productionRoles){const u=await db.user.findUnique({where:{id:userId}});if(!u?.active||!roles.includes(u.role))throw Error('Active authorized manufacturing role required');return u;}
export async function issueNativeMaterials(id:string,userId:string){
 await actor(userId);const po=await db.productionOrder.findUnique({where:{id},include:{bom:{include:{components:true}},issues:true}});
 if(!po?.bom||po.bom.status!=='Approved')throw Error('An approved BOM is required');
 const prefix='mfg-issue:'+id+':';
 if(po.issues.some(i=>i.id.startsWith(prefix))){if(po.bom.components.every(c=>po.issues.some(i=>i.id===prefix+c.productId)))return;throw Error('Incomplete material journal requires review');}
 if(!['Planned','MaterialRequested'].includes(po.stage)||po.issues.length)throw Error('Materials may only be issued once from a clean planned/requested order');
 if(!Number.isFinite(po.qty)||po.qty<=0||!po.bom.components.length)throw Error('Invalid production quantity or empty BOM');
 const lines=po.bom.components.map(c=>{const qty=c.qtyPerUnit*(1+c.scrapPct/100)*po.qty;if(!Number.isFinite(qty)||qty<=0||!Number.isInteger(qty)||qty>2147483647)throw Error('Material requirements must be positive whole base-stock units; configure smaller base units before fractional consumption');return {productId:c.productId,qty,id:prefix+c.productId,qtyPerUnit:c.qtyPerUnit,scrapPct:c.scrapPct};});
 const bomId=po.bomId!;
 try{const result=await db.$queryRaw<{id:string}[]>(Prisma.sql`
 WITH actor AS MATERIALIZED(SELECT id FROM "User" WHERE id=${userId} AND active=true AND role IN ('Admin','Manager','Production','Inventory') FOR UPDATE),
 data AS MATERIALIZED(SELECT * FROM jsonb_to_recordset(${JSON.stringify(lines)}::jsonb) AS d(id text,"productId" text,qty integer,"qtyPerUnit" double precision,"scrapPct" double precision)),
 bom AS MATERIALIZED(SELECT id FROM "Bom" WHERE id=${bomId} AND status='Approved' FOR UPDATE),
 components AS MATERIALIZED(SELECT c.id FROM "BomComponent" c JOIN data d ON c."productId"=d."productId" AND c."qtyPerUnit"=d."qtyPerUnit" AND c."scrapPct"=d."scrapPct" WHERE c."bomId" IN(SELECT id FROM bom) FOR UPDATE OF c),
 locked AS MATERIALIZED(SELECT p.id FROM "Product" p JOIN data d ON d."productId"=p.id WHERE p.active=true AND p.stock>=d.qty ORDER BY p.id FOR UPDATE OF p),
 claim AS(UPDATE "ProductionOrder" SET stage='MaterialIssued',"updatedAt"=NOW() WHERE id=${id} AND "bomId"=${bomId} AND qty=${po.qty} AND stage IN ('Planned','MaterialRequested') AND EXISTS(SELECT 1 FROM actor) AND NOT EXISTS(SELECT 1 FROM "MaterialIssue" WHERE "productionOrderId"=${id}) AND (SELECT COUNT(*) FROM locked)=${lines.length} AND (SELECT COUNT(*) FROM components)=${lines.length} AND (SELECT COUNT(*) FROM "BomComponent" WHERE "bomId"=${bomId})=${lines.length} RETURNING id),
 stock AS(UPDATE "Product" p SET stock=stock-d.qty,"updatedAt"=NOW() FROM data d WHERE p.id=d."productId" AND EXISTS(SELECT 1 FROM claim) RETURNING p.id),
 issues AS(INSERT INTO "MaterialIssue"(id,"productionOrderId","productId",qty,note,"createdAt") SELECT d.id,${id},d."productId",d.qty,${'Issued by '+userId},NOW() FROM data d WHERE d."productId" IN(SELECT id FROM stock) RETURNING id),
 journal AS(INSERT INTO "InventoryTransaction"(id,"productId",delta,reason,"refId",note,"createdAt") SELECT d.id||':journal',d."productId",-d.qty,'MaterialIssue',${id},${'BOM '+po.bom.code+'; actor '+userId},NOW() FROM data d WHERE d.id IN(SELECT id FROM issues) RETURNING id)
 SELECT id FROM claim WHERE (SELECT COUNT(*) FROM journal)=${lines.length}`);
 if(!result.length){const current=await db.materialIssue.findMany({where:{productionOrderId:id}});if(lines.every(l=>current.some(c=>c.id===l.id&&c.qty===l.qty)))return;throw Error('Stock, BOM, stage or access changed; no materials issued');}
 }catch(e){const current=await db.materialIssue.findMany({where:{productionOrderId:id}});if(lines.every(l=>current.some(c=>c.id===l.id&&c.qty===l.qty)))return;throw e;}
}
export async function inspectNativeProduction(id:string,kind:string,passed:boolean,reason:string,userId:string){
 const u=await actor(userId,['Admin','Manager','QC']);if(!['InProcess','Finished'].includes(kind)||reason.length>2000||(!passed&&!reason.trim()))throw Error('Choose inspection kind and provide a reason for failed QC');
 const result=await db.$queryRaw<{id:string}[]>(Prisma.sql`
 WITH actor AS MATERIALIZED(SELECT id FROM "User" WHERE id=${userId} AND active=true AND role IN ('Admin','Manager','QC') FOR UPDATE),
 po AS MATERIALIZED(SELECT id FROM "ProductionOrder" WHERE id=${id} AND ((${kind}='InProcess' AND stage IN ('ProductionStarted','InProgress','QualityInspection')) OR (${kind}='Finished' AND stage='QualityInspection')) AND EXISTS(SELECT 1 FROM actor) FOR UPDATE)
 INSERT INTO "QualityInspection"(id,"productionOrderId",kind,passed,"rejectionReason",inspector,"createdAt") SELECT ${randomUUID()},id,${kind},${passed},${passed?null:reason},${u.name+' ['+userId+']'},NOW() FROM po RETURNING id`);
 if(!result.length)throw Error('Inspection is not permitted at the current production stage');
}
export async function advanceNativeProduction(id:string,userId:string){
 await actor(userId);const po=await db.productionOrder.findUniqueOrThrow({where:{id}});const index=PRODUCTION_STAGES.indexOf(po.stage as typeof PRODUCTION_STAGES[number]);if(index<0)throw Error('Unknown production stage requires administrative repair');const next=PRODUCTION_STAGES[index+1];
 if(!next||['MaterialIssued','FinishedGoodsReceived'].includes(next))throw Error('Use the material issue or finished-goods receipt action for this transition');
 const result=await db.$executeRaw(Prisma.sql`UPDATE "ProductionOrder" p SET stage=${next},"startedAt"=CASE WHEN ${next}='ProductionStarted' THEN NOW() ELSE "startedAt" END,"completedAt"=CASE WHEN ${next}='ProductionCompleted' THEN NOW() ELSE "completedAt" END,"updatedAt"=NOW() WHERE p.id=${id} AND p.stage=${po.stage} AND EXISTS(SELECT 1 FROM "User" WHERE id=${userId} AND active=true AND role IN ('Admin','Manager','Production','Inventory')) AND (${next}<>'ProductionCompleted' OR (SELECT passed FROM "QualityInspection" WHERE "productionOrderId"=p.id AND kind='Finished' ORDER BY "createdAt" DESC,id DESC LIMIT 1)=true)`);
 if(!result)throw Error('Stage changed or finished QC has not passed');
}
export async function receiveNativeFinishedGoods(id:string,qty:number,userId:string){
 await actor(userId);if(!Number.isSafeInteger(qty)||qty<=0||qty>2147483647)throw Error('Finished quantity must be positive whole base units');
 const journalId='mfg-receipt:'+id;const existing=await db.inventoryTransaction.findUnique({where:{id:journalId}});if(existing){if(existing.delta!==qty)throw Error('Receipt already posted with a different quantity');return;}
 try{const result=await db.$queryRaw<{id:string}[]>(Prisma.sql`
 WITH actor AS MATERIALIZED(SELECT id FROM "User" WHERE id=${userId} AND active=true AND role IN ('Admin','Manager','Production','Inventory') FOR UPDATE),
 locked AS MATERIALIZED(SELECT p.id FROM "Product" p JOIN "ProductionOrder" o ON o."productId"=p.id WHERE o.id=${id} AND p.active=true AND p.stock::bigint+${qty}<=2147483647 FOR UPDATE OF p),
 claim AS(UPDATE "ProductionOrder" o SET stage='FinishedGoodsReceived',"completedQty"=${qty},"completedAt"=NOW(),"updatedAt"=NOW() WHERE o.id=${id} AND o.stage='ProductionCompleted' AND o."completedQty"=0 AND o.qty>=${qty} AND EXISTS(SELECT 1 FROM actor) AND o."productId" IN(SELECT id FROM locked) AND (SELECT passed FROM "QualityInspection" WHERE "productionOrderId"=o.id AND kind='Finished' ORDER BY "createdAt" DESC,id DESC LIMIT 1)=true RETURNING id,"productId"),
 stock AS(UPDATE "Product" p SET stock=stock+${qty},"updatedAt"=NOW() FROM claim c WHERE p.id=c."productId" RETURNING p.id),
 journal AS(INSERT INTO "InventoryTransaction"(id,"productId",delta,reason,"refId",note,"createdAt") SELECT ${journalId},id,${qty},'ProductionReceipt',${id},${'Received by '+userId},NOW() FROM stock RETURNING id)
 SELECT id FROM journal`);
 if(!result.length)throw Error('Production is not ready: verify quantity, passed finished QC, stage and active product');
 }catch(e){const posted=await db.inventoryTransaction.findUnique({where:{id:journalId}});if(posted?.delta===qty)return;throw e;}
}
