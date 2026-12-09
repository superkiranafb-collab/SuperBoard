import {getSession} from '@/lib/auth';
import {db} from '@/lib/db';
import {redirect} from 'next/navigation';
// Re-read active/role from the database: never trust a stale role cookie.
export async function goldenGrainAccess(){
 const session=await getSession();if(!session)redirect('/login');
 const user=await db.user.findUnique({where:{id:session.id},select:{id:true,name:true,email:true,role:true,active:true}});
 if(!user?.active)redirect('/login');
 if(!['Admin','Manager','Accounts'].includes(user.role))redirect('/dashboard');
 return user;
}
