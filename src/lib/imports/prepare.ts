import { db } from "@/lib/db";
import { importSummary } from "./totals";
import { LEAD_STATUSES } from "@/lib/workflow-constants";
import type { ImportSpec } from "./catalog";
export type Values=Record<string,string|number|boolean>;
export type ImportLine={productId:string;qty:number;price:number;unit:string;discountPercent:number;taxPercent:number;cessPercent:number;scrapPct:number;qtyPerUnit:number};
export type Payload={sourceRows:Record<string,string>[];values:Values;links:Record<string,string>;items:ImportLine[];summary?:Record<string,number|string>};
export async function importContext(){const [customers,suppliers,products,employees,leads,orders,invoices,quotations,proformas,purchases,payments,challans,returns,boms,production,expenses]=await Promise.all([db.customer.findMany(),db.supplier.findMany(),db.product.findMany(),db.employee.findMany(),db.lead.findMany(),db.order.findMany(),db.invoice.findMany(),db.quotation.findMany(),db.proformaInvoice.findMany(),db.purchaseOrder.findMany(),db.payment.findMany(),db.deliveryChallan.findMany(),db.salesReturn.findMany(),db.bom.findMany(),db.productionOrder.findMany(),db.expense.findMany()]);return {customers,suppliers,products,employees,leads,orders,invoices,quotations,proformas,purchases,payments,challans,returns,boms,production,expenses};}
export type ImportContext=Awaited<ReturnType<typeof importContext>>;
const norm=(v:unknown)=>String(v??"").toLowerCase().trim().replace(/\s+/g," ");
export function parseNumber(value:string){const s=value.trim().replace(/[₹,%\s]/g,"").replace(/,/g,"");if(!/^-?\d+(\.\d+)?$/.test(s))throw Error("must be a number (no formulas)");const n=Number(s);if(!Number.isFinite(n)||Math.abs(n)>1e10)throw Error("number out of range");return n;}
export function parseDate(value:string){let y:number,m:number,d:number;let a=value.match(/^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00\.000Z)?$/);if(a){[,y,m,d]=a.map(Number);}else{a=value.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);if(!a)throw Error("use YYYY-MM-DD or DD/MM/YYYY");d=Number(a[1]);m=Number(a[2]);y=Number(a[3]);}const date=new Date(Date.UTC(y!,m!-1,d!));if(y!<1900||y!>2200||date.getUTCFullYear()!==y!||date.getUTCMonth()!==m!-1||date.getUTCDate()!==d!)throw Error("invalid date");return date.toISOString().slice(0,10);}
function unique<T extends {id:string}>(rows:T[],value:string,fields:(keyof T)[],issues:string[],label:string){const matches=rows.filter(r=>fields.some(f=>norm(r[f])===norm(value)));if(matches.length!==1){issues.push(matches.length?`${label} '${value}' has multiple matches; use its unique code/email.`:`${label} '${value}' not found. Import master data first.`);return null;}return matches[0];}
function duplicate<T extends {id:string}>(rows:T[],values:Values,keys:(keyof T)[],issues:string[]){const matches=rows.filter(r=>keys.some(k=>values[String(k)]!==undefined&&norm(values[String(k)])!==""&&norm(r[k])===norm(values[String(k)])));const distinct=[...new Map(matches.map(m=>[m.id,m])).values()];if(distinct.length>1)issues.push("Multiple existing records match these identifiers. Resolve the duplicate before importing.");return distinct.length===1?distinct[0]:null;}
export function prepareRecord(spec:ImportSpec,sourceRows:Record<string,string>[],ctx:ImportContext){
 const issues:string[]=[],warnings:string[]=[];const parsed:Values[]=[];
 for(let ri=0;ri<sourceRows.length;ri++){const source=sourceRows[ri],v:Values={};for(const f of spec.fields){const raw=(source[f.key]||"").trim();if(!raw){if(f.required)issues.push(`Line ${ri+1}: ${f.label} is required.`);continue;}try{if(f.type==="number")v[f.key]=parseNumber(raw);else if(f.type==="date")v[f.key]=parseDate(raw);else if(f.type==="boolean"){if(!/^(yes|no|true|false|1|0|on|off)$/i.test(raw))throw Error("use Yes/No or True/False");v[f.key]=/^(yes|true|1|on)$/i.test(raw);}else v[f.key]=raw;}catch(e){issues.push(`${f.label}: ${(e as Error).message}`);}}
  for(const key of ["qty","qtyPerUnit","yieldQty","amount"])if(key in v && Number(v[key])<=0)issues.push(`${key} must be greater than zero.`);
  for(const key of ["price","stock","reorderLevel","salary","costPrice","salePrice","creditLimit","monthlyTarget","commissionPct"])if(key in v && Number(v[key])<0)issues.push(`${key} cannot be negative.`);
  for(const key of ["qty","stock","reorderLevel"])if(key in v&&!Number.isInteger(Number(v[key]))&&!(spec.id==="production"&&key==="qty"))issues.push(`${key} must be a whole number for this module.`);
  for(const key of ["taxPercent","discountPercent","cessPercent","scrapPct","commissionPct"])if(key in v&&(Number(v[key])<0||Number(v[key])>100))issues.push(`${key} must be between 0 and 100.`);
  if(v.phone&& !/^\+?[0-9() .-]{7,25}$/.test(String(v.phone)))issues.push("Phone must contain a valid text phone number, not scientific notation.");
  if(v.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v.email)))issues.push("Email is not valid.");
  if(v.status&&spec.id==="leads"&&!(LEAD_STATUSES as readonly string[]).includes(String(v.status)))issues.push("Lead stage must match a Pipeline stage exactly.");
  if(v.priority&&!["Low","Medium","High"].includes(String(v.priority)))issues.push("Priority must be Low, Medium or High.");
  if(v.gstRate!==undefined&&![0,5,12,18,28,40].includes(Number(v.gstRate)))issues.push("GST rate must be 0, 5, 12, 18, 28 or 40.");
  if(v.unit&&!["pcs","kg","g","L","ml","box","packet"].includes(String(v.unit)))issues.push("Unit must be pcs, kg, g, L, ml, box or packet.");
  if(v.method&&!["Cash","UPI","Bank Transfer","Cheque","Credit"].includes(String(v.method)))issues.push("Payment method must be Cash, UPI, Bank Transfer, Cheque or Credit.");
  parsed.push(v);
 }
 const values=parsed[0]||{};const links:Record<string,string>={};const items:ImportLine[]=[];
 const lineKeys=new Set(["sku","qty","price","unit","componentSku","qtyPerUnit","scrapPct"]);
 if(spec.id==="purchases"){lineKeys.add("taxPercent");lineKeys.add("discountPercent");lineKeys.add("cessPercent");}
 for(const v of parsed.slice(1))for(const key of Object.keys(values)){if(!lineKeys.has(key)&&norm(values[key])!==norm(v[key]))issues.push(`Document header '${key}' differs between lines. Repeat identical header values for every line.`);}
 if(values.customer){const c=unique(ctx.customers,String(values.customer),["customerCode","email","phone","name"],issues,"Customer");if(c)links.customerId=c.id;}
 if(values.supplier){const s=unique(ctx.suppliers,String(values.supplier),["gstin","email","name"],issues,"Supplier");if(s)links.supplierId=s.id;}
 if(values.invoice){const inv=unique(ctx.invoices,String(values.invoice),["number"],issues,"Invoice");if(inv){links.invoiceId=inv.id;if(Number(values.amount)>inv.amount-inv.paidAmount+.001)issues.push("Payment exceeds the current invoice balance.");}}
 if(values.order){const order=unique(ctx.orders,String(values.order),["number"],issues,"Order");if(order){links.orderId=order.id;if(links.customerId&&order.customerId!==links.customerId)issues.push("Linked order belongs to another customer.");}}
 if(values.finishedSku){const p=unique(ctx.products,String(values.finishedSku),["sku"],issues,"Finished product");if(p)links.productId=p.id;}
 if(values.bom){const b=unique(ctx.boms,String(values.bom),["code"],issues,"BOM");if(b)links.bomId=b.id;}
 if(spec.lines || spec.id==="production"){
  for(const v of parsed){const input=String(v.componentSku || v.sku || "");const p=unique(ctx.products,input,["sku","name"],issues,"Product");if(!p)continue;if(!p.active)issues.push(`Product '${p.sku}' is inactive.`);if(spec.id==="production")links.productId=p.id;
   items.push({productId:p.id,qty:Number(v.qty||0),price:Number(v.price||0),unit:String(v.unit||p.unit),discountPercent:Number(v.discountPercent||0),taxPercent:Number(v.taxPercent||0),cessPercent:Number(v.cessPercent||0),scrapPct:Number(v.scrapPct||0),qtyPerUnit:Number(v.qtyPerUnit||0)});
  }
 }
 if(spec.id==="orders"){for(const p of ctx.products){const needed=items.filter(i=>i.productId===p.id).reduce((s,i)=>s+i.qty,0);if(needed>p.stock)issues.push(`Insufficient stock for ${p.sku}: need ${needed}, available ${p.stock}.`);}if(ctx.invoices.some(i=>i.number===`IMP-${values.number}`))issues.push("The generated order invoice number already exists.");}
 if(spec.id==="bom"){if(items.some(i=>i.productId===links.productId))issues.push("A BOM cannot consume its own finished product.");if(new Set(items.map(i=>i.productId)).size!==items.length)issues.push("Duplicate component products in the same BOM.");}
 if(spec.id==="production"&&links.bomId){const b=ctx.boms.find(b=>b.id===links.bomId);if(b?.productId!==links.productId)issues.push("BOM does not belong to this product.");}
 let matched:Record<string,unknown>|null=null;
 switch(spec.id){
  case "customers":matched=duplicate(ctx.customers,values,["customerCode","email","phone"],issues);if(!matched&&values.name)matched=duplicate(ctx.customers,values,["name"],issues);break;
  case "suppliers":matched=duplicate(ctx.suppliers,values,["gstin","email"],issues);if(!matched)matched=duplicate(ctx.suppliers,values,["name"],issues);break;
  case "products":matched=duplicate(ctx.products,values,["sku"],issues);break;
  case "team":matched=duplicate(ctx.employees,values,["email"],issues);break;
  case "leads":matched=duplicate(ctx.leads,values,["email","phone"],issues);if(!matched)matched=duplicate(ctx.leads,values,["name"],issues);break;
  case "orders":matched=duplicate(ctx.orders,values,["number"],issues);break;
  case "quotations":matched=duplicate(ctx.quotations,values,["number"],issues);break;
  case "proforma":matched=duplicate(ctx.proformas,values,["number"],issues);break;
  case "invoices":matched=duplicate(ctx.invoices,values,["number"],issues);break;
  case "purchases":matched=duplicate(ctx.purchases,values,["number"],issues);break;
  case "payments":matched=duplicate(ctx.payments,values,["number"],issues);break;
  case "challans":matched=duplicate(ctx.challans,values,["number"],issues);break;
  case "returns":matched=duplicate(ctx.returns,values,["number"],issues);break;
  case "production":matched=duplicate(ctx.production,values,["number"],issues);break;
  case "bom":matched=ctx.boms.find(b=>norm(b.code)===norm(values.number))||null;break;
  case "finance":matched=ctx.expenses.find(e=>norm(e.title)===norm(values.title)&&e.amount===values.amount&&e.date.toISOString().slice(0,10)===values.date)||null;break;
 }
 if(matched)warnings.push(spec.update?"Existing record matched. Default is Skip; choose Update only after reviewing field changes.":"Existing document matched. Financial/production documents are never overwritten by imports.");
 if(spec.id==="products"&&matched&&values.stock!==undefined)warnings.push("Opening stock is ignored for updates; current inventory will be preserved.");
 if(["orders","quotations","proforma","purchases","challans","returns","bom","production"].includes(spec.id))warnings.push(spec.impact);
 const payload:Payload={sourceRows,values,links,items};
 payload.summary=importSummary(spec.id,payload);
 if(Number(payload.summary.total || payload.summary.amount || 0)>1e12)issues.push("Calculated amount is too large.");
 if(["orders","quotations","proforma","purchases","returns"].includes(spec.id)&&values.taxPercent===undefined)warnings.push("Tax % was not supplied: tax is calculated as zero. Verify this against the source.");
 if(["orders","quotations","proforma","invoices","purchases","payments","challans","returns"].includes(spec.id)&&!values.date)warnings.push("No date supplied; the import day will be used.");
 // Only mapped fields are sent to the browser in the comparison, not full records.
 const compared:Record<string,unknown>={};if(matched)for(const k of Object.keys(values))if(k in matched)compared[k]=matched[k] instanceof Date?(matched[k] as Date).toISOString().slice(0,10):matched[k];
 return {payload,issues:[...new Set(issues)],warnings,matchedId:matched?String(matched.id):null,matched:matched?compared:null};
}
