import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
export class BridgeError extends Error {constructor(message:string,public status=400){super(message);}}
export async function adminAccess(req:Request){if(req.headers.get("sec-fetch-site")==="cross-site")throw new BridgeError("Forbidden",403);const origin=req.headers.get("origin");if(origin&&origin!==new URL(req.url).origin)throw new BridgeError("Forbidden",403);const session=await getSession();if(!session)throw new BridgeError("Unauthorized",401);const user=await db.user.findUnique({where:{id:session.id}});if(!user?.active||user.role!=="Admin")throw new BridgeError("Administrator required",403);return user;}
export async function mobileAccess(req:Request){
 if(process.env.LEDGER_BRIDGE_INTAKE_ENABLED!=="true")throw new BridgeError("Ledger integration is disabled",503);
 const url=process.env.LEDGER_SUPABASE_URL?.replace(/\/$/,""),key=process.env.LEDGER_SUPABASE_PUBLISHABLE_KEY;
 if(!url?.startsWith("https://")||!key)throw new BridgeError("Ledger authentication is not configured",503);
 const token=req.headers.get("authorization");if(!token?.startsWith("Bearer ")||token.length>12000)throw new BridgeError("Unauthorized",401);
 const headers={Authorization:token,apikey:key};const opts={headers,cache:"no-store" as const,signal:AbortSignal.timeout(10000)};
 const res=await fetch(`${url}/auth/v1/user`,opts);if(!res.ok)throw new BridgeError("Unauthorized",401);const user=await res.json();if(typeof user.id!=="string")throw new BridgeError("Unauthorized",401);
 const profile=await fetch(`${url}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=approved`,opts);if(!profile.ok)throw new BridgeError("Approval lookup failed",403);const profiles=await profile.json();if(profiles[0]?.approved!==true)throw new BridgeError("Account is not approved",403);
 const identity=await db.ledgerMapping.findUnique({where:{kind_externalKey:{kind:"identity",externalKey:user.id}}});if(!identity?.active)throw new BridgeError("Salesperson is not mapped",403);
 const employee=await db.employee.findUnique({where:{id:identity.targetId}});if(!employee?.active||employee.status!=="Active")throw new BridgeError("Salesperson is inactive",403);
 return {externalUserId:user.id,employee,canPurchase:(identity.config as {canPurchase?:boolean})?.canPurchase===true};
}
export function cors(req:Request):Record<string,string>{const origin=req.headers.get("origin"),allowed=process.env.LEDGER_ALLOWED_ORIGIN||"https://golden-grain-ledger.lovable.app";return origin===allowed?{"Access-Control-Allow-Origin":allowed,"Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Cache-Control":"private, no-store","Vary":"Origin"}:{"Cache-Control":"private, no-store","Vary":"Origin"};}
