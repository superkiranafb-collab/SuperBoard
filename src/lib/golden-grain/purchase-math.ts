export const purchaseMoney=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;
export function purchaseLine(qty:number,price:number,discountPct:number,taxPct:number,cessPct:number){
 const base=qty*price;
 const taxable=purchaseMoney(base*(1-discountPct/100));
 const tax=purchaseMoney(taxable*taxPct/100),cess=purchaseMoney(taxable*cessPct/100);
 return {base,disc:purchaseMoney(base-taxable),taxable,taxPct,tax,cess,amount:purchaseMoney(taxable+tax+cess)};
}
export function purchaseTotals(lines:{amount:number;tax:number;cess:number}[],discountPct:number){
 const preDiscount=purchaseMoney(lines.reduce((s,i)=>s+i.amount,0));
 const billDiscount=purchaseMoney(preDiscount*discountPct/100),grand=purchaseMoney(preDiscount-billDiscount),total=Math.round(grand);
 return {preDiscount,billDiscount,grand,total,roundOff:purchaseMoney(total-grand),taxTotal:purchaseMoney(lines.reduce((s,i)=>s+i.tax,0)),cessTotal:purchaseMoney(lines.reduce((s,i)=>s+i.cess,0))};
}
