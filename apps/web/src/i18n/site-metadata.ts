import type { Metadata } from "next";

import { socialImage, socialMetadata } from "@/lib/social-image";

import type { Locale } from "./config";
import { getDictionary } from "./get-dictionary";

/** Site metadata that depends on the language. */
export function siteMetadata(locale: Locale): Metadata {
  const { meta } = getDictionary(locale);

  return {
    title: meta.title,
    description: meta.description,
    keywords: meta.keywords,
    authors: [{ name: meta.authors }],
    openGraph: {
      title: meta.title,
      description: meta.description,
      url: "https://kubojs.dev",
      siteName: "kubojs",
      images: [{ ...socialImage, alt: meta.ogAlt }],
      locale: meta.openGraphLocale,
      type: "website",
    },
    twitter: socialMetadata(meta.title, meta.description),
    category: meta.category,
  };
}
