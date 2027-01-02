import { HimetricaClient } from "@himetrica/tracker-js";

import { env } from "@/env/client";
import { hasAnalyticsConsent } from "@/lib/consent";
import { gateTracker } from "@/lib/tracker-gate";

type HimetricaClientFactory = (apiKey: string) => HimetricaClient;

const HIMETRICA_URL = "https://app.himetrica.com";

/** The SDK cannot stop measuring vitals, so a client created after a new acceptance reuses them. */
let vitalsStarted = false;

const createClient: HimetricaClientFactory = (apiKey) => {
  gateTracker(HIMETRICA_URL);
  const trackVitals = !vitalsStarted;
  vitalsStarted = true;
  return new HimetricaClient({ apiKey, apiUrl: HIMETRICA_URL, autoTrackErrors: true, trackVitals });
};

/**
 * One client per page, created outside React render. The SDK's own provider builds its
 * client during render; when React discards that render, the client left in context is
 * disabled (the SDK allows a single initialized client per window) and drops errors.
 */
export function createHimetricaClientGetter(
  apiKey: string | undefined,
  create: HimetricaClientFactory = createClient,
  canTrack: () => boolean = hasAnalyticsConsent,
): () => HimetricaClient | null {
  let client: HimetricaClient | null = null;

  return () => {
    // Nothing is created (and nothing is sent) until the visitor accepts analytics.
    if (typeof window === "undefined" || !apiKey) return null;
    if (!canTrack()) {
      client?.destroy();
      client = null;
      return null;
    }
    client ??= create(apiKey);
    return client;
  };
}

export const getHimetricaClient = createHimetricaClientGetter(env.NEXT_PUBLIC_HIMETRICA_API_KEY);
