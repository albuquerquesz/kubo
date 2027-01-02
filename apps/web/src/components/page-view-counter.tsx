"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { env } from "@/env/client";
import { createPageViewCounter } from "@/lib/page-views";

const countPageView = createPageViewCounter(`${env.NEXT_PUBLIC_CONVEX_SITE_URL}/page-views`);

/** Counts the first page and every client-side navigation, without cookies or identifiers. */
export function PageViewCounter() {
  const pathname = usePathname();

  useEffect(() => {
    countPageView();
  }, [pathname]);

  return null;
}
