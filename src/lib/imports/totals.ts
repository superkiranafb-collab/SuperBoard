import type { Payload } from "./prepare";
export function importSummary(module:string,p:Payload):Record<string,number|string>{
 const round=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;const value=(k:string)=>Number(p.values[k]||0);
 if(["invoices","payments","finance"].includes(module))return {amount:value("amount"),effect:module==="payments"?"Invoice balance decreases":module==="invoices"?"Unpaid receivable created":"Expense created"};
 if(module==="purchases"){let net=0,tax=0,cess=0;for(const i of p.items){const taxable=i.qty*i.price*(1-i.discountPercent/100);net+=round(taxable*(1+(i.taxPercent+i.cessPercent)/100));tax+=round(taxable*i.taxPercent/100);cess+=round(taxable*i.cessPercent/100);}return {total:round(net),tax:round(tax),cess:round(cess),status:"Ordered; stock unchanged"};}
 if(["orders","quotations","proforma","returns"].includes(module)){const subtotal=round(p.items.reduce((s,i)=>s+round(i.qty*i.price),0));const discount=round(subtotal*value("discountPercent")/100);const tax=round((subtotal-discount)*value("taxPercent")/100);return {subtotal,discount,tax,total:round(subtotal-discount+tax),...(module==="orders"?{invoice:`IMP-${p.values.number}`,stockUnitsDeducted:p.items.reduce((s,i)=>s+i.qty,0)}:{status:module==="returns"?"Requested; no restocking":"Draft"})};}
 if(module==="challans")return {quantity:p.items.reduce((s,i)=>s+i.qty,0),status:"Dispatched; no additional stock change"};
 if(module==="production")return {quantity:value("qty"),status:"Planned; no material issue"};
 if(module==="bom")return {components:p.items.length,status:"Draft; no material issue"};
 return {};
}
