import {PGlite} from '@electric-sql/pglite';import fs from 'node:fs';import assert from 'node:assert/strict';
const db=new PGlite();const root='/home/user/golden-grain-ledger/drizzle/migrations/';
try{
await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb);CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;GRANT USAGE ON SCHEMA auth TO authenticated;GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;`);
for(const name of ['0000_entries_profiles_roles.sql','0001_profiles_email.sql','0002_require_admin_approval.sql','0003_superboard_bridge.sql']){let sql=fs.readFileSync(root+name,'utf8').replace('ALTER PUBLICATION supabase_realtime ADD TABLE public.entries;','');await db.exec(sql);if(name==='0001_profiles_email.sql')await db.exec("INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES('31669298-254b-493b-9e99-0cdb46d431ca','admin@test.invalid','{}');");}
const admin='31669298-254b-493b-9e99-0cdb46d431ca',staff='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
await db.exec(`INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES('${staff}','staff@test.invalid','{}'),('${other}','other@test.invalid','{}');SELECT set_config('request.jwt.claim.sub','${admin}',false);UPDATE public.profiles SET approved=true;`);
await db.exec(`INSERT INTO public.entries(id,entry_date,type,item,category,qty,unit,rate,amount,party,created_by) VALUES('33333333-3333-4333-8333-333333333333','2026-01-01','S','Atta','Atta',1,'pkt',10,10,'A','${staff}'),('44444444-4444-4444-8444-444444444444','2026-01-01','S','Atta','Atta',1,'pkt',10,10,'B','${other}');SET ROLE authenticated;SELECT set_config('request.jwt.claim.sub','${staff}',false);`);
assert.equal((await db.query('select * from public.entries')).rows.length,1);assert.equal((await db.query('select * from public.superboard_outbox')).rows.length,1);
await assert.rejects(db.exec(`UPDATE public.profiles SET approved=false WHERE id='${staff}';`),/administrator/);
await assert.rejects(db.exec(`UPDATE public.entries SET created_by='${other}' WHERE created_by='${staff}';`));
await db.exec(`UPDATE public.entries SET amount=11 WHERE created_by='${staff}';`);const jobs=(await db.query('select revision from public.superboard_outbox order by revision')).rows;assert.deepEqual(jobs.map(j=>Number(j.revision)),[1,2]);
await db.exec(`DELETE FROM public.entries WHERE created_by='${staff}';`);assert.equal((await db.query('select operation from public.superboard_outbox order by revision desc limit 1')).rows[0].operation,'delete');
await db.exec(`SELECT public.ack_superboard_job(id) FROM public.superboard_outbox;`);assert.equal((await db.query('select * from public.superboard_outbox where acknowledged_at is null')).rows.length,0);
console.log('PASS: all four SQL migrations, own-entry RLS, approval guard, immutable creator, durable create/update/delete capture, acknowledgements');
}finally{await db.close();}
