import { defaultLocale, isLocale, type Locale } from "./config";

const LANGUAGE_TAG = /^[a-z]{2,8}(-[a-z0-9]{1,8})*$/i;

const ENGLISH_ROUTE = /^(en|blog\/[^/]+\/en)$/;

/**
 * Any `pt` tag → pt-BR; any other language → en-US.
 * Without a usable language (missing, empty or `*`, as crawlers send) → null.
 */
export function localeFromAcceptLanguage(header: string | null | undefined): Locale | null {
  const tags = (header ?? "")
    .split(",")
    .map((part) => part.split(";")[0]?.trim() ?? "")
    .filter((tag) => LANGUAGE_TAG.test(tag));

  if (tags.length === 0) return null;
  return tags.some((tag) => /^pt(-|$)/i.test(tag)) ? "pt-BR" : "en-US";
}

/** The remembered cookie wins, then the browser language, then the default. */
export function resolveLocale(options: {
  cookie?: string | null;
  acceptLanguage?: string | null;
}): Locale {
  if (isLocale(options.cookie)) return options.cookie;
  return localeFromAcceptLanguage(options.acceptLanguage) ?? defaultLocale;
}

/** Language of a rendered route, from the layout segments below the root layout. */
export function localeFromSegments(segments: readonly string[]): Locale {
  const route = segments.filter((segment) => !segment.startsWith("(")).join("/");
  return ENGLISH_ROUTE.test(route) ? "en-US" : defaultLocale;
}
