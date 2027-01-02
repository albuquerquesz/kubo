import { hasAnalyticsConsent } from "@/lib/consent";

/** Address prefixes, always ending in `/` so a lookalike host never matches. */
const trackerPrefixes = new Set<string>();

function isBlocked(target: RequestInfo | URL): boolean {
  const address = target instanceof Request ? target.url : String(target);
  const isTracker = [...trackerPrefixes].some((prefix) => address.startsWith(prefix));
  return isTracker && !hasAnalyticsConsent();
}

function installGate(): void {
  const { fetch } = window;
  const sendBeacon = navigator.sendBeacon.bind(navigator);

  window.fetch = Object.assign((input: RequestInfo | URL, init?: RequestInit) => {
    return isBlocked(input) ? Promise.resolve(Response.error()) : fetch(input, init);
  }, fetch);
  // `true` means "queued", so the tracker does not retry another way.
  navigator.sendBeacon = (url, data) => isBlocked(url) || sendBeacon(url, data);
}

/**
 * Drops every request to a tracker while there is no consent. The trackers keep timers, queues and
 * page-exit listeners that their own "stop" methods flush or leave running, so a refusal is only
 * immediate if the request itself is stopped. Call it before the tracker's code is loaded.
 *
 * A tracker proxied by the site itself is blocked only under its own path. At the root there is no
 * way to tell it from login or the page view count, so it relies on its own "stop" methods.
 */
export function gateTracker(url: string): void {
  const { origin, pathname } = new URL(url);
  const prefix = `${origin}${pathname.replace(/\/*$/, "/")}`;
  if (prefix === `${window.location.origin}/`) return;

  if (trackerPrefixes.size === 0) installGate();
  trackerPrefixes.add(prefix);
}
