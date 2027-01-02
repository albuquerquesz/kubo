"use client";

import { useEffect } from "react";

import { useAnalyticsConsent } from "@/components/consent/use-analytics-consent";
import { getHimetricaClient } from "@/lib/himetrica";

export function KuboHimetricaProvider({ children }: { children: React.ReactNode }) {
  const consent = useAnalyticsConsent();
  useEffect(() => {
    // Starts once the visitor accepts and shuts down as soon as they refuse.
    getHimetricaClient();
  }, [consent]);

  return children;
}
