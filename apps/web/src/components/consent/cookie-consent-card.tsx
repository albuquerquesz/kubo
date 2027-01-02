"use client";

import { Cookie } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { useDictionary } from "@/i18n/locale-document";
import { openConsentPreferences, writeConsent } from "@/lib/consent";

import { useConsentCardVisible } from "./use-analytics-consent";

/**
 * Asks once for analytics consent. Himetrica and PostHog stay off until the visitor accepts; the
 * anonymous page view count (`lib/page-views.ts`) needs no consent and stops when they decline.
 */
export function CookieConsentCard() {
  const { cookies } = useDictionary();
  const visible = useConsentCardVisible();
  if (!visible) return null;

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby="cookie-consent-title"
      aria-describedby="cookie-consent-description"
      className="fixed inset-x-4 bottom-4 z-50 rounded-xl border border-border bg-fd-background p-4 shadow-lg sm:inset-x-auto sm:left-4 sm:max-w-sm"
    >
      <div className="flex items-center gap-2">
        <Cookie className="size-4 shrink-0 text-primary" aria-hidden />
        <h2 id="cookie-consent-title" className="font-semibold text-sm">
          {cookies.title}
        </h2>
      </div>
      <p
        id="cookie-consent-description"
        className="mt-2 text-muted-foreground text-xs leading-relaxed"
      >
        {cookies.description}{" "}
        <Link href="/docs/privacy" className="text-foreground underline underline-offset-2">
          {cookies.learnMore}
        </Link>
      </p>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={() => writeConsent("denied")}>
          {cookies.decline}
        </Button>
        <Button variant="cta" size="sm" onClick={() => writeConsent("granted")}>
          {cookies.accept}
        </Button>
      </div>
    </section>
  );
}

/** Footer link that reopens the card so the visitor can change the answer. */
export function CookiePreferencesButton({ className }: { className?: string }) {
  const { cookies } = useDictionary();

  return (
    <button type="button" className={className} onClick={openConsentPreferences}>
      {cookies.preferences}
    </button>
  );
}
