import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { updateMyProfile } from "@/lib/actions";
import { PageHeader, Card, Field, inputClass, btnPrimary } from "@/components/ui";
import ImageField from "@/components/ImageField";
export const dynamic = "force-dynamic";
export default async function ProfilePage() {
 const session=await getSession();if(!session)redirect("/login");const user=await db.user.findUnique({where:{id:session.id}});if(!user)redirect("/login");
 return <div><PageHeader eyebrow="SuperGate account" title="My profile" subtitle="Your personal details and profile photo"/><Card className="max-w-2xl p-6"><form action={updateMyProfile} className="space-y-5"><ImageField scope="user" name="avatar" initialValue={user.avatar} label="Profile photo"/><Field label="Full name"><input name="name" required defaultValue={user.name} className={inputClass}/></Field><Field label="Email"><input readOnly value={user.email} className={inputClass}/></Field><p className="text-xs text-ink-500">Role: {user.role}</p><button type="submit" className={btnPrimary}>Save profile</button></form></Card></div>;
}
