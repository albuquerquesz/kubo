import {
  normalizePagePath,
  SITE_HOST,
  sourceFromReferrer,
} from "@kubojs/backend/shared/page-views";

import { readConsent } from "@/lib/consent";

declare global {
  interface Navigator {
    readonly globalPrivacyControl?: boolean;
  }
}

/** Crawlers that run JavaScript. `[^u]` spares Cubot, a phone brand. */
const BOT_USER_AGENT = /(?:^|[^u])bot|crawl|spider|headless|lighthouse/i;

/** Only the real site, and never for bots or people who asked not to be counted. */
function canCount(): boolean {
  return (
    window.location.hostname === SITE_HOST &&
    navigator.doNotTrack !== "1" &&
    !navigator.globalPrivacyControl &&
    !navigator.webdriver &&
    !BOT_USER_AGENT.test(navigator.userAgent) &&
    readConsent() !== "denied"
  );
}

/** The browser repeats the first referrer on a reload or when going back; neither is a new visit. */
function isRepeatedLoad(): boolean {
  return performance
    .getEntriesByType("navigation")
    .some((entry) => "type" in entry && (entry.type === "reload" || entry.type === "back_forward"));
}

function firstSource(): string {
  return isRepeatedLoad() ? "internal" : sourceFromReferrer(document.referrer);
}

/**
 * Anonymous page view counter. Call it after every navigation: the first page uses the referrer,
 * the next ones are internal. The last path lives in memory only; nothing is stored in the browser.
 */
export function createPageViewCounter(endpoint: string): () => void {
  let lastPathname: string | null = null;

  return function count() {
    // Background tabs and prerendered pages wait until somebody sees them.
    if (document.visibilityState !== "visible") {
      document.addEventListener("visibilitychange", count, { once: true });
      return;
    }

    const { pathname } = window.location;
    if (pathname === lastPathname) return;

    const source = lastPathname === null ? firstSource() : "internal";
    lastPathname = pathname;

    const path = normalizePagePath(pathname);
    if (!path || !canCount()) return;

    // A text body needs no CORS preflight. Cookies and the page address stay out of the request.
    fetch(endpoint, {
      method: "POST",
      body: JSON.stringify({ path, source }),
      keepalive: true,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      priority: "low",
    }).catch(() => {});
  };
}
