import { describe, expect, test } from "bun:test";

import { getBlogPost } from "../src/lib/blog";
import { blogPostMetadata } from "../src/lib/blog-meta";
import { socialImage } from "../src/lib/social-image";

describe("blog share metadata", () => {
  test.each(["pt", "en"] as const)("uses the post title and the site image (%s)", (lang) => {
    const post = getBlogPost("como-criar-um-projeto-typescript", lang);
    if (!post) throw new Error("missing reference post");
    const metadata = blogPostMetadata(post);

    expect(metadata.openGraph?.images).toEqual([socialImage]);
    expect(metadata.twitter?.title).toBe(post.title);
    expect(metadata.twitter?.description).toBe(post.description);
  });
});
