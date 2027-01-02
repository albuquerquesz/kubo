import type { PostHog, PostHogConfig } from "posthog-js";

import { hasAnalyticsConsent, subscribeConsent } from "@/lib/consent";

/** Tags every kubojs.dev event; the PostHog project is shared with breakbot (`app: "breakbot"`). */
export const BUILDER_REPLAY_APP = "kubojs-web";

export const DEFAULT_POSTHOG_HOST = "https://us.i.posthog.com";

const POSTHOG_CLOUD = /^https:\/\/(?:app|(us|eu)(?:-assets)?)(?:\.i)?\.posthog\.com(?:\/|$)/;

/** Every address PostHog talks to: on its cloud, settings and scripts come from a second host. */
export function postHogUrls(host = DEFAULT_POSTHOG_HOST): string[] {
  const cloud = POSTHOG_CLOUD.exec(host);
  if (!cloud) return [host];
  const region = cloud[1] ?? "us";
  return [`https://${region}.i.posthog.com`, `https://${region}-assets.i.posthog.com`];
}

/**
 * Runs `load` once and starts the result only if the visitor still accepts when it arrives. After a
 * refusal in the meantime nothing starts, and a new acceptance loads again.
 */
export function createConsentedLoader<Client>(
  load: () => Promise<(() => Client) | null>,
): () => Promise<Client | null> {
  let loading: Promise<Client | null> | null = null;

  return () => {
    loading ??= load().then((start) => {
      if (start && hasAnalyticsConsent()) return start();
      loading = null;
      return null;
    });
    return loading;
  };
}

/**
 * PostHog setup for the stack builder: session replay only, no click autocapture, inputs masked
 * (the auth modal email never reaches a recording), Do Not Track respected, no cookies.
 */
export function builderReplayConfig(host: string | undefined): Partial<PostHogConfig> {
  return {
    api_host: host ?? DEFAULT_POSTHOG_HOST,
    autocapture: false,
    capture_pageview: "history_change",
    capture_pageleave: true,
    capture_exceptions: false,
    capture_performance: false,
    capture_heatmaps: false,
    capture_dead_clicks: false,
    rageclick: false,
    disable_surveys: true,
    disable_web_experiments: true,
    respect_dnt: true,
    persistence: "localStorage",
    person_profiles: "identified_only",
    // Recording starts explicitly while the builder is mounted (see useBuilderSessionReplay).
    disable_session_recording: true,
    session_recording: {
      maskAllInputs: true,
      maskTextSelector: "[data-replay-mask]",
    },
  };
}

/**
 * Turns PostHog off when the visitor refuses, on any page: once loaded by the builder it keeps
 * sending page views after the builder is closed. Opting out first drops what stopping would flush.
 */
export function stopWithoutConsent(
  posthog: Pick<PostHog, "opt_out_capturing" | "stopSessionRecording">,
): void {
  const stop = () => {
    if (hasAnalyticsConsent()) return;
    posthog.opt_out_capturing();
    posthog.stopSessionRecording();
  };
  subscribeConsent(stop);
  stop();
}
