import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { importAccess } from "@/lib/imports/auth";
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){try{const {id}=await params;const batch=await db.importBatch.findUnique({where:{id},include:{entries:{orderBy:{line:"asc"}}}});if(!batch)return NextResponse.json({error:"Not found"},{status:404});const {user}=await importAccess(batch.module);if(batch.userId!==user.id&&user.role!=="Admin")return NextResponse.json({error:"Forbidden"},{status:403});return NextResponse.json(batch);}catch{return NextResponse.json({error:"Unauthorized"},{status:401});}}
