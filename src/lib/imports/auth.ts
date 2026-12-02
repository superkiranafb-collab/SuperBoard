import { getSession } from "@/lib/auth";
import { canAccess } from "@/lib/permissions";
import { db } from "@/lib/db";
import { importSpec } from "./catalog";
export async function importAccess(module:string){const session=await getSession();const spec=importSpec(module);if(!session)throw Error("Unauthorized");const account=await db.user.findUnique({where:{id:session.id},select:{active:true,role:true}});if(!account?.active)throw Error("Unauthorized");if(!spec||!canAccess(account.role,spec.module))throw Error("Forbidden");return {user:{...session,role:account.role},spec};}
