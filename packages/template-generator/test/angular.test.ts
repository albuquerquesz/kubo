import { describe, expect, it } from "bun:test";

import type { ProjectConfig } from "@kubojs/types";

import { generate } from "../src/generator";
import { EMBEDDED_TEMPLATES } from "../src/templates.generated";
import type { VirtualNode } from "../src/types";

const baseConfig: ProjectConfig = {
  projectName: "angular-app",
  projectDir: "/virtual/angular-app",
  relativePath: "angular-app",
  frontend: ["angular"],
  backend: "hono",
  runtime: "bun",
  database: "sqlite",
  orm: "drizzle",
  auth: "better-auth",
  payments: [],
  observability: [],
  communication: [],
  addons: ["turborepo", "biome"],
  examples: ["todo"],
  testing: [],
  dbSetup: "none",
  api: "orpc",
  packageManager: "bun",
  install: false,
  git: false,
  webDeploy: "none",
  serverDeploy: "none",
};

const noBackend = {
  backend: "none",
  runtime: "none",
  database: "none",
  orm: "none",
  auth: "none",
  api: "none",
  examples: [],
} satisfies Partial<ProjectConfig>;

const nestjs = {
  backend: "nestjs",
  runtime: "node",
  database: "postgres",
  orm: "prisma",
  api: "none",
  examples: [],
} satisfies Partial<ProjectConfig>;

const stacks: Array<{ name: string; config: Partial<ProjectConfig> }> = [
  { name: "hono", config: {} },
  { name: "express", config: { backend: "express", runtime: "node" } },
  { name: "fastify", config: { backend: "fastify", runtime: "node", packageManager: "npm" } },
  { name: "elysia", config: { backend: "elysia", packageManager: "pnpm" } },
  { name: "nestjs", config: nestjs },
  { name: "no API", config: { api: "none", auth: "none", examples: [] } },
  { name: "no backend", config: noBackend },
  { name: "feature", config: { architecture: "feature" } },
  { name: "layered", config: { architecture: "layered" } },
  { name: "clean", config: { architecture: "clean" } },
  { name: "docker", config: { webDeploy: "docker", serverDeploy: "docker" } },
  { name: "vercel", config: { webDeploy: "vercel", serverDeploy: "vercel" } },
  {
    name: "cloudflare",
    config: { webDeploy: "cloudflare", serverDeploy: "cloudflare", runtime: "workers" },
  },
  { name: "railway", config: { webDeploy: "railway", serverDeploy: "railway" } },
  { name: "guaracloud", config: { webDeploy: "guaracloud", serverDeploy: "guaracloud" } },
];

function collectFiles(node: VirtualNode, path: string, files: Map<string, string>): void {
  if (node.type === "file") {
    files.set(path, node.content);
    return;
  }
  for (const child of node.children) collectFiles(child, `${path}/${child.name}`, files);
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

function read(files: Map<string, string>, path: string): string {
  const content = files.get(path);
  if (content === undefined) throw new Error(`Missing ${path}`);
  return content;
}

describe("angular", () => {
  it.each(stacks)("generates a clean $name stack", async ({ config }) => {
    const files = await generateFiles(config);

    expect(files.has("apps/web/angular.json")).toBe(true);
    for (const [path, content] of files) {
      expect(`${path}: ${/VITE_\w+/.exec(content)?.[0]}`).toBe(`${path}: undefined`);
      expect(`${path}: ${/\{\{[#/>]|\\\{\{/.exec(content)?.[0]}`).toBe(`${path}: undefined`);
      if (path.startsWith("apps/web/")) {
        expect(`${path}: ${/\breact\b/i.exec(content)?.[0]}`).toBe(`${path}: undefined`);
      }
      if (path.endsWith("package.json")) {
        expect(content).not.toMatch(/"typescript": "(?!~6\.0\.3|catalog:)/);
      }
    }
  });

  it("keeps the template bindings of the components", async () => {
    const files = await generateFiles({});

    expect(read(files, "apps/web/src/components/header.ts")).toContain("{{ link.label }}");
    expect(read(files, "apps/web/src/routes/home.ts")).toContain("{{ title }}");
    expect(read(files, "apps/web/src/routes/todos.ts")).toContain("{{ todo.text }}");
  });

  it("only wires what the stack has", async () => {
    const files = await generateFiles(noBackend);

    expect(files.has("apps/web/src/utils/orpc.ts")).toBe(false);
    expect(files.has("apps/web/src/routes/login.ts")).toBe(false);
    expect(read(files, "apps/web/src/app.routes.ts")).not.toContain("PrivateArea");
    expect(read(files, "apps/web/package.json")).not.toContain("@angular/forms");
    expect(read(files, "apps/web/package.json")).not.toContain("@tanstack/angular-query");
  });

  it("checks the public variables before building, in Docker too", async () => {
    const files = await generateFiles({ webDeploy: "docker", serverDeploy: "docker" });

    expect(read(files, "apps/web/scripts/with-env.mjs")).toContain(
      'await import("@angular-app/env/web")',
    );
    expect(read(files, "apps/web/Dockerfile")).not.toContain("SKIP_ENV_VALIDATION");
  });

  it.each([
    ["standard", "components", "lib"],
    ["feature", "features/auth/components", "features/auth/lib"],
    ["clean", "presentation/components", "infrastructure/auth"],
  ] as const)("keeps the private area reachable in %s", async (architecture, components, lib) => {
    const files = await generateFiles({ architecture });

    expect(files.has(`apps/web/src/${components}/private-area.ts`)).toBe(true);
    expect(files.has(`apps/web/src/${lib}/auth-error.ts`)).toBe(true);
    expect(read(files, "apps/web/src/app.routes.ts")).toContain(`@/${components}/private-area`);
  });

  it("links each field to its error", async () => {
    const files = await generateFiles({});

    for (const form of ["sign-in-form", "sign-up-form"]) {
      const content = read(files, `apps/web/src/components/${form}.ts`);
      const described = [...content.matchAll(/\? '(\w+-error)' : null/g)].map(([, id]) => id);
      const ids = [...content.matchAll(/<p id="(\w+-error)"/g)].map(([, id]) => id);
      expect(described.length).toBeGreaterThan(0);
      expect(ids).toEqual(described);
    }
  });

  it("invalidates the Turborepo cache when a public variable changes", async () => {
    const turbo = JSON.parse(read(await generateFiles({}), "turbo.json"));

    expect(turbo.tasks.build.env).toContain("NG_APP_*");
    expect(turbo.tasks.dev.env).toEqual(["NG_APP_*"]);
  });

  it("serves the static output on every deployment", async () => {
    const docker = await generateFiles({ webDeploy: "docker", serverDeploy: "docker" });
    expect(read(docker, "docker-compose.yml")).toContain("NG_APP_SERVER_URL: ${SERVER_URL:-");
    expect(read(docker, "docker-compose.yml")).toContain('"3001:80"');
    expect(read(docker, "apps/web/Dockerfile")).toContain("/app/apps/web/dist/browser");
    expect(read(docker, "apps/web/Dockerfile")).toContain("ARG NG_APP_SERVER_URL\n");

    const vercel = await generateFiles({ webDeploy: "vercel", serverDeploy: "vercel" });
    expect(JSON.parse(read(vercel, "vercel.json")).services.web).toEqual({
      root: "apps/web",
      framework: "angular",
      installCommand: "cd ../.. && bun install",
      buildCommand: "NG_APP_SERVER_URL=/api bun run build",
      outputDirectory: "dist/browser",
      rewrites: [{ source: "/(.*)", destination: "/index.html" }],
    });

    const cloudflare = await generateFiles({ webDeploy: "cloudflare" });
    const infra = read(cloudflare, "packages/infra/alchemy.run.ts");
    expect(infra).toContain('import { Website } from "alchemy/cloudflare"');
    expect(infra).toContain('assets: "dist/browser"');
    expect(infra).toContain("bun run dev:bare");
    expect(read(cloudflare, "apps/web/package.json")).toContain("dev:bare");

    // Railpack recognizes a static Angular app by this script.
    const railway = await generateFiles({ webDeploy: "railway" });
    expect(JSON.parse(read(railway, "apps/web/package.json")).scripts.build).toContain("ng build");

    const guara = await generateFiles({ webDeploy: "guaracloud" });
    expect(read(guara, "apps/web/Dockerfile")).toContain("dist/browser");
    expect(guara.has("apps/web/nginx.conf")).toBe(true);
  });
});
