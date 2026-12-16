import { jwtVerify } from "jose";
import { type NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE } from "@/lib/admin-session";

async function hasValidSession(token: string | undefined): Promise<boolean> {
  const secret = process.env.JWT_SECRET;
  if (!token || !secret) return false;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), { algorithms: ["HS256"] });
    return payload.role === "admin";
  } catch {
    return false;
  }
}

function bearer(request: NextRequest): string | undefined {
  const header = request.headers.get("authorization");
  return header?.startsWith("Bearer ") ? header.slice(7) : undefined;
}

/**
 * Admin protection (Next.js 16 renamed middleware.ts to proxy.ts):
 * - /admin pages without a valid session redirect to the login page.
 * - /api/admin routes without a valid session (cookie or Bearer) get a 401.
 * Every admin route handler checks the session again, plus the CSRF header.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get(ADMIN_COOKIE)?.value;

  if (pathname.startsWith("/api/admin")) {
    if (await hasValidSession(bearer(request) ?? token)) return NextResponse.next();
    return NextResponse.json(
      { statusCode: 401, error: "Unauthorized", message: "Unauthorized", path: pathname, timestamp: new Date().toISOString() },
      { status: 401 },
    );
  }

  const signedIn = await hasValidSession(token);
  const onLogin = pathname === "/admin/login";

  if (!signedIn && !onLogin) {
    const url = new URL("/admin/login", request.url);
    url.searchParams.set("next", `${pathname}${search}`);
    const response = NextResponse.redirect(url);
    if (token) response.cookies.delete(ADMIN_COOKIE);
    return response;
  }
  if (signedIn && onLogin) {
    return NextResponse.redirect(new URL("/admin", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin", "/admin/:path*", "/api/admin/:path*"],
};
