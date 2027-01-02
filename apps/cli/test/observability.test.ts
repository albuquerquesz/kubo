import { describe, expect, it } from "bun:test";
import { dirname, join } from "node:path";

import {
  EMBEDDED_TEMPLATES,
  generate,
  generateReproducibleCommand,
} from "@kubojs/template-generator";

import { DEFAULT_CONFIG } from "../src/constants";
import { createVirtual } from "../src/index";
import type { ProjectConfig } from "../src/types";
import { normalizeObservability, processFlags } from "../src/utils/config-processing";
import { collectFiles } from "./setup";

describe("canonical observability normalization", () => {
  it("deduplicates selections and drops the removed GetMonitor provider", async () => {
    // Older kubo.jsonc files may still list GetMonitor.
    const result = await generate({
      config: {
        ...DEFAULT_CONFIG,
        observability: JSON.parse('["himetrica", "getmonitor", "himetrica"]'),
      },
      templates: EMBEDDED_TEMPLATES,
    });
    expect(result.isOk()).toBe(true);
    if (result.isErr()) throw result.error;
    expect(result.value.config.observability).toEqual(["himetrica"]);
  });

  it("returns a generator error instead of silently dropping an unknown provider", async () => {
    // Simulate a config crossing an untyped JSON boundary.
    const result = await generate({
      config: { ...DEFAULT_CONFIG, observability: JSON.parse('["himetrica", "unknown"]') },
      templates: EMBEDDED_TEMPLATES,
    });
    expect(result.match({ ok: () => null, err: (error) => error.message })).toBe(
      "Unsupported observability provider(s): unknown",
    );
  });

  it("uses the same normalization contract through the CLI re-export", () => {
    expect(normalizeObservability(["none", "himetrica", "himetrica"])).toEqual(["himetrica"]);
    expect(() => normalizeObservability("unknown")).toThrow(
      "Unsupported observability provider(s): unknown",
    );
  });
});

describe("GetMonitor removal", () => {
  it("ignores GetMonitor when it comes from a legacy project config", () => {
    expect(normalizeObservability(["getmonitor"])).toEqual([]);
  });

  it("emits no GetMonitor code, deps, or env vars for full-stack projects", async () => {
    for (const frontend of ["tanstack-router", "next", "nuxt", "react-router"] as const) {
      const result = await createVirtual({
        projectName: `${frontend}-app`,
        frontend: [frontend],
        backend: "express",
        runtime: "node",
        database: "none",
        orm: "none",
        auth: "none",
        payments: "none",
        addons: ["none"],
        examples: ["none"],
        dbSetup: "none",
        api: "none",
        webDeploy: "none",
        serverDeploy: "none",
      });

      expect(result.isOk()).toBe(true);
      if (result.isErr()) continue;

      const files = collectFiles(result.value.root, "/virtual");
      for (const [path, content] of files) {
        expect(`${path}: ${content}`).not.toMatch(/getmonitor/i);
      }
    }
  });
});

describe("Himetrica observability", () => {
  it("generates a browser tracker for Vite-based web apps", async () => {
    const result = await createVirtual({
      projectName: "himetrica-app",
      frontend: ["tanstack-router"],
      backend: "hono",
      runtime: "bun",
      database: "none",
      orm: "none",
      auth: "none",
      payments: "none",
      observability: "himetrica",
      addons: ["none"],
      examples: ["none"],
      dbSetup: "none",
      api: "none",
      webDeploy: "none",
      serverDeploy: "none",
    });

    expect(result.isOk()).toBe(true);
    if (result.isErr()) return;

    const files = collectFiles(result.value.root, "/virtual");
    const webPackage = JSON.parse(files.get("apps/web/package.json") ?? "{}");
    const tracker = files.get("apps/web/src/lib/himetrica.ts") ?? "";
    const entry = files.get("apps/web/src/main.tsx") ?? "";
    const webEnv = files.get("apps/web/.env") ?? "";
    const readme = files.get("README.md") ?? "";

    expect(webPackage.dependencies["@himetrica/tracker-js"]).toBe("^0.1.36");
    expect(tracker).toContain("new HimetricaClient");
    expect(tracker).toContain("autoTrackPageViews: true");
    expect(entry).toContain('import "./lib/himetrica";');
    expect(webEnv).toContain("VITE_HIMETRICA_API_KEY=");
    expect(readme).toContain("## Himetrica Setup");
  });

  it("wraps generated Next.js providers with the Himetrica React provider", async () => {
    const result = await createVirtual({
      projectName: "himetrica-next-app",
      frontend: ["next"],
      backend: "hono",
      runtime: "bun",
      database: "none",
      orm: "none",
      auth: "none",
      payments: "none",
      observability: "himetrica",
      addons: ["none"],
      examples: ["none"],
      dbSetup: "none",
      api: "trpc",
      webDeploy: "none",
      serverDeploy: "none",
    });

    expect(result.isOk()).toBe(true);
    if (result.isErr()) return;

    const files = collectFiles(result.value.root, "/virtual");
    const provider = files.get("apps/web/src/components/himetrica.tsx") ?? "";
    const layout = files.get("apps/web/src/app/layout.tsx") ?? "";
    const webEnv = files.get("apps/web/.env") ?? "";

    expect(provider).toContain('from "@himetrica/tracker-js/react"');
    expect(provider).toContain("autoTrackErrors trackVitals");
    expect(layout).toContain("KuboHimetricaProvider");
    expect(layout.match(/<KuboHimetricaProvider>/g)?.length).toBe(1);
    expect(layout.match(/<\/KuboHimetricaProvider>/g)?.length).toBe(1);
    expect(webEnv).toContain("NEXT_PUBLIC_HIMETRICA_API_KEY=");
  });
});

describe("Sentry observability", () => {
  type Stack = Partial<Parameters<typeof createVirtual>[0]>;

  async function generateFiles(stack: Stack): Promise<Map<string, string>> {
    const result = await createVirtual({
      projectName: "sentry-app",
      frontend: ["tanstack-router"],
      backend: "hono",
      runtime: "bun",
      database: "none",
      orm: "none",
      auth: "none",
      payments: "none",
      observability: "sentry",
      addons: ["none"],
      examples: ["none"],
      dbSetup: "none",
      api: "trpc",
      webDeploy: "none",
      serverDeploy: "none",
      ...stack,
    });
    if (result.isErr()) throw result.error;
    return collectFiles(result.value.root, "/virtual");
  }

  const read = (files: Map<string, string>, path: string): string => {
    const content = files.get(path);
    if (content === undefined) throw new Error(`Missing ${path}`);
    return content;
  };

  const dependencies = (files: Map<string, string>, app: string): string[] =>
    Object.keys(JSON.parse(read(files, `apps/${app}/package.json`)).dependencies).filter((name) =>
      name.startsWith("@sentry/"),
    );

  const WEB_CASES = [
    ["next", "@sentry/nextjs", "src/instrumentation-client.ts", "NEXT_PUBLIC_SENTRY_DSN"],
    ["nuxt", "@sentry/nuxt", "sentry.client.config.ts", "NUXT_PUBLIC_SENTRY_DSN"],
    ["svelte", "@sentry/sveltekit", "src/hooks.client.ts", "PUBLIC_SENTRY_DSN"],
    ["astro", "@sentry/astro", "sentry.client.config.ts", "PUBLIC_SENTRY_DSN"],
    ["react-router", "@sentry/react-router", "src/entry.client.tsx", "VITE_SENTRY_DSN"],
    ["tanstack-router", "@sentry/react", "src/instrument.ts", "VITE_SENTRY_DSN"],
    [
      "tanstack-start",
      "@sentry/tanstackstart-react",
      "src/instrument.client.ts",
      "VITE_SENTRY_DSN",
    ],
    ["solid", "@sentry/solid", "src/instrument.ts", "VITE_SENTRY_DSN"],
  ] as const;

  it.each(WEB_CASES)("sets up %s with its official SDK", async (frontend, sdk, init, dsn) => {
    const files = await generateFiles({
      frontend: [frontend],
      api: "orpc",
    });

    expect(dependencies(files, "web")).toEqual([sdk]);
    expect(read(files, `apps/web/${init}`)).toContain("Sentry.init({");
    expect(read(files, "apps/web/.env")).toMatch(new RegExp(`^${dsn}=$`, "m"));
  });

  const SERVER_CASES = [
    ["hono", "bun", "@sentry/bun", "Sentry.honoMiddleware(app)"],
    ["express", "node", "@sentry/node", "captureServerError"],
    ["fastify", "node", "@sentry/node", 'import "./instrument";'],
    ["elysia", "bun", "@sentry/elysia", "Sentry.withElysia("],
    ["nestjs", "node", "@sentry/nestjs", 'import "./instrument";'],
  ] as const;

  it.each(SERVER_CASES)(
    "loads Sentry before %s in dev, start and the bundle",
    async (backend, runtime, sdk, capture) => {
      const files = await generateFiles({ backend, runtime, api: "none" });
      const { scripts } = JSON.parse(read(files, "apps/server/package.json"));
      const flag = runtime === "bun" ? "--preload" : "--import";

      expect(dependencies(files, "server")).toEqual([sdk]);
      expect(scripts.dev).toMatch(new RegExp(`${flag} \\./(src|dist)/instrument\\.m?[jt]s`));
      expect(scripts.start).toContain(`${flag} ./dist/instrument.mjs`);
      expect(read(files, "apps/server/tsdown.config.ts")).toContain("./src/instrument.ts");
      expect(read(files, "apps/server/src/index.ts")).toContain(capture);
      expect(read(files, "apps/server/.env")).toMatch(/^SENTRY_DSN=$/m);
      expect(read(files, "packages/env/src/server.ts")).toMatch(/SENTRY_DSN: .*optional\(\)/);
    },
  );

  it("uses the Cloudflare SDK on Workers, without a preload", async () => {
    const files = await generateFiles({
      runtime: "workers",
      serverDeploy: "cloudflare",
      webDeploy: "cloudflare",
    });

    expect(dependencies(files, "server")).toEqual(["@sentry/cloudflare"]);
    expect(read(files, "apps/server/src/index.ts")).toContain("Sentry.withSentry(");
    expect(files.has("apps/server/src/instrument.ts")).toBe(false);
  });

  it("skips expected 4xx where the SDK would report them", async () => {
    const elysia = await generateFiles({ backend: "elysia", runtime: "node", api: "none" });
    expect(read(elysia, "apps/server/src/index.ts")).toContain("shouldHandleError: (context) =>");

    const start = await generateFiles({ frontend: ["tanstack-start"] });
    expect(read(start, "apps/web/src/instrument.server.ts")).toContain("beforeSend:");
    expect(read(start, "apps/web/src/start.ts")).toContain("createCsrfMiddleware");
  });

  it("reports render errors the routers catch before the global handler", async () => {
    const spa = await generateFiles({});
    expect(read(spa, "apps/web/src/main.tsx")).toContain("{ onCaughtError }");

    const start = await generateFiles({ frontend: ["tanstack-start"] });
    expect(read(start, "apps/web/src/client.tsx")).toContain("{ onCaughtError }");

    const solid = await generateFiles({ frontend: ["solid"], api: "orpc" });
    expect(read(solid, "apps/web/src/main.tsx")).toContain("defaultErrorComponent: ErrorComponent");
  });

  it("registers the Vite plugin the browser SDK needs on SvelteKit 3", async () => {
    const files = await generateFiles({ frontend: ["svelte"], api: "orpc" });
    expect(read(files, "apps/web/vite.config.ts")).toMatch(/sentrySvelteKit\([\s\S]*sveltekit\(/);
  });

  it("imports the API error helper from a path that exists in every fullstack app", async () => {
    for (const frontend of ["next", "nuxt", "svelte", "astro", "tanstack-start"] as const) {
      const files = await generateFiles({
        frontend: [frontend],
        backend: "self",
        runtime: "none",
        api: "orpc",
      });
      const route = [...files].find(
        ([path, content]) => path.includes("rpc") && content.includes("captureApiError("),
      );
      if (!route) throw new Error(`No RPC route captures errors in ${frontend}`);

      const [path, content] = route;
      const specifier = content.match(/from "([^"]*capture-api-error[^"]*)"/)?.[1] ?? "";
      const target = specifier.startsWith(".")
        ? join(dirname(path), specifier)
        : specifier.replace(/^(@|#(?=lib))\/?/, "apps/web/src/");
      expect(files.has(target.replace(/(\.ts)?$/, ".ts"))).toBe(true);
    }
  });

  it("captures API errors inside fullstack apps with a private DSN", async () => {
    const files = await generateFiles({ frontend: ["next"], backend: "self", runtime: "none" });

    expect(read(files, "apps/web/src/app/api/trpc/[trpc]/route.ts")).toContain("captureApiError");
    expect(read(files, "apps/web/src/sentry.server.config.ts")).toContain("env.SENTRY_DSN");
    expect(read(files, "apps/web/.env")).toMatch(/^SENTRY_DSN=$/m);
  });

  it("leaves the request body to the Elysia routes that read it", async () => {
    const stack: Stack = {
      backend: "elysia",
      auth: "better-auth",
      database: "sqlite",
      orm: "drizzle",
      payments: ["stripe", "abacatepay"],
      examples: ["ai"],
    };
    // Each route up to the next one, so its options are included.
    const routes = (source: string): string[] =>
      source.split(/\n\t(?=\.(?:all|post|get)\()/).slice(1);

    for (const api of ["trpc", "orpc"] as const) {
      const sentry = await generateFiles({ ...stack, api });
      const unprotected = routes(read(sentry, "apps/server/src/index.ts"))
        .filter((route) => /^\.(all|post)\(/.test(route) && !/parse: "none"/.test(route))
        .map((route) => route.split("\n")[0]);
      expect(unprotected).toEqual([]);
    }

    const plain = await generateFiles({ ...stack, observability: "none" });
    expect(read(plain, "apps/server/src/index.ts")).not.toContain('parse: "none"');
  });

  it("captures server errors whoever writes the framework's entry files", async () => {
    const svelte = { frontend: ["svelte"], api: "orpc" } satisfies Stack;
    const database = { database: "sqlite", orm: "drizzle" } satisfies Stack;
    const self = { backend: "self", runtime: "none" } satisfies Stack;
    const hooks = "apps/web/src/hooks.server.ts";
    const start = "apps/web/src/start.ts";
    const cases: [Stack, string, string[]][] = [
      [svelte, hooks, ["Sentry.handleErrorWithSentry()"]],
      [
        { ...svelte, ...self },
        hooks,
        ["Sentry.handleErrorWithSentry()", 'import "./lib/orpc.server"'],
      ],
      [
        { ...svelte, ...self, ...database, auth: "better-auth" },
        hooks,
        ["Sentry.handleErrorWithSentry()", 'import "./lib/orpc.server"', "svelteKitHandler"],
      ],
      [{ frontend: ["tanstack-start"], ...self }, start, ["sentryGlobalRequestMiddleware"]],
      [
        { frontend: ["tanstack-start"], auth: "clerk" },
        start,
        ["sentryGlobalRequestMiddleware", "clerkMiddleware()"],
      ],
    ];

    for (const [stack, path, expected] of cases) {
      const content = read(await generateFiles(stack), path);
      for (const snippet of expected) expect(content).toContain(snippet);
    }
  });

  it("removes private data from what the SDK still collects", async () => {
    const files = await generateFiles({});
    const source = read(files, "apps/web/src/lib/sentry-options.ts");
    expect(read(files, "apps/server/src/lib/sentry-options.ts")).toBe(
      source.replace("@sentry/react", "@sentry/bun"),
    );
    expect(source).toContain("satisfies ExhaustiveDataCollection");

    const script = new Bun.Transpiler({ loader: "ts" }).transformSync(source);
    const { sentryOptions } = await import(
      `data:text/javascript;base64,${Buffer.from(script).toString("base64")}`
    );
    const page =
      "https://app.test/inbox?token=secret-query&name=O'Brien(x)secret#access_token=secret";
    const sent = JSON.stringify(
      sentryOptions.beforeSend({
        user: { id: "secret" },
        server_name: "secret-host",
        message: `Failed at ${page}`,
        transaction: "GET /inbox?token=secret",
        request: {
          method: "GET",
          url: page,
          headers: { a: "secret" },
          cookies: {},
          data: "secret",
        },
        exception: {
          values: [
            {
              type: "Error",
              value: "No account for jane.secret@mail.test\nparams: secret,secret",
              stacktrace: { frames: [{ filename: page, abs_path: page, function: "load" }] },
            },
            { value: `Unexpected token 's', "secret-body" is not valid JSON` },
          ],
        },
        breadcrumbs: [{ category: "fetch", data: { url: page, "url.query": "token=secret" } }],
        contexts: { nextjs: { request_path: "/inbox?token=secret" } },
        extra: {
          __serialized__: { password: "secret" },
          arguments: [{ target: 'button[aria-label="secret"]' }],
        },
      }),
    );

    expect(sent).not.toContain("secret");
    expect(sent).toContain("https://app.test/inbox");
    expect(sent).toContain('"function":"load"');
    expect(sent).toContain("No account for [email]");
    expect(sentryOptions.beforeBreadcrumb({ category: "ui.click", message: "Jane" })).toBeNull();
    expect(sentryOptions.integrations([{ name: "Console" }, { name: "GlobalHandlers" }])).toEqual([
      { name: "GlobalHandlers" },
    ]);
  });

  it("collects no personal data and ships no DSN, tracing or replay", async () => {
    const files = await generateFiles({ frontend: ["next"] });
    const options = read(files, "apps/web/src/lib/sentry-options.ts");

    expect(options).toContain("userInfo: false");
    expect(options).toContain("httpBodies: []");
    for (const [path, content] of files) {
      expect(`${path}: ${content}`).not.toMatch(
        /ingest\.[a-z.]*sentry\.io|tracesSampleRate|replayIntegration|replaysSession/i,
      );
    }
  });

  it("explains the setup and source maps in the README", async () => {
    const readme = read(await generateFiles({ frontend: ["next"] }), "README.md");

    expect(readme).toContain("## Sentry Setup");
    expect(readme).toContain("SENTRY_AUTH_TOKEN");
    expect(readme).toContain("no longer ends the process");

    const nuxt = read(await generateFiles({ frontend: ["nuxt"], api: "orpc" }), "README.md");
    expect(nuxt).toContain("apps/web/shared/utils/sentry-options.ts");

    const start = read(await generateFiles({ frontend: ["tanstack-start"] }), "README.md");
    expect(start).toContain("route `loader` are not reported");
  });

  it("works together with Himetrica", async () => {
    const files = await generateFiles({ observability: ["himetrica", "sentry"] });
    const entry = read(files, "apps/web/src/main.tsx");

    expect(entry).toContain('import "./lib/himetrica";');
    expect(entry).toContain('import "./instrument";');
  });

  it("rejects stacks Sentry cannot cover with a clear message", async () => {
    await expect(generateFiles({ frontend: ["next"], webDeploy: "cloudflare" })).rejects.toThrow(
      "Sentry is not supported with '--web-deploy cloudflare'",
    );
    await expect(
      generateFiles({ frontend: ["native-bare"], backend: "none", runtime: "none", api: "none" }),
    ).rejects.toThrow("Sentry requires a web frontend or a dedicated server backend");
  });
});

describe("observability CLI flag processing", () => {
  it("defaults interactive and --yes paths to no observability provider", () => {
    expect(DEFAULT_CONFIG.observability).toEqual([]);
  });

  it("keeps --observability from Stack Builder commands in processFlags", () => {
    const noneConfig = processFlags({
      observability: "none",
      payments: "none",
      backend: "none",
    });
    expect(noneConfig.observability).toEqual([]);
    expect(noneConfig.payments).toEqual([]);

    const himetricaConfig = processFlags({
      observability: "himetrica",
      backend: "hono",
    });
    expect(himetricaConfig.observability).toEqual(["himetrica"]);
  });

  it("uses --disable-observability in the reproducible create command", () => {
    const config = {
      projectName: "atscopilot",
      projectDir: "/tmp/atscopilot",
      relativePath: "atscopilot",
      frontend: ["tanstack-router"],
      backend: "none",
      runtime: "none",
      database: "none",
      orm: "none",
      api: "none",
      auth: "none",
      payments: [],
      observability: "none",
      communication: [],
      addons: ["biome"],
      examples: [],
      dbSetup: "none",
      packageManager: "bun",
      git: true,
      install: true,
      webDeploy: "vercel",
      serverDeploy: "none",
    } satisfies ProjectConfig;

    const command = generateReproducibleCommand(config);
    expect(command).toContain("--disable-observability");
    expect(command).toContain("--payments none");
  });
});
