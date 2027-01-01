import { NextResponse, type NextRequest } from "next/server";

import { englishHomePath, isLocale, localeCookieMaxAge, localeCookieName } from "@/i18n/config";
import { localeFromAcceptLanguage, resolveLocale } from "@/i18n/resolve-locale";

/**
 * Picks the language of the home. Each language is its own static page, and the proxy runs
 * before the CDN cache, so the cached copies never mix. No other page goes through here.
 */
export function proxy(request: NextRequest) {
  const url = request.nextUrl.clone();

  // The English home has no public address of its own.
  if (url.pathname === englishHomePath) {
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  const cookie = request.cookies.get(localeCookieName)?.value;
  const acceptLanguage = request.headers.get("accept-language");
  const locale = resolveLocale({ cookie, acceptLanguage });

  url.pathname = englishHomePath;
  const response = locale === "en-US" ? NextResponse.rewrite(url) : NextResponse.next();

  // Remember only a language the browser asked for, never the fallback.
  if (!isLocale(cookie) && localeFromAcceptLanguage(acceptLanguage)) {
    response.cookies.set(localeCookieName, locale, {
      path: "/",
      maxAge: localeCookieMaxAge,
      sameSite: "lax",
    });
  }

  return response;
}

export const config = {
  matcher: ["/", "/en"],
};
