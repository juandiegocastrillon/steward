import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, ADMIN_COOKIE, checkCode, codeCookieOptions, hashCode } from "@/lib/access";
import { auth } from "@/lib/auth/server";

// Signed-out visitors go to /auth/sign-in from every page. API routes are left
// to their own guards, so they answer 401/403 as JSON instead of redirecting.
const requireSignIn = auth.middleware({ loginUrl: "/auth/sign-in" });

export async function proxy(request: NextRequest) {
  const url = request.nextUrl;

  // `?code=` / `?admin=` from the emailed link: set the cookie if the code is
  // right, then redirect to the same URL without it. A wrong code is dropped quietly.
  if (url.searchParams.has("code") || url.searchParams.has("admin")) {
    const clean = url.clone();
    clean.searchParams.delete("code");
    clean.searchParams.delete("admin");
    const response = NextResponse.redirect(clean);
    const code = url.searchParams.get("code");
    const admin = url.searchParams.get("admin");
    if (checkCode(code, "access")) {
      response.cookies.set(ACCESS_COOKIE, hashCode(process.env.ACCESS_CODE!), codeCookieOptions);
    }
    if (checkCode(admin, "admin")) {
      response.cookies.set(ADMIN_COOKIE, hashCode(process.env.ADMIN_CODE!), codeCookieOptions);
    }
    return response;
  }

  if (url.pathname.startsWith("/api/")) return NextResponse.next();
  return requireSignIn(request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
