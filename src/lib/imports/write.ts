import { db } from "@/lib/db";
import type { ImportSpec } from "./catalog";
import type { Payload } from "./prepare";
const money=(v:number)=>Math.round((v+Number.EPSILON)*100)/100;
export async function applyImportedRecord(spec:ImportSpec,p:Payload,matchedId:string|null){
 const v=p.values,l=p.links;const text=(k:string)=>v[k]===undefined?undefined:String(v[k]);const n=(k:string,def=0)=>Number(v[k]??def);const date=(k:string,def?:Date)=>text(k)?new Date(String(v[k])):def;const pick=(keys:string[])=>Object.fromEntries(keys.filter(k=>v[k]!==undefined).map(k=>[k,v[k]]));
 // Each master-data write is one statement. Blank mapped cells never clear existing fields.
 if(spec.id==="customers"){let generatedCode:string|undefined;if(!matchedId&&!v.customerCode){const count=await db.customer.count();for(let i=count+1;i<count+10000;i++){const code=`CUS${String(i).padStart(8,"0")}`;if(!await db.customer.findUnique({where:{customerCode:code}})){generatedCode=code;break;}}if(!generatedCode)throw Error("Could not allocate a customer code.");}const data=pick(["name","customerCode","shopName","shopOwnerName","email","phone","address","city","village","district","state","postalCode","country","gstin","territory","creditLimit","isDistributor","isSuperStockist","notes"]);return matchedId?db.customer.update({where:{id:matchedId},data}):db.customer.create({data:{...data,name:String(v.name),shopName:String(v.shopName),phone:String(v.phone),...(generatedCode?{customerCode:generatedCode}: {})}});}
 if(spec.id==="suppliers"){const data=pick(["name","email","phone","address","city","gstin"]);return matchedId?db.supplier.update({where:{id:matchedId},data}):db.supplier.create({data:{...data,name:String(v.name)}});}
 if(spec.id==="leads"){const data={...pick(["name","company","email","phone","source","status","priority","notes"]),...(text("followUpAt")?{followUpAt:date("followUpAt")}: {})};return matchedId?db.lead.update({where:{id:matchedId},data}):db.lead.create({data:{...data,name:String(v.name)}});}
 if(spec.id==="products"){const data=pick(["name","sku","unit","costPrice","salePrice","reorderLevel","hsn","gstRate","description"]);return matchedId?db.product.update({where:{id:matchedId},data}):db.product.create({data:{...data,name:String(v.name),sku:String(v.sku),costPrice:n("costPrice"),salePrice:n("salePrice"),stock:n("stock")}});}
 if(spec.id==="team"){const data={...pick(["name","email","phone","department","role","salary","territory","monthlyTarget","commissionPct","address"]),...(text("joinDate")?{joinDate:date("joinDate")}: {})};return matchedId?db.employee.update({where:{id:matchedId},data}):db.employee.create({data:{...data,name:String(v.name),department:String(v.department),role:String(v.role),salary:n("salary")}});}
 if(matchedId)throw Error("Existing documents cannot be overwritten by an import.");
 const number=String(v.number);const common={number,customerId:l.customerId,date:date("date",new Date()),notes:text("notes")};
 const items=p.items.map(i=>({productId:i.productId,qty:i.qty,price:i.price,total:money(i.qty*i.price)}));
 const subtotal=money(items.reduce((s,i)=>s+i.total,0));const discount=money(subtotal*n("discountPercent")/100);const tax=money((subtotal-discount)*n("taxPercent")/100);const total=money(subtotal-discount+tax);
 if(spec.id==="quotations")return db.quotation.create({data:{...common,status:"Draft",subtotal,discount,tax,total,validUntil:date("validUntil"),items:{create:items}}});
 if(spec.id==="proforma")return db.proformaInvoice.create({data:{...common,status:"Draft",subtotal,discount,tax,total,validUntil:date("validUntil"),items:{create:items}}});
 if(spec.id==="invoices")return db.invoice.create({data:{number,customerId:l.customerId,amount:n("amount"),createdAt:date("date",new Date()),dueDate:date("dueDate")!,status:"Unpaid",paidAmount:0}});
 if(spec.id==="finance")return db.expense.create({data:{title:String(v.title),category:String(v.category),amount:n("amount"),date:date("date")!,notes:text("notes")}});
 if(spec.id==="challans")return db.deliveryChallan.create({data:{...common,orderId:l.orderId,status:"Dispatched",carrier:text("carrier"),vehicleNo:text("vehicleNo"),driverName:text("driverName"),items:{create:p.items.map(i=>({productId:i.productId,qty:i.qty,unit:i.unit}))}}});
 if(spec.id==="returns")return db.salesReturn.create({data:{...common,orderId:l.orderId,status:"Requested",reason:text("reason"),subtotal,tax,total,items:{create:items}}});
 if(spec.id==="purchases"){
  const lines=p.items.map(i=>{const base=i.qty*i.price;const disc=base*i.discountPercent/100;const taxable=base-disc;return {...i,lineTotal:money(taxable*(1+(i.taxPercent+i.cessPercent)/100)),tax:money(taxable*i.taxPercent/100),cess:money(taxable*i.cessPercent/100)};});
  return db.purchaseOrder.create({data:{number,supplierId:l.supplierId,date:date("date",new Date()),billNumber:number,billDate:date("date",new Date()),dueDate:date("dueDate"),status:"Ordered",notes:text("notes"),total:money(lines.reduce((s,i)=>s+i.lineTotal,0)),taxTotal:money(lines.reduce((s,i)=>s+i.tax,0)),cessTotal:money(lines.reduce((s,i)=>s+i.cess,0)),items:{create:lines.map(i=>({productId:i.productId,qty:i.qty,price:i.price,total:i.lineTotal,unit:i.unit,discountPct:i.discountPercent,taxPct:i.taxPercent,taxLabel:i.taxPercent?`GST@${i.taxPercent}%`:"Without Tax",cessPct:i.cessPercent}))}}});
 }
 if(spec.id==="bom")return db.bom.create({data:{code:number,name:String(v.name),productId:l.productId,status:"Draft",yieldQty:n("yieldQty",1),notes:text("notes"),components:{create:p.items.map(i=>({productId:i.productId,qtyPerUnit:i.qtyPerUnit,scrapPct:i.scrapPct}))}}});
 if(spec.id==="production")return db.productionOrder.create({data:{number,productId:l.productId,bomId:l.bomId,qty:n("qty"),workCenter:text("workCenter"),dueDate:date("dueDate"),notes:text("notes"),stage:"Planned"}});
 if(spec.id==="payments"){
  const invoice=await db.invoice.findUniqueOrThrow({where:{id:l.invoiceId}});const amount=n("amount");if(amount>invoice.amount-invoice.paidAmount+.001)throw Error("Invoice balance changed. Generate a fresh preview.");
  const payment=await db.payment.create({data:{number,invoiceId:invoice.id,amount,method:text("method")||"UPI",reference:text("reference"),notes:text("notes"),date:date("date",new Date())}});
  try {const paid=money(invoice.paidAmount+amount);const updated=await db.invoice.updateMany({where:{id:invoice.id,paidAmount:invoice.paidAmount},data:{paidAmount:paid,status:paid>=invoice.amount?"Paid":"Partial"}});if(!updated.count)throw Error("Invoice changed concurrently; import was cancelled.");}
  catch(error){try{await db.payment.delete({where:{id:payment.id}});}catch{throw Error("Payment needs manual reconciliation; do not retry this import.");}throw error;}
  return payment;
 }
 if(spec.id==="orders"){
  const deducted:{productId:string;qty:number}[]=[];let orderId:string|null=null;
  try{
   for(const i of items){const changed=await db.product.updateMany({where:{id:i.productId,active:true,stock:{gte:i.qty}},data:{stock:{decrement:i.qty}}});if(!changed.count)throw Error("Stock changed or is insufficient. Generate a fresh preview.");deducted.push({productId:i.productId,qty:i.qty});}
   const order=await db.order.create({data:{...common,status:"Pending",paymentStatus:"Unpaid",subtotal,discount,tax,total,items:{create:items},invoice:{create:{number:`IMP-${number}`,customerId:l.customerId,amount:total,dueDate:date("dueDate",new Date(Date.now()+15*86400000))!}}}});orderId=order.id;return order;
  }catch(error){try{if(!orderId)for(const i of deducted)await db.product.update({where:{id:i.productId},data:{stock:{increment:i.qty}}});}catch{throw Error("Stock needs manual reconciliation; do not retry this import.");}throw error;}
 }
 throw Error("Unsupported import module");
}
