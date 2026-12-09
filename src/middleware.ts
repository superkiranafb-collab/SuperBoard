import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";

function secret() {
  return new TextEncoder().encode(
    process.env.JWT_SECRET || "tajnova-dev-secret-change-in-production-2026"
  );
}

function redirectTo(req: NextRequest, path: string, deleteSessionCookie = false) {
  const url = req.nextUrl.clone();
  url.pathname = path;
  url.search = "";
  const res = NextResponse.redirect(url);
  if (deleteSessionCookie) res.cookies.delete("tajnova_token");
  return res;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get("tajnova_token")?.value;
  const isLogin = pathname === "/login";
  const isApiAuth = pathname.startsWith("/api/auth");

  if (isApiAuth || pathname.startsWith("/api/integrations/ledger/")) return NextResponse.next();

  if (token) {
    try {
      await jwtVerify(token, secret());
      // A signed token may belong to a disabled/deleted account.
      // Let login render; server-side getSession rechecks account state.
      return NextResponse.next();
    } catch {
      // invalid token — send to login and drop the cookie
      if (!isLogin) return redirectTo(req, "/login", true);
      return NextResponse.next();
    }
  }

  if (!token && !isLogin) return redirectTo(req, "/login");

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
