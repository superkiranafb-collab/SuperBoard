import { NextResponse,type NextRequest } from "next/server";
import { importAccess } from "@/lib/imports/auth";
import { db } from "@/lib/db";
export async function GET(req:NextRequest){try{const {user,spec}=await importAccess(req.nextUrl.searchParams.get("module")||"");const records=await db.importBatch.findMany({where:{userId:user.id,module:spec.id},select:{id:true,module:true,fileName:true,state:true},orderBy:{createdAt:"desc"},take:10});return NextResponse.json(records,{headers:{"Cache-Control":"private, no-store"}});}catch(e){const error=e instanceof Error?e.message:"Could not load import history";return NextResponse.json({error},{status:error==="Unauthorized"?401:403});}}
