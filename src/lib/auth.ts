import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { resolveCurrentUser } from "@/lib/current-user";

export const COOKIE_NAME = "tajnova_token";

function secret() {
  return new TextEncoder().encode(
    process.env.JWT_SECRET || "tajnova-dev-secret-change-in-production-2026"
  );
}

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  avatar?: string | null;
  role: string;
};

export async function signToken(payload: SessionUser) {
  return await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret());
}

export async function verifyToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    if (typeof payload.id !== "string" || !payload.id) return null;
    return payload as unknown as SessionUser;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  const identity = await verifyToken(token);
  return resolveCurrentUser(identity);
}
