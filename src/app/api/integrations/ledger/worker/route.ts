import {timingSafeEqual} from 'node:crypto';
import {NextResponse} from 'next/server';
import {runDeliveryWorker,supabaseQueueSource} from '@/lib/ledger-sync/worker';
import {BridgeError} from '@/lib/ledger-sync/auth';
export const dynamic='force-dynamic';
export const maxDuration=300;
export async function GET(req:Request){
 const secret=process.env.CRON_SECRET||process.env.LEDGER_WORKER_SECRET;
 if(!secret||secret.length<32)return NextResponse.json({error:'Worker secret not configured'},{status:503});
 const expected=Buffer.from('Bearer '+secret),actual=Buffer.from(req.headers.get('authorization')||'');
 if(expected.length!==actual.length||!timingSafeEqual(expected,actual))return NextResponse.json({error:'Unauthorized'},{status:401});
 try{return NextResponse.json(await runDeliveryWorker(supabaseQueueSource()),{headers:{'Cache-Control':'no-store'}});}catch(e){return NextResponse.json({error:e instanceof BridgeError?e.message:'Worker failed'},{status:e instanceof BridgeError?e.status:500});}
}
