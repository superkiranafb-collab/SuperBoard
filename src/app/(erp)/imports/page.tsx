import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { canAccess } from "@/lib/permissions";
import { IMPORT_SPECS } from "@/lib/imports/catalog";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import ImportWorkspace from "@/components/ImportWorkspace";
export const dynamic="force-dynamic";
export default async function ImportsPage({searchParams}:{searchParams:Promise<{module?:string}>}){const user=await getSession();if(!user)redirect("/login");const allowed=IMPORT_SPECS.filter(s=>canAccess(user.role,s.module)).map(s=>s.id);if(!allowed.length)redirect("/dashboard");const {module}=await searchParams;const recent=await db.importBatch.findMany({where:{userId:user.id,module:{in:allowed}},select:{id:true,module:true,fileName:true,state:true},orderBy:{createdAt:"desc"},take:10});return <div><PageHeader eyebrow="SuperGate data workspace" title="Import Data" subtitle="Upload → match columns → validate → review duplicates → apply"/><ImportWorkspace allowed={allowed} initialModule={module&&allowed.includes(module)?module:allowed[0]} recent={recent}/></div>;}
