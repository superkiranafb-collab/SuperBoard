import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import LedgerBridgeAdmin from "@/components/LedgerBridgeAdmin";
export const dynamic="force-dynamic";
export default async function Page(){const session=await getSession();if(!session)redirect("/login");const user=await db.user.findUnique({where:{id:session.id}});if(!user?.active||user.role!=="Admin")redirect("/dashboard");const [employees,products,customers,suppliers]=await Promise.all([db.employee.findMany({where:{active:true},select:{id:true,name:true}}),db.product.findMany({where:{active:true},select:{id:true,name:true,sku:true,unit:true}}),db.customer.findMany({where:{active:true},select:{id:true,name:true,assignedSalesmanId:true}}),db.supplier.findMany({select:{id:true,name:true}})]);return <><PageHeader title="Golden Grain integration" subtitle="Mapping and historical reconciliation — no automatic financial posting"/><LedgerBridgeAdmin targets={{identity:employees,product:products.map(p=>({...p,name:`${p.sku} · ${p.name} (${p.unit})`})),customer:customers,supplier:suppliers}}/></>;}
