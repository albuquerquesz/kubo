import { describe, expect, it } from "bun:test";

import type { ProjectConfig } from "@kubojs/types";

import { generate } from "../src/generator";
import { EMBEDDED_TEMPLATES } from "../src/templates.generated";
import type { VirtualNode } from "../src/types";

const baseConfig: ProjectConfig = {
  projectName: "sveltekit",
  projectDir: "/virtual/sveltekit",
  relativePath: "sveltekit",
  frontend: ["svelte"],
  backend: "self",
  runtime: "none",
  database: "sqlite",
  orm: "drizzle",
  auth: "better-auth",
  payments: ["stripe"],
  observability: [],
  communication: [],
  addons: [],
  examples: ["todo", "ai"],
  testing: [],
  dbSetup: "none",
  api: "orpc",
  packageManager: "bun",
  install: false,
  git: false,
  webDeploy: "none",
  serverDeploy: "none",
};

const hono = { backend: "hono", runtime: "bun" } as const;

const stacks: Array<{ name: string; config: Partial<ProjectConfig>; adapter: string }> = [
  { name: "fullstack", config: {}, adapter: "@sveltejs/adapter-auto" },
  { name: "hono", config: hono, adapter: "@sveltejs/adapter-auto" },
  { name: "docker", config: { webDeploy: "docker" }, adapter: "@sveltejs/adapter-node" },
  { name: "vercel", config: { webDeploy: "vercel" }, adapter: "@sveltejs/adapter-vercel" },
  {
    name: "cloudflare",
    config: { webDeploy: "cloudflare", dbSetup: "d1" },
    adapter: "@sveltejs/adapter-cloudflare",
  },
  { name: "tauri", config: { ...hono, addons: ["tauri"] }, adapter: "@sveltejs/adapter-static" },
];

// Removed or deprecated in SvelteKit 3.
const KIT_2_API = /\$lib\b|\$env\/|\$app\/environment|event\.platform|\bjson\(.*@sveltejs\/kit/;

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

describe("SvelteKit 3", () => {
  for (const { name, config, adapter } of stacks) {
    it(`configures ${adapter} in vite.config.ts with ${name}`, async () => {
      const files = await generateFiles(config);

      expect(files.has("apps/web/svelte.config.js")).toBe(false);
      expect(files.get("apps/web/vite.config.ts")).toContain(`from "${adapter}"`);
      expect(files.get("apps/web/package.json")).toContain(`"${adapter}"`);
    });

    it(`uses no SvelteKit 2 API with ${name}`, async () => {
      const files = await generateFiles(config);
      const offenders = [...files]
        .filter(([path, content]) => path.startsWith("apps/web/src/") && KIT_2_API.test(content))
        .map(([path]) => path);

      expect(offenders).toEqual([]);
    });

    it(`installs a single Better Auth version that accepts SvelteKit 3 with ${name}`, async () => {
      const files = await generateFiles(config);
      const versions = [...files]
        .filter(([path]) => path.endsWith("package.json"))
        .flatMap(([, content]) => [...content.matchAll(/"better-auth": "([^"]+)"/g)])
        .map(([, version]) => version)
        .filter((version) => version !== "catalog:");

      expect([...new Set(versions)]).toEqual(["1.7.32"]);
    });
  }

  for (const native of ["native-bare", "native-uniwind", "native-unistyles"] as const) {
    it(`keeps Better Auth aligned between the web and ${native} apps`, async () => {
      const files = await generateFiles({
        ...hono,
        frontend: ["svelte", native],
        payments: [],
        examples: [],
      });
      const versions = [...files]
        .filter(([path]) => path.endsWith("package.json"))
        .flatMap(([path, content]) =>
          [...content.matchAll(/"(better-auth|@better-auth\/expo)": "([^"]+)"/g)].map(
            ([, name, version]) => ({ path, name, version }),
          ),
        )
        .filter(({ version }) => version !== "catalog:");

      expect(new Set(versions.map(({ name }) => name))).toEqual(
        new Set(["better-auth", "@better-auth/expo"]),
      );
      expect(versions.filter(({ version }) => version !== "1.7.32")).toEqual([]);
    });
  }

  // getCookie() returns a Promise from @better-auth/expo 1.7 on and a string before it.
  const nativeClients: Array<{ path: string; config: Partial<ProjectConfig> }> = [
    { path: "apps/native/utils/orpc.ts", config: { frontend: ["svelte", "native-bare"] } },
    { path: "apps/native/utils/orpc.ts", config: { frontend: ["native-bare"] } },
    { path: "apps/native/utils/trpc.ts", config: { frontend: ["native-bare"], api: "trpc" } },
  ];
  for (const { path, config } of nativeClients) {
    it(`awaits the native session cookie in ${path} with ${config.frontend?.join(" + ")}`, async () => {
      const files = await generateFiles({ ...hono, payments: [], examples: [], ...config });
      const calls = [...files].flatMap(([file, content]) =>
        [...content.matchAll(/(await )?authClient\.getCookie\(\)/g)].map(([, awaited]) => ({
          file,
          awaited: awaited !== undefined,
        })),
      );

      expect(calls).toEqual([{ file: path, awaited: true }]);
      expect(files.get(path)).toContain("async headers()");
    });
  }

  it("declares the public variables the pages import", async () => {
    const files = await generateFiles(hono);
    const declaration = files.get("apps/web/src/env.ts");

    expect(declaration).toContain("PUBLIC_SERVER_URL");
    expect(declaration).toContain("PUBLIC_STRIPE_PUBLISHABLE_KEY");
  });

  it.each(["SignInForm", "SignUpForm"])(
    "refreshes the session before %s opens the dashboard",
    async (form) => {
      const files = await generateFiles({});

      expect(files.get(`apps/web/src/components/${form}.svelte`)).toMatch(
        /await authClient\.useSession\(\)\.get\(\)\.refetch\(\);\s+await goto\('\/dashboard'\);/,
      );
    },
  );

  it("builds the fullstack app without the server variables", async () => {
    const config = (await generateFiles({})).get("apps/web/vite.config.ts");

    expect(config).toContain('apply: "build"');
    expect(config).toContain('process.env.SKIP_ENV_VALIDATION ??= "1"');
    expect(config).toContain('process.env.DATABASE_URL ??= ":memory:"');
    expect(config).toContain("process.env.STRIPE_SECRET_KEY ??=");
  });

  it.each([
    { name: "a separate server", config: hono },
    { name: "Cloudflare", config: { webDeploy: "cloudflare", dbSetup: "d1" } },
  ] satisfies Array<{ name: string; config: Partial<ProjectConfig> }>)(
    "sets no build variables with $name",
    async ({ config }) => {
      expect((await generateFiles(config)).get("apps/web/vite.config.ts")).not.toContain(
        "build-env",
      );
    },
  );

  it("gives adapter-node its public origin in Docker Compose", async () => {
    const compose = async (config: Partial<ProjectConfig>) =>
      (await generateFiles({ webDeploy: "docker", ...config })).get("docker-compose.yml");

    expect(await compose({})).toContain("ORIGIN: ${APP_URL:-http://localhost:3001}");
    expect(await compose({ auth: "none" })).toContain(" ORIGIN: ${APP_URL:-http://localhost:3001}");
    expect(await compose({ frontend: ["next"] })).not.toContain(" ORIGIN:");
  });

  it("keeps the previous Better Auth version outside SvelteKit", async () => {
    const files = await generateFiles({ frontend: ["next"] });

    expect(files.get("package.json")).toContain('"better-auth": "1.6.23"');
  });
});
