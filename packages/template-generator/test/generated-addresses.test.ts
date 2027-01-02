import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import type { ProjectConfig } from "@kubojs/types";

import { generate } from "../src/generator";
import { EMBEDDED_TEMPLATES } from "../src/templates.generated";
import type { VirtualDirectory } from "../src/types";

const baseConfig: ProjectConfig = {
  projectName: "shop",
  projectDir: "/virtual/shop",
  relativePath: "shop",
  frontend: ["tanstack-router"],
  backend: "hono",
  runtime: "bun",
  database: "none",
  orm: "none",
  auth: "better-auth",
  payments: ["stripe", "abacatepay"],
  observability: [],
  communication: [],
  addons: [],
  examples: [],
  testing: [],
  dbSetup: "none",
  api: "none",
  packageManager: "pnpm",
  install: false,
  git: false,
  webDeploy: "docker",
  serverDeploy: "docker",
};

const validEnv = {
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "https://api.shop.com",
  ABACATEPAY_API_KEY: "x",
  ABACATEPAY_WEBHOOK_SECRET: "x",
  ABACATEPAY_PUBLIC_KEY: "x",
  ABACATEPAY_RETURN_URL: "https://shop.com/dashboard",
  ABACATEPAY_COMPLETION_URL: "https://shop.com/success",
  STRIPE_SECRET_KEY: "x",
  STRIPE_PRICE_ID: "x",
  STRIPE_WEBHOOK_SECRET: "x",
  CORS_ORIGIN: "https://shop.com",
};

// Runs as the alchemy package: no account, no network.
const alchemyStub = `
const env = new Proxy({}, { get: (_, name) => process.env[name] });
export default Object.assign(
  async (appName) => ({
    appName,
    stage: "ana",
    local: process.env.FAKE_LOCAL === "1",
    phase: process.env.FAKE_PHASE ?? "up",
    finalize: async () => console.log("DEPLOYED"),
  }),
  { env, secret: { env } },
);`;
const cloudflareStub = `
const resource = async (name, props) => {
  console.log(name, props.bindings?.CORS_ORIGIN);
  return { url: "https://" + name };
};
export { resource as Worker, resource as Vite, resource as Nextjs };`;

let directory = "";

function readFile(root: VirtualDirectory, path: string): string {
  const [name, ...rest] = path.split("/");
  const child = root.children.find((entry) => entry.name === name);
  if (!child) return "";
  return child.type === "file" ? child.content : readFile(child, rest.join("/"));
}

async function writeGenerated(path: string, config: Partial<ProjectConfig> = {}) {
  const result = await generate({
    config: { ...baseConfig, ...config },
    templates: EMBEDDED_TEMPLATES,
  });
  if (result.isErr()) throw result.error;

  const target = join(directory, `${Bun.hash(JSON.stringify(config))}`, path);
  await Bun.write(target, readFile(result.value.root, path));
  return target;
}

async function run(args: string[], env: Record<string, string>) {
  const child = Bun.spawn([process.execPath, ...args], {
    cwd: directory,
    env: { PATH: process.env.PATH, ...env },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return { output: `${stdout}${stderr}`, exitCode };
}

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "kubo-addresses-"));
  const modules = join(directory, "node_modules");
  const installed = resolve(import.meta.dir, "../../env/node_modules");
  await mkdir(modules, { recursive: true });
  await symlink(join(installed, "zod"), join(modules, "zod"));
  await symlink(join(installed, "@t3-oss"), join(modules, "@t3-oss"));
  await Bun.write(
    join(modules, "@sveltejs/kit/env.js"),
    "export const defineEnvVars = (variables) => variables;",
  );
  await Bun.write(join(modules, "dotenv/index.js"), "export const config = () => {};");
  await Bun.write(join(modules, "alchemy/index.js"), alchemyStub);
  await Bun.write(join(modules, "alchemy/cloudflare.js"), cloudflareStub);
});

afterAll(() => rm(directory, { recursive: true, force: true }));

describe("addresses in the generated server environment", () => {
  const readEnv = async (env: Record<string, string>) => {
    const file = await writeGenerated("packages/env/src/server.ts");
    const print = `const { env } = await import(${JSON.stringify(file)}); console.log([env.CORS_ORIGIN, env.BETTER_AUTH_URL, env.ABACATEPAY_RETURN_URL, env.ABACATEPAY_COMPLETION_URL].join("\\n"))`;
    return run(["-e", print], { ...validEnv, ...env });
  };

  it("accepts a trailing slash in APP_URL and SERVER_URL", async () => {
    const { output } = await readEnv({
      CORS_ORIGIN: "https://shop.com/",
      BETTER_AUTH_URL: "https://api.shop.com/",
      ABACATEPAY_RETURN_URL: "https://shop.com//dashboard",
      ABACATEPAY_COMPLETION_URL: "https://shop.com//success",
    });

    expect(output.trim().split("\n")).toEqual([
      "https://shop.com",
      "https://api.shop.com",
      "https://shop.com/dashboard",
      "https://shop.com/success",
    ]);
  });

  it.each([
    "https://shop.com,https://www.shop.com",
    "https://shop.com, https://www.shop.com",
    "https://shop.com https://www.shop.com",
    "https://shop.com/store",
    "shop.com",
  ])("rejects CORS_ORIGIN=%s and says how to write it", async (value) => {
    const { output, exitCode } = await readEnv({ CORS_ORIGIN: value });

    expect(exitCode).not.toBe(0);
    expect(output).toContain("Use a single address without a path, such as https://shop.com");
  });
});

describe("address of a separate server in the browser", () => {
  const readAddress = async (config: Partial<ProjectConfig>, path: string, print: string) => {
    const file = await writeGenerated(path, config);
    return run(
      ["-e", `const file = await import(${JSON.stringify(file)}); console.log(${print})`],
      {
        NEXT_PUBLIC_SERVER_URL: "https://api.shop.com/",
        NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "x",
        VITE_SERVER_URL: "https://api.shop.com/",
        VITE_STRIPE_PUBLISHABLE_KEY: "x",
      },
    );
  };

  it("drops the trailing slash in React and Solid", async () => {
    const web = "packages/env/src/web.ts";
    const vite = await readAddress({}, web, "file.env.VITE_SERVER_URL");
    const solid = await readAddress({ frontend: ["solid"] }, web, "file.env.VITE_SERVER_URL");

    expect(vite.output).toBe("https://api.shop.com\n");
    expect(solid.output).toBe("https://api.shop.com\n");
  });

  it("drops the trailing slash in SvelteKit", async () => {
    const { output } = await readAddress(
      { frontend: ["svelte"] },
      "apps/web/src/env.ts",
      'file.variables.PUBLIC_SERVER_URL.schema("https://api.shop.com/")',
    );

    expect(output).toBe("https://api.shop.com\n");
  });

  it("drops the trailing slash in Nuxt", async () => {
    const file = await writeGenerated("apps/web/app/composables/useServerUrl.ts", {
      frontend: ["nuxt"],
    });
    const { output } = await run(
      [
        "-e",
        `globalThis.useRuntimeConfig = () => ({ public: { serverUrl: "https://api.shop.com/" } });
         const { useServerUrl } = await import(${JSON.stringify(file)}); console.log(useServerUrl())`,
      ],
      {},
    );

    expect(output).toBe("https://api.shop.com\n");
  });

  it("has no address helper in Nuxt without a separate server", async () => {
    const file = await writeGenerated("apps/web/app/composables/useServerUrl.ts", {
      frontend: ["nuxt"],
      backend: "self",
      runtime: "none",
      serverDeploy: "none",
    });

    expect(await Bun.file(file).text()).toBe("");
  });

  it.each([
    "app/pages/index.vue",
    "app/pages/dashboard.vue",
    "app/pages/ai.vue",
    "app/pages/success.vue",
    "app/pages/checkout/index.vue",
    "app/pages/checkout/return.vue",
  ])("reads the address without the trailing slash in Nuxt %s", async (page) => {
    const file = await writeGenerated(`apps/web/${page}`, {
      frontend: ["nuxt"],
      examples: ["ai"],
    });
    const content = await Bun.file(file).text();

    expect(content).toContain("useServerUrl()");
    expect(content).not.toContain("public.serverUrl");
  });
});

describe("addresses in a Cloudflare deploy", () => {
  const local = {
    CORS_ORIGIN: "http://localhost:3001",
    ABACATEPAY_RETURN_URL: "http://localhost:3001/dashboard",
    ABACATEPAY_COMPLETION_URL: "http://localhost:3001/success",
  };
  const fullstack = {
    frontend: ["next"],
    backend: "self",
    runtime: "none",
    webDeploy: "cloudflare",
    serverDeploy: "none",
  } satisfies Partial<ProjectConfig>;
  const server = {
    serverDeploy: "cloudflare",
    runtime: "workers",
  } satisfies Partial<ProjectConfig>;

  const deploy = async (config: Partial<ProjectConfig>, env: Record<string, string>) =>
    run([await writeGenerated("packages/infra/alchemy.run.ts", config)], { ...validEnv, ...env });

  it.each([
    { name: "fullstack", config: fullstack },
    { name: "a separate server", config: server },
  ])("stops before creating resources when $name returns to localhost", async ({ config }) => {
    const { output, exitCode } = await deploy(config, local);

    expect(exitCode).not.toBe(0);
    expect(output).toContain("Customers would land on localhost after paying");
    expect(output).toContain(
      "CORS_ORIGIN=https://shop.com ABACATEPAY_RETURN_URL=https://shop.com/dashboard ABACATEPAY_COMPLETION_URL=https://shop.com/success pnpm run deploy",
    );
    expect(output).not.toContain("DEPLOYED");
  });

  it("shows the workers.dev address of the web app", async () => {
    const { output } = await deploy(fullstack, local);

    expect(output).toContain("https://shop-web-ana.<your-subdomain>.workers.dev");
  });

  it.each([
    { name: "alchemy dev", env: { ...local, FAKE_LOCAL: "1" } },
    { name: "a deploy that only reads the state", env: { ...local, FAKE_PHASE: "read" } },
    { name: "a deploy to the public address", env: {} },
  ])("does not stop $name", async ({ env }) => {
    const { output, exitCode } = await deploy(fullstack, env);

    expect(output).toContain("DEPLOYED");
    expect(exitCode).toBe(0);
  });

  it("runs the deploy script instead of the pnpm deploy command", async () => {
    const manifest = await Bun.file(await writeGenerated("package.json", fullstack)).json();

    expect(manifest.scripts.deploy).toBe("pnpm --filter @shop/infra run deploy");
  });

  it("does not stop a project without payments", async () => {
    const { output } = await deploy({ ...fullstack, payments: [] }, local);

    expect(output).toContain("DEPLOYED");
  });

  it("removes the trailing slash and rejects two values", async () => {
    const slash = await deploy(fullstack, { CORS_ORIGIN: "https://shop.com/" });
    const two = await deploy(fullstack, { CORS_ORIGIN: "https://shop.com,https://www.shop.com" });

    expect(slash.output).toContain("web https://shop.com\n");
    expect(two.output).toContain("CORS_ORIGIN must be a single address");
  });
});

describe("environment validation in Nuxt", () => {
  const loadConfig = async (isPrepare: boolean, key: string) => {
    const file = await writeGenerated("apps/web/nuxt.config.ts", { frontend: ["nuxt"] });
    await Bun.write(
      join(directory, "node_modules/@shop/env/web.ts"),
      'if (!process.env.NUXT_PUBLIC_STRIPE_PUBLISHABLE_KEY) throw new Error("INVALID ENV");',
    );
    const load = `globalThis.defineNuxtConfig = (config) => config;
      const { default: config } = await import(${JSON.stringify(file)});
      await config.hooks.ready({ options: { _prepare: ${isPrepare} } });
      console.log("READY")`;
    return run(["-e", load], { NUXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: key });
  };

  // `nuxt prepare` runs on install, when the keys are still empty.
  it("does not validate on install", async () => {
    const { output, exitCode } = await loadConfig(true, "");

    expect(output).toContain("READY");
    expect(exitCode).toBe(0);
  });

  it("stops dev and build without the public key", async () => {
    const missing = await loadConfig(false, "");
    const filled = await loadConfig(false, "pk_test_x");

    expect(missing.exitCode).not.toBe(0);
    expect(missing.output).toContain("INVALID ENV");
    expect(filled.output).toContain("READY");
  });
});
