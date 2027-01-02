"use client";

import { useSyncExternalStore } from "react";

import {
  readConsent,
  shouldAskConsent,
  subscribeConsent,
  type AnalyticsConsent,
} from "@/lib/consent";

/** Current consent; `undefined` during SSR / first render, so nothing flashes before hydration. */
export function useAnalyticsConsent(): AnalyticsConsent | null | undefined {
  return useSyncExternalStore(subscribeConsent, readConsent, () => undefined);
}

/** Whether the cookie card is on screen: no answer yet, or reopened from the footer. */
export function useConsentCardVisible(): boolean {
  return useSyncExternalStore(subscribeConsent, shouldAskConsent, () => false);
}
