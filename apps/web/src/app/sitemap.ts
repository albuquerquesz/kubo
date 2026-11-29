export const dynamic = "force-static";

import type { MetadataRoute } from "next";

import { blogCanonical, listBlogPosts } from "@/lib/blog";
import { source } from "@/lib/source";

export default function sitemap(): MetadataRoute.Sitemap {
  const posts = listBlogPosts("pt");
  const newest = posts.reduce((latest, post) => {
    return post.publishedOn > latest ? post.publishedOn : latest;
  }, "2026-11-27");

  return [
    {
      url: "https://kubojs.dev/",
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: "https://kubojs.dev/new",
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: "https://kubojs.dev/updates/newsletter",
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: "https://kubojs.dev/blog",
      lastModified: new Date(newest),
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: "https://kubojs.dev/llms.txt",
      lastModified: new Date(newest),
      changeFrequency: "weekly",
      priority: 0.4,
    },
    ...posts.flatMap((post) => {
      const lastModified = new Date(post.publishedOn);
      return [
        {
          url: blogCanonical(post.slug, "pt" as const),
          lastModified,
          changeFrequency: "monthly" as const,
          priority: 0.6,
        },
        {
          url: blogCanonical(post.slug, "en" as const),
          lastModified,
          changeFrequency: "monthly" as const,
          priority: 0.5,
        },
      ];
    }),
    ...source.getPages().map((page) => ({
      url: new URL(page.url, "https://kubojs.dev").toString(),
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: page.url === "/docs" ? 0.5 : 0.4,
    })),
  ];
}
