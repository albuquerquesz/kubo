import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { type Frontend, getPublicEnvKey, type ProjectConfig } from "@kubojs/types";

import { generate } from "../src/generator";
import { EMBEDDED_TEMPLATES } from "../src/templates.generated";
import type { VirtualDirectory } from "../src/types";

const baseConfig: ProjectConfig = {
  projectName: "shop",
  projectDir: "/virtual/shop",
  relativePath: "shop",
  frontend: ["react-router"],
  backend: "hono",
  runtime: "bun",
  database: "none",
  orm: "none",
  auth: "none",
  payments: [],
  observability: [],
  communication: [],
  addons: [],
  examples: [],
  testing: [],
  dbSetup: "none",
  api: "none",
  packageManager: "bun",
  install: false,
  git: false,
  webDeploy: "none",
  serverDeploy: "none",
};

const frontends = [
  { frontend: "react-router", key: "VITE_SERVER_URL" },
  { frontend: "tanstack-router", key: "VITE_SERVER_URL" },
  { frontend: "tanstack-start", key: "VITE_SERVER_URL" },
  { frontend: "solid", key: "VITE_SERVER_URL" },
  { frontend: "astro", key: "PUBLIC_SERVER_URL" },
  { frontend: "angular", key: "NG_APP_SERVER_URL" },
] satisfies Array<{ frontend: Frontend; key: string }>;

const fullStackFrontends: Frontend[] = ["tanstack-start", "svelte", "astro"];

// Vite dev serves the file as it is, and the browser has no `process`.
const browserGlobals = "globalThis.window = globalThis; delete globalThis.process;";

let directory = "";

function readFile(root: VirtualDirectory, path: string): string {
  const [name, ...rest] = path.split("/");
  const child = root.children.find((entry) => entry.name === name);
  if (!child) return "";
  return child.type === "file" ? child.content : readFile(child, rest.join("/"));
}

async function loadWebEnv(options: {
  frontend: Frontend;
  key: string;
  env: Record<string, string>;
  setup: string;
  config?: Partial<ProjectConfig>;
}) {
  const result = await generate({
    config: { ...baseConfig, ...options.config, frontend: [options.frontend] },
    templates: EMBEDDED_TEMPLATES,
  });
  if (result.isErr()) throw result.error;

  const file = join(directory, options.frontend, "web.ts");
  await Bun.write(file, readFile(result.value.root, "packages/env/src/web.ts"));

  const script = `${options.setup} const { env } = await import(${JSON.stringify(file)}); console.log("loaded", env.${options.key});`;
  const child = Bun.spawn([process.execPath, "-e", script], {
    cwd: directory,
    env: { PATH: process.env.PATH, ...options.env },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return `${stdout}${stderr}`;
}

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "kubo-web-env-"));
  const modules = join(directory, "node_modules");
  const installed = resolve(import.meta.dir, "../../env/node_modules");
  await mkdir(modules, { recursive: true });
  await symlink(join(installed, "zod"), join(modules, "zod"));
  await symlink(join(installed, "@t3-oss"), join(modules, "@t3-oss"));
});

afterAll(() => rm(directory, { recursive: true, force: true }));

describe("generated web environment", () => {
  it.each(frontends)("loads in the browser without process in $frontend", async (stack) => {
    const env = { [stack.key]: "https://api.shop.com" };
    const output = await loadWebEnv({ ...stack, env, setup: browserGlobals });

    expect(output).toBe("loaded https://api.shop.com\n");
  });

  it.each(frontends)("still validates in the browser in $frontend", async (stack) => {
    const env = { [stack.key]: "invalid", SKIP_ENV_VALIDATION: "1" };
    const output = await loadWebEnv({ ...stack, env, setup: browserGlobals });

    expect(output).toContain("Invalid environment variables");
  });

  const sentryFrontends = frontends.filter(({ frontend }) => frontend !== "angular");

  it.each(sentryFrontends)(
    "reads the Sentry DSN in the browser in $frontend",
    async ({ frontend }) => {
      const key = getPublicEnvKey([frontend], "SENTRY_DSN");
      const load = (dsn: string) =>
        loadWebEnv({
          frontend,
          key,
          env: { [key]: dsn },
          setup: browserGlobals,
          config: { backend: "none", runtime: "none", observability: ["sentry"] },
        });

      expect(await load("https://key@sentry.local/1")).toBe("loaded https://key@sentry.local/1\n");
      expect(await load("")).toBe("loaded undefined\n");
      expect(await load("invalid")).toContain("Invalid environment variables");
    },
  );

  // Sentry is the only reason these projects have to validate anything in the web app.
  it.each(fullStackFrontends)("reads the Sentry DSN in a full-stack %s app", async (frontend) => {
    const key = getPublicEnvKey([frontend], "SENTRY_DSN");
    const output = await loadWebEnv({
      frontend,
      key,
      env: { [key]: "https://key@sentry.local/1" },
      setup: "",
      config: { backend: "self", runtime: "none", observability: ["sentry"] },
    });

    expect(output).toBe("loaded https://key@sentry.local/1\n");
  });

  // Their T3 Env packages are not installed in this repository, so the file cannot run here.
  it.each(["next", "nuxt"] satisfies Frontend[])(
    "imports zod for the Sentry DSN in a full-stack %s app",
    async (frontend) => {
      const result = await generate({
        config: {
          ...baseConfig,
          frontend: [frontend],
          backend: "self",
          runtime: "none",
          observability: ["sentry"],
        },
        templates: EMBEDDED_TEMPLATES,
      });
      if (result.isErr()) throw result.error;

      const webEnv = readFile(result.value.root, "packages/env/src/web.ts");
      expect(webEnv).toContain("z.url().optional()");
      expect(webEnv).toContain('import { z } from "zod";');
    },
  );

  it.each(frontends)("keeps SKIP_ENV_VALIDATION on the server in $frontend", async (stack) => {
    const env = { [stack.key]: "invalid" };
    const skipped = await loadWebEnv({
      ...stack,
      env: { ...env, SKIP_ENV_VALIDATION: "1" },
      setup: "",
    });
    const validated = await loadWebEnv({ ...stack, env, setup: "" });

    expect(skipped).toBe("loaded invalid\n");
    expect(validated).toContain("Invalid environment variables");
  });
});
