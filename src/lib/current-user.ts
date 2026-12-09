import {db} from '@/lib/db';
import type {SessionUser} from '@/lib/auth';
import {ROLES} from '@/lib/permissions';

/** Signed cookies identify the account; current DB state decides access. */
export async function resolveCurrentUser(identity: {id: string} | null): Promise<SessionUser | null> {
  if (!identity || typeof identity.id !== 'string' || !identity.id) return null;
  const user=await db.user.findUnique({where:{id:identity.id},select:{id:true,email:true,name:true,avatar:true,role:true,active:true}});
  if (!user?.active || !(ROLES as readonly string[]).includes(user.role)) return null;
  return {id:user.id,email:user.email,name:user.name,avatar:user.avatar,role:user.role};
}
