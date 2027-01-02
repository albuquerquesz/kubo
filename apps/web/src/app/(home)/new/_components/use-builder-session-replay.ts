"use client";

import { useEffect } from "react";

import { useAnalyticsConsent } from "@/components/consent/use-analytics-consent";
import { env } from "@/env/client";
import {
  BUILDER_REPLAY_APP,
  builderReplayConfig,
  createConsentedLoader,
  postHogUrls,
  stopWithoutConsent,
} from "@/lib/builder-replay";
import { gateTracker } from "@/lib/tracker-gate";

/** Loads and initializes posthog-js once, only when the builder is opened. */
const loadPostHog = createConsentedLoader(async () => {
  const key = env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key) return null;
  postHogUrls(env.NEXT_PUBLIC_POSTHOG_HOST).forEach(gateTracker);

  const { default: posthog } = await import("posthog-js");
  return () => {
    posthog.init(key, builderReplayConfig(env.NEXT_PUBLIC_POSTHOG_HOST));
    posthog.register({ app: BUILDER_REPLAY_APP });
    stopWithoutConsent(posthog);
    return posthog;
  };
});

/**
 * Records the session while the stack builder (/new, /new/preview) is on screen, and only after
 * the visitor accepted analytics in the cookie card. Refusing later stops capture right away.
 */
export function useBuilderSessionReplay(): void {
  const consent = useAnalyticsConsent();

  useEffect(() => {
    if (consent !== "granted") return;
    let active = true;
    const loading = loadPostHog();
    void loading.then((posthog) => {
      if (!active || !posthog) return;
      if (posthog.has_opted_out_capturing()) posthog.opt_in_capturing();
      posthog.startSessionRecording();
    });
    return () => {
      active = false;
      void loading.then((posthog) => posthog?.stopSessionRecording());
    };
  }, [consent]);
}
