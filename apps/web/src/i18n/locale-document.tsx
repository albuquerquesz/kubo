"use client";

import { RootProvider } from "fumadocs-ui/provider/next";
import { useSelectedLayoutSegments } from "next/navigation";
import { createContext, useContext, type ReactNode } from "react";

import { defaultLocale, type Locale } from "./config";
import type { Dictionary } from "./dictionaries/en-US";
import { getDictionary } from "./get-dictionary";
import { localeFromSegments } from "./resolve-locale";

const LocaleContext = createContext<Locale>(defaultLocale);

/**
 * `<html>` and providers in the language of the current route. It reads the route
 * segments, never cookies or headers, so every page stays statically rendered.
 */
export function LocaleDocument({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const locale = localeFromSegments(useSelectedLayoutSegments());

  return (
    <html
      lang={locale}
      className={className}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <body>
        <RootProvider
          search={{
            options: {
              type: "static",
            },
          }}
          i18n={{
            locale,
            translations: getDictionary(locale).fumadocs,
          }}
          // Site is forced dark via <html className="dark">. Disabling next-themes
          // avoids its client-side <script> injection, which React 19 warns about
          // ("Encountered a script tag while rendering React component").
          theme={{
            enabled: false,
          }}
        >
          <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>
        </RootProvider>
      </body>
    </html>
  );
}

export function useDictionary(): Dictionary {
  return getDictionary(useContext(LocaleContext));
}
