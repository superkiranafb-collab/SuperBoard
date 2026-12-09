import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {db} from '../../src/lib/db';
import {resolveCurrentUser} from '../../src/lib/current-user';
import {canAccess} from '../../src/lib/permissions';
async function main(){
 assert(process.env.DATABASE_URL?.includes('127.0.0.1:5440'),'LOCAL ONLY');
 assert.equal(await resolveCurrentUser(null),null);
 assert.equal(await resolveCurrentUser({id:randomUUID()}),null);
 const user=await db.user.create({data:{email:randomUUID()+'@example.test',name:'Old identity',password:'not-a-login',role:'Admin'}});
 const signedIdentity={id:user.id};
 assert.equal((await resolveCurrentUser(signedIdentity))?.role,'Admin');
 await db.user.update({where:{id:user.id},data:{name:'Updated identity',role:'Sales'}});
 const demoted=await resolveCurrentUser(signedIdentity);assert.equal(demoted?.role,'Sales');assert.equal(demoted?.name,'Updated identity');assert.equal(canAccess(demoted?.role,'settings'),false);assert.equal(canAccess(demoted?.role,'finance'),false);
 await db.user.update({where:{id:user.id},data:{active:false}});assert.equal(await resolveCurrentUser(signedIdentity),null);
 await db.user.update({where:{id:user.id},data:{active:true,role:'Unrecognized'}});assert.equal(await resolveCurrentUser(signedIdentity),null);
 await db.user.delete({where:{id:user.id}});assert.equal(await resolveCurrentUser(signedIdentity),null);
 console.log('PASS current-user: missing identity/account rejected; current DB role/name replace stale identity; demotion loses settings/finance; inactive/unknown-role/deleted account rejected');
}
main().finally(()=>db.$disconnect()).catch(e=>{console.error(e);process.exit(1)});
