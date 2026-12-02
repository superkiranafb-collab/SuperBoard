import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { canAccess } from "@/lib/permissions";
import { db } from "@/lib/db";
import { addressQuery, addressHash, geocoderConfig } from "@/lib/address-geocoding";
export const runtime = "nodejs";
export const maxDuration = 30;
export async function POST(req: Request) {
  const user = await getSession();
  if (!user) return NextResponse.json({ error:"Unauthorized" },{status:401});
  if (!canAccess(user.role,"sales") && !canAccess(user.role,"settings")) return NextResponse.json({error:"Forbidden"},{status:403});
  if (req.headers.get("sec-fetch-site") === "cross-site") return NextResponse.json({error:"Forbidden"},{status:403});
  const config = await geocoderConfig();
  if (!config) return NextResponse.json({error:"Configure GEOAPIFY_API_KEY or PRIVATE_NOMINATIM_URL to enable automatic address lookup."},{status:503});
  // Database-backed lease: one saved-address lookup at a time across instances/users.
  const now = Date.now(); const key = "map_geocode_lease";
  await db.setting.upsert({where:{key},create:{key,value:"0"},update:{}});
  const lock = await db.setting.findUnique({where:{key}});
  if (Number(lock?.value)>now) return NextResponse.json({status:"busy"});
  const lease=String(now+30000);
  const claim=await db.setting.updateMany({where:{key,value:lock!.value},data:{value:lease}});
  if (!claim.count) return NextResponse.json({status:"busy"});
  let hash: string | null = null;
  try {
    const customers=await db.customer.findMany({where:{active:true},select:{address:true,city:true,village:true,district:true,state:true,postalCode:true,country:true}});
    const hashes=customers.filter(c=>addressQuery(c)).map(addressHash);
    const existing=await db.geocodeCache.findMany({where:{id:{in:hashes}}});
    const cached=new Map(existing.map(x=>[x.id,x]));
    const customer=customers.find(c=>{if(!addressQuery(c))return false;const cache=cached.get(addressHash(c));return !cache || ((cache.status==="error" || cache.status==="processing") && cache.updatedAt.getTime()<now-86400000);});
    if (!customer) return NextResponse.json({status:"complete"});
    hash=addressHash(customer);
    await db.geocodeCache.upsert({where:{id:hash},create:{id:hash,status:"processing",provider:config.provider},update:{status:"processing",updatedAt:new Date()}});
    const url=new URL(config.endpoint);
    if(config.provider==="geoapify") {url.searchParams.set("text",addressQuery(customer));url.searchParams.set("apiKey",config.apiKey!);url.searchParams.set("format","json");url.searchParams.set("limit","3");}
    else {url.searchParams.set("q",addressQuery(customer));url.searchParams.set("format","jsonv2");url.searchParams.set("addressdetails","1");url.searchParams.set("limit","3");}
    const response=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(12000),headers:{"User-Agent":"SuperGate/1.0 (+https://superboard-cyan.vercel.app)","Accept":"application/json","Accept-Language":"en"}});
    if(!response.ok)throw Error("Provider unavailable");
    const result=await response.json();
    const matches=config.provider==="geoapify"?result.results:result;
    if(!Array.isArray(matches))throw Error("Invalid provider response");
    const first=matches[0];
    if(!first){await db.geocodeCache.update({where:{id:hash},data:{status:"not_found",updatedAt:new Date()}});return NextResponse.json({status:"not_found"});}
    const lat=Number(first.lat),lng=Number(first.lon);
    if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)throw Error("Invalid coordinates");
    const address=config.provider==="geoapify"?first:first.address || {};
    const precision=String(first.result_type || first.addresstype || first.type || "approximate");
    const confidence=Number(first.rank?.confidence ?? 0);
    const ambiguous=matches.length>1 || (config.provider==="geoapify" && confidence<.85);
    await db.geocodeCache.update({where:{id:hash},data:{status:ambiguous?"ambiguous":"matched",latitude:lat,longitude:lng,precision,displayName:first.formatted || first.display_name || null,state:address.state || null,district:address.state_district || address.county || null,village:address.village || address.hamlet || (precision === "village" ? address.city : null) || address.suburb || null,updatedAt:new Date()}});
    return NextResponse.json({status:ambiguous?"ambiguous":"matched"});
  } catch {
    if(hash)await db.geocodeCache.update({where:{id:hash},data:{status:"error",updatedAt:new Date()}});
    return NextResponse.json({error:"Address lookup failed; the previous approximate location remains available."},{status:502});
  } finally { await db.setting.updateMany({where:{key,value:lease},data:{value:String(Date.now()+2000)}}); }
}
