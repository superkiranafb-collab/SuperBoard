import {db} from '@/lib/db';
import {BridgeError} from './auth';
export function allocate(total:number,weights:number[]){
 const cents=Math.round(total*100),sum=weights.reduce((s,w)=>s+Math.max(0,w),0);let used=0,cumulative=0;
 return weights.map((w,i)=>{cumulative+=Math.max(0,w);const target=i===weights.length-1?cents:Math.round(cents*(sum?cumulative/sum:(i+1)/weights.length));const value=target-used;used=target;return value/100;});
}
/** Authoritative financial projection. Pending source rows are NEVER added again. */
export async function sharedLedgerPage(ownerId:string,employeeId:string,canPurchase:boolean,kind:string,cursor:string|null){
 const pagination={orderBy:{id:'asc' as const},take:100,...(cursor?{cursor:{id:cursor},skip:1}:{})};
 if(kind==='stock'){
 const stock=await db.product.findMany({...pagination,where:{active:true},select:{id:true,name:true,sku:true,unit:true,stock:true,reorderLevel:true,salePrice:true,category:{select:{name:true}}}});
 return {entries:[],stock,nextCursor:stock.length===100?stock.at(-1)!.id:null};
 }
 if(kind==='P'){
 if(!canPurchase)throw new BridgeError('Purchasing permission required',403);
 const rows=await db.purchaseOrder.findMany({...pagination,where:{status:{not:'Cancelled'}},include:{supplier:{select:{name:true}},items:{include:{product:{select:{name:true,unit:true,category:{select:{name:true}}}}}}}});
 const entries=rows.flatMap(p=>{const amounts=allocate(p.total,p.items.map(l=>l.total)),paid=allocate(p.paidAmount,amounts);return p.items.map((l,i)=>({id:'SB:P:'+l.id,entry_date:p.date.toISOString().slice(0,10),type:'P',item:l.product.name,category:l.product.category?.name||'Uncategorised',qty:l.qty,unit:l.product.unit,rate:amounts[i]/l.qty,amount:amounts[i],paid:paid[i],party:p.supplier.name,invoice:p.billNumber||p.number,created_by:'superboard:procurement',created_at:p.createdAt.toISOString(),read_only:true,source_document_id:p.id,tax_mode:'inclusive',gst_rate:l.taxPct,payment_method:p.paymentType||'Unknown'}));});
 return {entries,stock:[],nextCursor:rows.length===100?rows.at(-1)!.id:null};
 }
 if(kind!=='S')throw new BridgeError('Invalid ledger projection');
 const rows=await db.order.findMany({...pagination,where:{status:{not:'Cancelled'},salesmanId:employeeId,customer:{active:true,assignedSalesmanId:employeeId}},include:{customer:{select:{name:true}},items:{include:{product:{select:{name:true,unit:true,category:{select:{name:true}}}}}},invoice:{select:{amount:true,paidAmount:true}}}});
 const entries=rows.flatMap(o=>{const amounts=allocate(o.invoice?.amount??o.total,o.items.map(l=>l.total)),paid=allocate(o.invoice?.paidAmount??0,amounts);return o.items.map((l,i)=>({id:'SB:S:'+l.id,entry_date:o.date.toISOString().slice(0,10),type:'S',item:l.product.name,category:l.product.category?.name||'Uncategorised',qty:l.qty,unit:l.product.unit,rate:amounts[i]/l.qty,amount:amounts[i],paid:paid[i],party:o.customer.name,invoice:o.number,created_by:ownerId,created_at:o.createdAt.toISOString(),read_only:true,source_document_id:o.id,tax_mode:'inclusive',gst_rate:null,payment_method:o.paymentMethod||'Unknown'}));});
 return {entries,stock:[],nextCursor:rows.length===100?rows.at(-1)!.id:null};
}
