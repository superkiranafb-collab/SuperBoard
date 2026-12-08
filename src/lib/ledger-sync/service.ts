import { db } from "@/lib/db";
import { BridgeError } from "./auth";
import { digest,externalKey,taxBreakdown,type LedgerInput } from "./validation";
export async function inspect(input:LedgerInput,employeeId:string){
 const e=input.entry,issues:string[]=[];
 if(input.operation==="delete")issues.push("Deletion requires an audited reversal; never delete financial records automatically.");
 const [productMap,partyMap]=await Promise.all([db.ledgerMapping.findUnique({where:{kind_externalKey:{kind:"product",externalKey:externalKey(e.item,e.unit)}}}),db.ledgerMapping.findUnique({where:{kind_externalKey:{kind:e.type==="S"?"customer":"supplier",externalKey:externalKey(e.party)}}})]);
 const product=productMap?.active?await db.product.findUnique({where:{id:productMap.targetId}}):null;
 if(!product?.active)issues.push("Map this item and unit to an active SKU.");
 if(product&&e.gstRate!==undefined&&product.gstRate!==e.gstRate)issues.push("GST rate differs from the approved SuperBoard SKU rate.");
 if(["exempt","non_gst"].includes(e.taxMode)&&e.gstRate!==0)issues.push("Exempt/non-GST entries must specify rate zero.");
 const config=(productMap?.config||{}) as Record<string,unknown>;const factor=Number(config.unitFactor);const quantity=e.qty*factor;
 if(!Number.isFinite(quantity)||quantity<=0||!Number.isSafeInteger(quantity))issues.push("Unit mapping must resolve to whole SuperBoard stock units. Never round quantity.");
 if(!partyMap?.active)issues.push("Map the party before posting.");
 if(e.type==="S"&&partyMap?.active){const customer=await db.customer.findUnique({where:{id:partyMap.targetId}});if(!customer?.active||customer.assignedSalesmanId!==employeeId)throw new BridgeError("Customer is not assigned to this salesperson",403);}
 if(e.type==="P"&&partyMap?.active&&!await db.supplier.findUnique({where:{id:partyMap.targetId}}))issues.push("Map this party to an existing supplier.");
 if(e.type==="P"){const im=await db.ledgerMapping.findUnique({where:{kind_externalKey:{kind:"identity",externalKey:e.created_by}}});if(!im?.active||im.targetId!==employeeId||(im.config as {canPurchase?:boolean})?.canPurchase!==true)throw new BridgeError("Purchasing permission required",403);}
 if(e.taxMode==="unknown"||e.gstRate===undefined)issues.push("Review historical tax treatment and GST rate; no automatic assumption.");
 if(e.paid!==null&&e.paid>e.amount&&e.taxMode!=="exclusive")issues.push("Payment exceeds recorded amount.");
 if((e.paid??e.amount)>0&&e.paymentMethod==="Unknown")issues.push("Choose the actual collection/payment method.");
 if(Math.abs(e.qty*e.rate-e.amount)>Math.max(.01,e.amount*.005))issues.push("Quantity, rate, and amount do not agree.");
 if(input.historical)issues.push("Historical review: confirm existing order matches and opening-stock treatment before posting.");
 const candidates=e.type==="S"&&partyMap?.active?await db.order.findMany({where:{customerId:partyMap.targetId,OR:[...(e.invoice?[{number:e.invoice}]:[]),{date:{gte:new Date(e.entry_date),lt:new Date(+new Date(e.entry_date)+86400000)},total:{gte:e.amount-.01,lte:e.amount+.01}}]},select:{id:true,number:true,total:true},take:30}):[];
 if(e.type==="P"&&partyMap?.active){const existing=await db.purchaseOrder.findFirst({where:{supplierId:partyMap.targetId,OR:[...(e.invoice?[{billNumber:e.invoice}]:[]),{date:{gte:new Date(e.entry_date),lt:new Date(+new Date(e.entry_date)+86400000)},total:{gte:e.amount-.01,lte:e.amount+.01}}]}});if(existing)issues.push("Possible existing purchase: reconcile before receiving stock.");}
 if(candidates.length)issues.push("Possible existing order: link or explicitly resolve before posting.");
 const totals=e.gstRate===undefined||e.taxMode==="unknown"?null:taxBreakdown(e.amount,e.taxMode,e.gstRate);
 return {issues,candidates,productId:product?.id,partyId:partyMap?.targetId,quantity,totals};
}
export async function receive(input:LedgerInput,externalUserId:string,employeeId:string){
 if(input.entry.created_by!==externalUserId)throw new BridgeError("Cannot submit another salesperson's entry",403);
 const hash=digest(input);const old=await db.ledgerEvent.findUnique({where:{externalId:input.externalId}});
 if(old){if(old.ownerId!==externalUserId)throw new BridgeError("Forbidden",403);if(old.revision===input.revision){if(old.digest!==hash)throw new BridgeError("Revision reused with different content",409);return {id:old.id,state:old.state,replay:true};}if(input.revision<old.revision)throw new BridgeError("Stale revision",409);if(old.linkedOrderId||old.linkedPurchaseId){await db.ledgerConflict.upsert({where:{externalId_revision_digest:{externalId:input.externalId,revision:input.revision,digest:hash}},create:{externalId:input.externalId,ownerId:externalUserId,revision:input.revision,digest:hash,payload:JSON.parse(JSON.stringify(input))},update:{}});return {id:old.id,state:old.state,replay:true,conflict:"superboard_wins"};}if(old.state!=="review")throw new BridgeError("Reviewed entry requires an audited amendment",409);}
 const effective={...input,historical:old?.historical===true||input.historical};const review=await inspect(effective,employeeId);const data={ownerId:externalUserId,revision:input.revision,digest:hash,payload:JSON.parse(JSON.stringify(effective)),historical:effective.historical,issues:review.issues,candidateIds:review.candidates.map(c=>c.id),state:"review"};
 if(old){const changed=await db.ledgerEvent.updateMany({where:{id:old.id,revision:old.revision,state:"review",linkedOrderId:null,linkedPurchaseId:null},data});if(!changed.count)throw new BridgeError("Concurrent revision; retry",409);return {id:old.id,state:"review",replay:false};}
 try{const row=await db.ledgerEvent.create({data:{externalId:input.externalId,...data}});return {id:row.id,state:row.state,replay:false};}catch(error){const winner=await db.ledgerEvent.findUnique({where:{externalId:input.externalId}});if(winner?.ownerId===externalUserId&&winner.revision===input.revision&&winner.digest===hash)return {id:winner.id,state:winner.state,replay:true};throw error;}
}
