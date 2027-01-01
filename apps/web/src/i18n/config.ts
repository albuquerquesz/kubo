export const locales = ["pt-BR", "en-US"] as const;

export type Locale = (typeof locales)[number];

/** Also the language of every route without a translation. */
export const defaultLocale: Locale = "pt-BR";

export const localeCookieName = "kubo-locale";

export const localeCookieMaxAge = 60 * 60 * 24;

/** Static English home. Internal: the proxy serves it at `/`. */
export const englishHomePath = "/en";

export function isLocale(value: string | undefined | null): value is Locale {
  return locales.some((locale) => locale === value);
}
