import { describe, expect, it } from "bun:test";

import type { ProjectConfig } from "@kubojs/types";

import { generate } from "../src/generator";
import { EMBEDDED_TEMPLATES } from "../src/templates.generated";
import type { VirtualNode } from "../src/types";

const AI_MODEL = "gemini-3.5-flash-lite";

const baseConfig: ProjectConfig = {
  projectName: "ai-example",
  projectDir: "/virtual/ai-example",
  relativePath: "ai-example",
  frontend: ["tanstack-router"],
  backend: "hono",
  runtime: "bun",
  database: "sqlite",
  orm: "drizzle",
  auth: "none",
  payments: [],
  observability: [],
  communication: [],
  addons: ["turborepo"],
  examples: ["ai"],
  testing: [],
  dbSetup: "none",
  api: "trpc",
  packageManager: "bun",
  install: false,
  git: false,
  webDeploy: "none",
  serverDeploy: "none",
};

const self = { backend: "self", runtime: "none" } as const;

const stacks: Array<{ name: string; config: Partial<ProjectConfig>; route: string }> = [
  { name: "hono on bun", config: {}, route: "apps/server/src/index.ts" },
  { name: "hono on node", config: { runtime: "node" }, route: "apps/server/src/index.ts" },
  {
    name: "hono on workers",
    config: { runtime: "workers", dbSetup: "d1", serverDeploy: "cloudflare" },
    route: "apps/server/src/index.ts",
  },
  {
    name: "express",
    config: { backend: "express", runtime: "node" },
    route: "apps/server/src/index.ts",
  },
  {
    name: "fastify",
    config: { backend: "fastify", runtime: "node" },
    route: "apps/server/src/index.ts",
  },
  { name: "elysia", config: { backend: "elysia" }, route: "apps/server/src/index.ts" },
  {
    name: "next fullstack",
    config: { ...self, frontend: ["next"] },
    route: "apps/web/src/app/api/ai/route.ts",
  },
  {
    name: "tanstack-start fullstack",
    config: { ...self, frontend: ["tanstack-start"] },
    route: "apps/web/src/routes/api/ai/$.ts",
  },
  {
    name: "nuxt fullstack",
    config: { ...self, frontend: ["nuxt"], api: "orpc" },
    route: "apps/web/server/api/ai.post.ts",
  },
  {
    name: "svelte fullstack",
    config: { ...self, frontend: ["svelte"], api: "orpc" },
    route: "apps/web/src/routes/api/ai/+server.ts",
  },
  {
    name: "convex",
    config: { backend: "convex", runtime: "none", database: "none", orm: "none", api: "none" },
    route: "packages/backend/convex/agent.ts",
  },
];

function collectFiles(node: VirtualNode, path: string, files: Map<string, string>): void {
  if (node.type === "file") {
    files.set(path, node.content);
    return;
  }
  for (const child of node.children) {
    collectFiles(child, path ? `${path}/${child.name}` : child.name, files);
  }
}

async function generateFiles(config: Partial<ProjectConfig>): Promise<Map<string, string>> {
  const result = await generate({
    config: { ...baseConfig, ...config },
    templates: EMBEDDED_TEMPLATES,
  });
  if (result.isErr()) throw result.error;

  const files = new Map<string, string>();
  for (const child of result.value.root.children) collectFiles(child, child.name, files);
  return files;
}

describe("AI example", () => {
  for (const { name, config, route } of stacks) {
    // @ai-sdk/devtools throws when NODE_ENV is "production", so it cannot sit in the chat route.
    it(`ships no AI SDK DevTools with ${name}`, async () => {
      const files = await generateFiles(config);
      const offenders = [...files]
        .filter(([, content]) => /@ai-sdk\/devtools|devToolsMiddleware/.test(content))
        .map(([path]) => path);

      expect(files.has(route)).toBe(true);
      expect(offenders).toEqual([]);
    });

    it(`names the Gemini model once with ${name}`, async () => {
      const files = await generateFiles(config);
      const models = [...files].flatMap(([path, content]) =>
        [...content.matchAll(/["'](gemini-[\w.-]+)["']/g)].map(([, model]) => ({ path, model })),
      );

      expect(models).toEqual([{ path: route, model: AI_MODEL }]);
    });
  }
});
