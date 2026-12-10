import { NextResponse, type NextRequest } from "next/server";
import { newVisitorCookie, readVisitorCookie, VISITOR_COOKIE, visitorCookieOptions } from "@/lib/visitor-cookie";

// Gives every browser an anonymous, signed visitor cookie, one world per visitor.
// No sign-in: the agents are scripted, so there is no spend to protect.
export function proxy(request: NextRequest) {
  if (readVisitorCookie(request.cookies.get(VISITOR_COOKIE)?.value)) return NextResponse.next();

  // First visit (or a bad cookie): set it on the request too, so this very render
  // already sees the visitor, and on the response for the browser to keep.
  const { value } = newVisitorCookie();
  request.cookies.set(VISITOR_COOKIE, value);
  const response = NextResponse.next({ request: { headers: request.headers } });
  response.cookies.set(VISITOR_COOKIE, value, visitorCookieOptions);
  return response;
}

export const config = {
  // Not the cron route: Vercel's cron has no use for a visitor.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/cron).*)"],
};
