import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BlogArticle } from "@/components/blog/blog-article";
import { getBlogPost, listBlogSlugs } from "@/lib/blog";
import { blogPostMetadata } from "@/lib/blog-meta";

export function generateStaticParams() {
  return listBlogSlugs()
    .filter((slug) => getBlogPost(slug, "en"))
    .map((slug) => ({ slug }));
}

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await props.params;
  const post = getBlogPost(slug, "en");
  if (!post) return {};
  return blogPostMetadata(post);
}

export default async function EnglishBlogPostPage(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params;
  const post = getBlogPost(slug, "en");
  if (!post) notFound();
  return <BlogArticle post={post} />;
}
