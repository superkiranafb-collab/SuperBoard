import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',pending='33333333-3333-4333-8333-333333333333',entry='44444444-4444-4444-8444-444444444444',job='55555555-5555-4555-8555-555555555555';
try{
 await db.exec(`CREATE ROLE authenticated;CREATE ROLE anon;CREATE ROLE service_role;CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY);INSERT INTO auth.users VALUES('${owner}'),('${other}'),('${pending}');CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;GRANT USAGE ON SCHEMA auth TO authenticated;GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;CREATE TABLE public.profiles(id uuid PRIMARY KEY,approved boolean);INSERT INTO public.profiles VALUES('${owner}',true),('${other}',true),('${pending}',false);CREATE FUNCTION public.is_ledger_approved(uid uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM profiles WHERE id=uid AND approved) $$;CREATE TABLE public.entries(id uuid PRIMARY KEY,created_by uuid,type text);INSERT INTO entries VALUES('${entry}','${owner}','S');GRANT SELECT ON entries TO authenticated;`);
 await db.exec('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated');
 await db.exec(readFileSync('/home/user/golden-grain-ledger/drizzle/migrations/0004_collection_queue.sql','utf8'));
 const privileges=await db.query("SELECT has_table_privilege('authenticated','superboard_collection_queue','TRUNCATE') AS staff,has_table_privilege('anon','superboard_collection_queue','TRUNCATE') AS anonymous");assert.equal(privileges.rows[0].staff,false);assert.equal(privileges.rows[0].anonymous,false);
 const act=async(id,sql)=>{await db.exec(`SET ROLE authenticated;SELECT set_config('request.jwt.claim.sub','${id}',false)`);return db.exec(sql);};
 await act(owner,`INSERT INTO superboard_collection_queue(id,entry_id,amount,method) VALUES('${job}','${entry}',25,'Cash')`);
 await assert.rejects(act(owner,`UPDATE superboard_collection_queue SET amount=50 WHERE id='${job}'`));
 await assert.rejects(act(other,`INSERT INTO superboard_collection_queue(entry_id,amount,method) VALUES('${entry}',10,'Cash')`));
 await assert.rejects(act(pending,`INSERT INTO superboard_collection_queue(entry_id,amount,method) VALUES('${entry}',10,'Cash')`));
 assert.equal((await act(other,'SELECT * FROM superboard_collection_queue'))[0].rows.length,0);
 await act(other,`SELECT ack_superboard_collection('${job}')`);
 await db.exec('RESET ROLE');assert.equal((await db.query('SELECT acknowledged_at FROM superboard_collection_queue')).rows[0].acknowledged_at,null);
 await act(owner,`SELECT ack_superboard_collection('${job}')`);
 await db.exec('RESET ROLE');assert((await db.query('SELECT acknowledged_at FROM superboard_collection_queue')).rows[0].acknowledged_at);
 console.log('PASS collection queue RLS: own-only insert/read/ack, pending user denied, cross-owner insert denied, amount immutable');
}finally{await db.close();}
