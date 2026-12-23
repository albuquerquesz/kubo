import type { Metadata } from "next";

import { blogCanonical, type BlogPost } from "@/lib/blog";
import { socialImage, socialMetadata } from "@/lib/social-image";

export function blogPostMetadata(post: BlogPost): Metadata {
  const url = blogCanonical(post.slug, post.lang);
  return {
    title: `${post.title} - kubojs`,
    description: post.description,
    alternates: {
      canonical: url,
      languages: {
        "pt-BR": blogCanonical(post.slug, "pt"),
        en: blogCanonical(post.slug, "en"),
        "x-default": blogCanonical(post.slug, "pt"),
      },
    },
    openGraph: {
      title: post.title,
      description: post.description,
      url,
      type: "article",
      publishedTime: post.publishedOn,
      locale: post.lang === "en" ? "en_US" : "pt_BR",
      images: [socialImage],
    },
    twitter: socialMetadata(post.title, post.description),
  };
}
