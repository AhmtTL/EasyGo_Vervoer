import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Oturum çerezi olmayan istek panel çizilmeden girişe yönlenir. Bu yalnız ilk süzgeçtir:
 * çerezin geçerliliği ve rol, her sayfada ve uçta sunucuda ayrıca denetlenir.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (/^\/admin\/(login|invitation)(\/|$)/.test(pathname) || getSessionCookie(request)) return NextResponse.next();
  return NextResponse.redirect(new URL(pathname.startsWith("/mijn") ? "/inloggen/uitgelogd" : "/admin/login", request.url));
}

export const config = { matcher: ["/admin", "/admin/:path*", "/mijn", "/mijn/:path*"] };
