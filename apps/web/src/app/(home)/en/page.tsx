export const dynamic = "force-static";

import type { Metadata } from "next";

import { siteMetadata } from "@/i18n/site-metadata";

import HomePage from "../_components/home-page";

/** English home, served at `/` by `src/proxy.ts`. */
export const metadata: Metadata = {
  ...siteMetadata("en-US"),
  alternates: { canonical: "/" },
};

export default function EnglishHomePage() {
  return <HomePage locale="en-US" />;
}
