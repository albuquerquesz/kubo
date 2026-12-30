import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

import { parseBlogBlocks } from "../src/components/blog/blog-body";
import {
  blogPath,
  blogLangFromHeader,
  extractBlogFaq,
  formatBlogDate,
  getBlogPost,
  listBlogPosts,
  parseBlogSource,
} from "../src/lib/blog";

const source = `# Escolha de stack

Meta description (20 caracteres): Como escolher de propósito.

Slug: /article/escolha-de-stack-explicita
Data de publicação: 2026-11-27

## A seção

Um parágrafo com **negrito** e \`comando\`.

| Peça | Pergunta |
| --- | --- |
| Frontend | Como a pessoa usa? |

- primeiro item
`;

const webDir = path.join(import.meta.dir, "..");
const blogPosts = [...listBlogPosts("pt"), ...listBlogPosts("en")];

function filesIn(dir: string): string[] {
  return readdirSync(path.join(webDir, dir), { recursive: true, encoding: "utf8" });
}

const sitePaths = new Set([
  ...blogPosts.map((post) => blogPath(post.slug, post.lang)),
  ...filesIn("src/app")
    .filter((file) => /(^|\/)page\.tsx$/.test(file) && !file.includes("["))
    .map((file) => `/${file.replace(/\([^)]+\)\//g, "").replace(/\/?page\.tsx$/, "")}`),
  ...filesIn("content/docs")
    .filter((file) => file.endsWith(".mdx"))
    .map((file) => `/docs/${file.slice(0, -4)}`.replace(/\/index$/, "")),
]);

function brokenInternalLinks(markdown: string): string[] {
  return [...markdown.matchAll(/\]\(([^)\s]+)\)/g)]
    .map((match) => match[1] ?? "")
    .filter((href) => {
      const url = new URL(href, "https://kubojs.dev");
      if (url.hostname !== "kubojs.dev") return false;
      const pathname = url.pathname.replace(/(.)\/$/, "$1");
      return !sitePaths.has(pathname) && !existsSync(path.join(webDir, "public", pathname));
    });
}

describe("blog source", () => {
  test("reads title, description, date and body", () => {
    const post = parseBlogSource("escolha-de-stack-explicita.pt.md", source);
    expect(post.slug).toBe("escolha-de-stack-explicita");
    expect(post.lang).toBe("pt");
    expect(post.title).toBe("Escolha de stack");
    expect(post.description).toBe("Como escolher de propósito.");
    expect(post.publishedOn).toBe("2026-11-27");
    expect(post.body.startsWith("## A seção")).toBe(true);
  });

  test("formats the publication date", () => {
    expect(formatBlogDate("2026-11-27", "pt")).toBe("27 nov 2026");
    expect(blogLangFromHeader("en-US,en;q=0.8")).toBe("en");
    expect(blogLangFromHeader("pt-BR,pt;q=0.9")).toBe("pt");
    expect(formatBlogDate("2026-11-27", "en")).toBe("Nov 27, 2026");
  });

  test("reads the reference article faq", () => {
    const post = getBlogPost("como-criar-um-projeto-typescript", "pt");
    expect(post?.publishedOn).toBe("2026-11-29");
    expect(blogPath("como-criar-um-projeto-typescript", "en")).toBe(
      "/blog/como-criar-um-projeto-typescript/en",
    );
    expect(extractBlogFaq(post?.body ?? "").map((item) => item.question)).toEqual([
      "Preciso instalar o Kubo globalmente?",
      "Qual versão do Node.js?",
      "Posso rodar dentro de um projeto que já existe?",
      "O --yes escolhe a melhor stack?",
      "Como desligo a telemetria?",
    ]);
  });

  test("keeps table, list, code and paragraph", () => {
    const blocks = parseBlogBlocks(
      parseBlogSource("escolha-de-stack-explicita.pt.md", source).body,
    );
    expect(blocks.map((block) => block.type)).toEqual(["h2", "p", "table", "ul"]);
  });

  test("links only to internal pages that exist", () => {
    expect(
      brokenInternalLinks(
        "[a](/blog/nao-existe) [b](https://kubojs.dev/docs/nao-existe) [c](/new) [d](/docs/cli)",
      ),
    ).toEqual(["/blog/nao-existe", "https://kubojs.dev/docs/nao-existe"]);

    const broken = blogPosts.flatMap((post) =>
      brokenInternalLinks(post.body).map((href) => `${blogPath(post.slug, post.lang)} -> ${href}`),
    );
    expect(broken).toEqual([]);
  });
});
