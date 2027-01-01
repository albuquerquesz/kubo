import { kuboSurface } from "@kubojs/design";
import type { CSSProperties, ReactNode } from "react";
import type { BundledLanguage } from "shiki";

import { CodeBlockContent } from "@/components/ui/kibo-ui/code-block/server";

type Block =
  | { type: "h2" | "h3"; text: string }
  | { type: "p"; text: string }
  | { type: "ul" | "ol"; items: string[] }
  | { type: "pre"; lang: string; text: string }
  | { type: "table"; headers: string[]; rows: string[][] };

function codeLanguage(lang: string): BundledLanguage | null {
  if (lang === "bash" || lang === "sh" || lang === "shell") return "bash";
  if (lang === "json") return "json";
  if (lang === "ts" || lang === "typescript") return "typescript";
  if (lang === "js" || lang === "javascript") return "javascript";
  return null;
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  return /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(line.trim());
}

export function parseBlogBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (line.trim() === "") {
      index += 1;
      continue;
    }

    if (line.startsWith("```")) {
      const lang = line.slice(3).trim();
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !(lines[index] ?? "").startsWith("```")) {
        code.push(lines[index] ?? "");
        index += 1;
      }
      index += 1;
      blocks.push({ type: "pre", lang, text: code.join("\n") });
      continue;
    }

    if (line.startsWith("## ")) {
      blocks.push({ type: "h2", text: line.slice(3).trim() });
      index += 1;
      continue;
    }

    if (line.startsWith("### ")) {
      blocks.push({ type: "h3", text: line.slice(4).trim() });
      index += 1;
      continue;
    }

    if (line.includes("|") && isTableSeparator(lines[index + 1] ?? "")) {
      const headers = parseTableRow(line);
      index += 2;
      const rows: string[][] = [];
      while (index < lines.length && (lines[index] ?? "").includes("|")) {
        rows.push(parseTableRow(lines[index] ?? ""));
        index += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    if (/^[-*] /.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^[-*] /.test(lines[index] ?? "")) {
        items.push((lines[index] ?? "").replace(/^[-*] /, ""));
        index += 1;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    if (/^\d+\. /.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\d+\. /.test(lines[index] ?? "")) {
        items.push((lines[index] ?? "").replace(/^\d+\. /, ""));
        index += 1;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    const paragraph: string[] = [];
    while (
      index < lines.length &&
      (lines[index] ?? "").trim() !== "" &&
      !(lines[index] ?? "").startsWith("##") &&
      !(lines[index] ?? "").startsWith("```") &&
      !/^[-*] /.test(lines[index] ?? "") &&
      !/^\d+\. /.test(lines[index] ?? "")
    ) {
      paragraph.push((lines[index] ?? "").trim());
      index += 1;
    }
    blocks.push({ type: "p", text: paragraph.join(" ") });
  }

  return blocks;
}

function safeHref(href: string): string | null {
  if (href.startsWith("/") || href.startsWith("https://") || href.startsWith("http://")) {
    return href;
  }
  return null;
}

export function BlogInline({ text }: { text: string }) {
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g;
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    const token = match[0];
    const start = match.index ?? 0;
    if (start > cursor) nodes.push(text.slice(cursor, start));
    if (token.startsWith("**")) {
      nodes.push(<strong key={start}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("`")) {
      nodes.push(
        <code key={start} className="font-mono text-[0.92em] text-foreground">
          {token.slice(1, -1)}
        </code>,
      );
    } else {
      const label = token.slice(1, token.indexOf("]"));
      const href = token.slice(token.indexOf("(") + 1, -1);
      const safe = safeHref(href);
      nodes.push(
        safe ? (
          <a
            key={start}
            href={safe}
            className="text-foreground underline decoration-primary/60 underline-offset-4 hover:decoration-primary"
            {...(safe.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
          >
            {label}
          </a>
        ) : (
          label
        ),
      );
    }
    cursor = start + token.length;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return <>{nodes}</>;
}

// The card-colored covers scroll with the table and hide the edge glow once there is nothing left.
const tableScrollHint: CSSProperties = {
  background: [
    "linear-gradient(to right, var(--card) 50%, transparent) left / 3rem 100% no-repeat local",
    "linear-gradient(to left, var(--card) 50%, transparent) right / 3rem 100% no-repeat local",
    "linear-gradient(to right, color-mix(in oklab, var(--primary) 45%, transparent), transparent) left / 1.25rem 100% no-repeat scroll",
    "linear-gradient(to left, color-mix(in oklab, var(--primary) 45%, transparent), transparent) right / 1.25rem 100% no-repeat scroll",
  ].join(", "),
};

export async function BlogBody({ markdown }: { markdown: string }) {
  const blocks = parseBlogBlocks(markdown);
  return (
    <div className="w-full space-y-8 text-base leading-8 text-muted-foreground">
      {blocks.map((block, index) => {
        if (block.type === "h2") {
          return (
            <h2
              key={index}
              className="pt-4 text-2xl font-semibold tracking-[-0.04em] text-foreground"
            >
              <BlogInline text={block.text} />
            </h2>
          );
        }
        if (block.type === "h3") {
          return (
            <h3 key={index} className="text-xl font-semibold tracking-[-0.03em] text-foreground">
              <BlogInline text={block.text} />
            </h3>
          );
        }
        if (block.type === "pre") {
          const language = codeLanguage(block.lang);
          return (
            <div key={index} className={kuboSurface.code}>
              {language ? (
                <CodeBlockContent
                  language={language}
                  className="text-sm [&_pre]:overflow-x-auto [&_pre]:p-4"
                >
                  {block.text}
                </CodeBlockContent>
              ) : (
                <pre className="overflow-x-auto bg-[#0d1117] p-4 font-mono text-sm leading-6 whitespace-pre text-[#e6edf3]">
                  {block.text}
                </pre>
              )}
            </div>
          );
        }
        if (block.type === "ul" || block.type === "ol") {
          const List = block.type === "ul" ? "ul" : "ol";
          return (
            <List
              key={index}
              className={`${block.type === "ul" ? "list-disc" : "list-decimal"} space-y-3 pl-5`}
            >
              {block.items.map((item) => (
                <li key={item}>
                  <BlogInline text={item} />
                </li>
              ))}
            </List>
          );
        }
        if (block.type === "table") {
          return (
            <div key={index} className={kuboSurface.panel}>
              <div
                role="region"
                aria-label={block.headers.join(", ")}
                tabIndex={0}
                className="overflow-x-auto rounded-[inherit] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                style={tableScrollHint}
              >
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="bg-muted/60">
                      {block.headers.map((header) => (
                        <th key={header} className="px-4 py-3 font-medium text-foreground">
                          <BlogInline text={header} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row) => (
                      <tr key={row.join("|")} className="border-border border-t">
                        {row.map((cell, cellIndex) => (
                          <td key={`${cell}-${cellIndex}`} className="px-4 py-3">
                            <BlogInline text={cell} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        }
        if (block.type === "p") {
          return (
            <p key={index}>
              <BlogInline text={block.text} />
            </p>
          );
        }
        return null;
      })}
    </div>
  );
}
