import { hasAnalyticsConsent } from "@/lib/consent";

const trackerOrigins = new Set<string>();

function isBlocked(target: RequestInfo | URL): boolean {
  const address = target instanceof Request ? target.url : String(target);
  const isTracker = [...trackerOrigins].some((origin) => address.startsWith(`${origin}/`));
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
 */
export function gateTracker(url: string): void {
  if (trackerOrigins.size === 0) installGate();
  trackerOrigins.add(new URL(url).origin);
}
