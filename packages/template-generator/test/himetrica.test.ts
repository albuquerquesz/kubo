import { describe, expect, it } from "bun:test";

import {
  FRONTEND_VALUES,
  getPublicEnvKey,
  hasAnyFrontend,
  isWebFrontend,
  OBSERVABILITY_UNSUPPORTED_FRONTENDS,
  type ProjectConfig,
} from "@kubojs/types";

import { generate } from "../src/generator";
import { EMBEDDED_TEMPLATES } from "../src/templates.generated";
import type { VirtualNode } from "../src/types";

const baseConfig: ProjectConfig = {
  projectName: "himetrica",
  projectDir: "/virtual/himetrica",
  relativePath: "himetrica",
  frontend: [],
  backend: "none",
  runtime: "none",
  database: "none",
  orm: "none",
  auth: "none",
  payments: [],
  observability: ["himetrica"],
  communication: [],
  addons: [],
  examples: [],
  testing: [],
  dbSetup: "none",
  api: "none",
  packageManager: "bun",
  install: false,
  git: false,
  webDeploy: "docker",
  serverDeploy: "none",
};

const backends = [
  { backend: "hono", runtime: "bun" },
  { backend: "self", runtime: "none" },
  { backend: "convex", runtime: "none" },
  { backend: "none", runtime: "none" },
] as const satisfies readonly Partial<ProjectConfig>[];

const webFrontends = FRONTEND_VALUES.filter(isWebFrontend).filter(
  (frontend) => !hasAnyFrontend([frontend], OBSERVABILITY_UNSUPPORTED_FRONTENDS),
);

/** Where each framework reads the key, when it is not `import.meta.env` in `lib/himetrica.ts`. */
const KEY_READERS = new Map([
  ["nuxt", { file: "app/plugins/himetrica.client.ts", code: "public.himetricaApiKey" }],
  ["next", { file: "src/components/himetrica.tsx", code: "env.NEXT_PUBLIC_HIMETRICA_API_KEY" }],
  ["svelte", { file: "src/lib/himetrica.ts", code: 'from "$app/env/public"' }],
]);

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

describe("Himetrica in generated projects", () => {
  for (const frontend of webFrontends) {
    const key = getPublicEnvKey([frontend], "HIMETRICA_API_KEY");

    for (const stack of backends) {
      it(`uses the same key everywhere for ${frontend} with ${stack.backend}`, async () => {
        const files = await generateFiles({ frontend: [frontend], ...stack });
        const env = files.get("packages/env/src/web.ts") ?? "";

        expect(env).toContain(`${key}: z.string().min(1).optional()`);
        // createEnv rejects client keys that do not match the prefix.
        const prefix = env.match(/clientPrefix: "(\w+)"/)?.[1];
        expect(key).toStartWith(prefix ?? key);

        expect(files.get("apps/web/.env")).toContain(`${key}=`);
        expect(files.get("README.md")).toContain(`\`${key}\` in \`apps/web/.env\``);

        const reader = KEY_READERS.get(frontend) ?? {
          file: "src/lib/himetrica.ts",
          code: `import.meta.env.${key}`,
        };
        expect(files.get(`apps/web/${reader.file}`)).toContain(reader.code);
      });
    }

    it(`installs the tracker and its web-vitals peer for ${frontend}`, async () => {
      const files = await generateFiles({ frontend: [frontend] });
      const manifest = JSON.parse(files.get("apps/web/package.json") ?? "{}");

      expect(manifest.dependencies["@himetrica/tracker-js"]).toBeDefined();
      // The tracker asks for ^4.0.0, and TanStack Start ships another major by default.
      expect(manifest.dependencies["web-vitals"]).toStartWith("^4.");
      expect(manifest.devDependencies?.["web-vitals"]).toBeUndefined();
    });

    it(`passes the key to the Docker build for ${frontend}`, async () => {
      const files = await generateFiles({ frontend: [frontend] });
      const buildFiles = ["apps/web/Dockerfile", "docker-compose.yml", ".env"]
        .map((path) => files.get(path) ?? "")
        .join("\n");
      // Nuxt reads the key when the container starts.
      const bakesKey = frontend !== "nuxt";

      expect(buildFiles.includes(`ARG ${key}\nENV ${key}=$${key}\n`)).toBe(bakesKey);
      expect(buildFiles.includes(`${key}: \${${key}:-}`)).toBe(bakesKey);
      expect(buildFiles.includes(`\n${key}=`)).toBe(bakesKey);
    });
  }

  it("declares the key where SvelteKit and Nuxt expose public values", async () => {
    const svelte = await generateFiles({ frontend: ["svelte"] });
    expect(svelte.get("apps/web/src/env.ts")).toContain(
      "PUBLIC_HIMETRICA_API_KEY: { public: true, static: true, schema:",
    );

    const nuxt = await generateFiles({ frontend: ["nuxt"], backend: "convex" });
    expect(nuxt.get("apps/web/nuxt.config.ts")).toContain(
      "himetricaApiKey: process.env.NUXT_PUBLIC_HIMETRICA_API_KEY",
    );
  });

  it("loads the tracker in the browser with Astro, not in the server frontmatter", async () => {
    const files = await generateFiles({ frontend: ["astro"] });
    const layout = files.get("apps/web/src/layouts/Layout.astro") ?? "";
    const [, frontmatter = "", markup = ""] = layout.split(/^---$/m);

    expect(frontmatter).not.toContain("lib/himetrica");
    expect(markup).toMatch(/<script>\s*import "\.\.\/lib\/himetrica";\s*<\/script>/);
  });

  // `process` is not defined in the browser with `astro dev` and `react-router dev`.
  it("keeps the env package, which reads `process`, out of the Vite tracker", async () => {
    for (const frontend of webFrontends) {
      for (const stack of backends) {
        const files = await generateFiles({ frontend: [frontend], ...stack });
        const tracker = files.get("apps/web/src/lib/himetrica.ts") ?? "";
        expect(tracker).not.toMatch(/\/env\/web|process\./);
      }
    }
  });

  it("skips the setup section without a web app", async () => {
    const files = await generateFiles({ frontend: ["native-bare"], webDeploy: "none" });
    expect(files.get("README.md")).not.toContain("## Himetrica Setup");
  });

  it("leaves no trace when Himetrica is not selected", async () => {
    for (const frontend of webFrontends) {
      const files = await generateFiles({ frontend: [frontend], observability: [] });
      for (const [path, content] of files) {
        expect(`${path}: ${content}`).not.toMatch(/HIMETRICA_API_KEY|tracker-js/);
      }
    }
  });
});
