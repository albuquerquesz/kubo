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

  const DSN_STACKS = [
    { backend: "hono", runtime: "bun" },
    { backend: "convex", runtime: "none" },
    { backend: "none", runtime: "none" },
    { backend: "self", runtime: "none" },
  ] as const;
  /** Backends the compatibility rules refuse for a frontend. */
  const REFUSED_BACKENDS = new Map([
    ["react-router", ["self"]],
    ["tanstack-router", ["self"]],
    ["solid", ["self", "convex"]],
    ["astro", ["convex"]],
  ]);
  const PROVIDERS: Stack["observability"][] = ["sentry", ["himetrica", "sentry"]];

  it.each(WEB_CASES)(
    "declares the public DSN for %s on every backend",
    async (frontend, _sdk, _init, dsn) => {
      const stacks = DSN_STACKS.filter(
        ({ backend }) => !REFUSED_BACKENDS.get(frontend)?.includes(backend),
      );

      for (const stack of stacks) {
        for (const observability of PROVIDERS) {
          const files = await generateFiles({
            ...stack,
            frontend: [frontend],
            api: "none",
            observability,
          });
          const env = read(files, "packages/env/src/web.ts");

          expect(env).toContain(`${dsn}: z.url().optional()`);
          expect(env.includes("HIMETRICA_API_KEY")).toBe(observability !== "sentry");
          expect(read(files, "apps/web/.env")).toMatch(new RegExp(`^${dsn}=$`, "m"));
        }
      }
    },
  );

  it.each(WEB_CASES)(
    "passes the public DSN to the Docker build of %s",
    async (frontend, _sdk, _init, dsn) => {
      const files = await generateFiles({
        frontend: [frontend],
        backend: "none",
        runtime: "none",
        api: "none",
        webDeploy: "docker",
      });
      const buildFiles = ["apps/web/Dockerfile", "docker-compose.yml", ".env"]
        .map((path) => files.get(path) ?? "")
        .join("\n");
      // Nuxt reads the DSN when the container starts.
      const bakesDsn = frontend !== "nuxt";

      expect(buildFiles.includes(`ARG ${dsn}\nENV ${dsn}=$${dsn}\n`)).toBe(bakesDsn);
      expect(buildFiles.includes(`${dsn}: \${${dsn}:-}`)).toBe(bakesDsn);
      expect(buildFiles.includes(`\n${dsn}=`)).toBe(bakesDsn);
    },
  );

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
        .filter((route) => /^\.(all|post)\(/.test(route) && /\brequest\b/.test(route))
        .filter((route) => !/parse: "none"/.test(route))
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

  async function loadSentryOptions(source: string) {
    const script = new Bun.Transpiler({ loader: "ts" }).transformSync(source);
    const url = URL.createObjectURL(new Blob([script], { type: "text/javascript" }));
    const { sentryOptions } = await import(url);
    return sentryOptions;
  }

  it("cleans error messages from databases, runtimes and URLs", async () => {
    const files = await generateFiles({});
    const options = await loadSentryOptions(read(files, "apps/web/src/lib/sentry-options.ts"));
    const clean = (message: string): string => options.beforeSend({ message }).message;
    const prismaCall =
      'Invalid `prisma.user.create()` invocation in\n/app/index.ts:12:3\n\n→ 12 create({\n  data: {\n    name: "secret"\n  }\n})';

    expect(clean("maria@163.com and jane%40mail.test")).toBe("[email] and [email]");
    expect(clean("at /node_modules/next@16.1.2/x.js")).toBe("at /node_modules/next@16.1.2/x.js");
    expect(clean("postgres://app:secret@localhost:5432/db")).toBe(
      "postgres://app:@localhost:5432/db",
    );
    expect(clean(`${prismaCall}\n\nArgument \`email\` is missing.`)).toBe(
      "Invalid `prisma.user.create()` failed: Argument `email` is missing.",
    );
    expect(clean(prismaCall)).toBe("Invalid `prisma.user.create()` failed");
    expect(clean(`JSON Parse error: Unexpected identifier "secret"`)).toBe(
      "JSON Parse error: Unexpected identifier",
    );
    expect(clean(`Unexpected token 's', "secret" is not valid JSON`)).toBe(
      "Unexpected token 's' in JSON",
    );
  });

  const CPF = "987.654.321-00";
  const withFields = (error: Error, fields: object): Error => Object.assign(error, fields);

  /** What each driver throws, copied from real databases that refused a value. */
  const DATABASE_CASES: [string, Error, string][] = [
    [
      "mysql2 and mariadb",
      withFields(new Error(`Duplicate entry '${CPF}' for key 'PRIMARY'`), {
        code: "ER_DUP_ENTRY",
        errno: 1062,
        sqlState: "23000",
      }),
      "ER_DUP_ENTRY",
    ],
    [
      "pg",
      withFields(new Error(`invalid input syntax for type integer: "${CPF}"`), {
        name: "error",
        severity: "ERROR",
        code: "22P02",
      }),
      "22P02",
    ],
    [
      "postgres.js",
      withFields(new Error('value "98765432100" is out of range for type integer'), {
        name: "PostgresError",
        severity: "ERROR",
        code: "22003",
      }),
      "22003",
    ],
    [
      "Neon",
      withFields(new Error(`Key (cpf)=(${CPF}) already exists.`), {
        name: "NeonDbError",
        code: "23505",
      }),
      "23505",
    ],
    [
      "libSQL",
      withFields(new Error(`SQLITE_ERROR: no such column: ${CPF}`), {
        name: "LibsqlError",
        code: "SQLITE_ERROR",
        cause: withFields(new Error(`no such column: ${CPF}`), { name: "SqliteError" }),
      }),
      "SQLITE_ERROR",
    ],
    [
      "D1",
      new Error(`D1_ERROR: no such column: ${CPF}: SQLITE_ERROR`, {
        cause: new Error(`no such column: ${CPF}: SQLITE_ERROR`),
      }),
      "SQLITE_ERROR",
    ],
    [
      "MongoDB",
      withFields(new Error(`E11000 duplicate key error dup key: { cpf: "${CPF}" }`), {
        name: "MongoServerError",
        code: 11000,
      }),
      "11000",
    ],
    [
      "Prisma",
      withFields(new Error(`Raw query failed. Message: \`refused "${CPF}"\``), {
        name: "PrismaClientKnownRequestError",
        code: "P2010",
        cause: withFields(new Error(`refused "${CPF}"`), { name: "DriverAdapterError" }),
      }),
      "P2010",
    ],
  ];

  /** Event the SDK builds: one item for each error in the chain of causes. */
  function createEvent(thrown: Error) {
    const values: object[] = [];
    for (let error: unknown = thrown; error instanceof Error; error = error.cause) {
      const frames = [{ filename: "/app/src/index.ts", function: "save", lineno: 7 }];
      values.unshift({ type: error.name, value: error.message, stacktrace: { frames } });
    }
    return {
      message: `Failed: ${thrown.message}`,
      exception: { values },
      breadcrumbs: [{ category: "console", message: `Error: ${thrown.message}` }],
      extra: { reason: thrown.message },
    };
  }

  it.each(DATABASE_CASES)("sends only the code of errors from %s", async (_, error, code) => {
    const files = await generateFiles({});
    const options = await loadSentryOptions(read(files, "apps/server/src/lib/sentry-options.ts"));
    const drizzle = withFields(new Error(`Failed query: select 1\nparams: ${CPF}`), {
      query: "select 1",
      params: [CPF],
      cause: error,
    });
    const wrapped = new Error(`Could not save: ${error.message}`, { cause: error });

    for (const thrown of [error, drizzle, wrapped, new AggregateError([error], "All failed")]) {
      const event = createEvent(thrown === drizzle || thrown === wrapped ? thrown : error);
      const sent = JSON.stringify(options.beforeSend(event, { originalException: thrown }));

      expect(sent).not.toMatch(/987|cpf/i);
      expect(sent).toContain(`"value":"[database error ${code}]"`);
      expect(sent).toContain('"function":"save","lineno":7');
      expect(sent).toContain(`"type":"${error.name}"`);
    }
  });

  it("recognizes Mongoose errors by the class they extend", async () => {
    class MongooseError extends Error {}
    Object.defineProperty(MongooseError.prototype, "name", { value: "MongooseError" });
    class CastError extends MongooseError {}
    Object.defineProperty(CastError.prototype, "name", { value: "CastError" });
    const files = await generateFiles({});
    const options = await loadSentryOptions(read(files, "apps/server/src/lib/sentry-options.ts"));
    const error = new CastError("Tried to set nested object field to primitive value `maria`");

    expect(
      options.beforeSend(createEvent(error), { originalException: error }).exception.values,
    ).toMatchObject([{ type: "CastError", value: "[database error]" }]);
  });

  it.each(["apps/server", "apps/web"])("still sends DOMException errors in %s", async (app) => {
    const options = await loadSentryOptions(
      read(await generateFiles({}), `${app}/src/lib/sentry-options.ts`),
    );
    const timeout = new DOMException("The operation timed out.", "TimeoutError");
    const aborted = new DOMException("The operation was aborted.", "AbortError");
    const wrapped = new Error("Payment API did not answer", { cause: timeout });

    for (const error of [timeout, aborted, wrapped]) {
      const event = createEvent(error);
      expect(options.beforeSend(structuredClone(event), { originalException: error })).toEqual(
        event,
      );
    }
  });

  /** Errors that fail while they are read, each with the CPF in the message. */
  const HOSTILE_CASES: [string, () => unknown][] = [
    [
      "a getter that throws",
      () =>
        Object.defineProperty(new Error(CPF), "cause", {
          get: () => {
            throw new Error(CPF);
          },
        }),
    ],
    [
      "a revoked proxy",
      () => {
        const { proxy, revoke } = Proxy.revocable(new Error(CPF), {});
        revoke();
        return proxy;
      },
    ],
    ["a revoked proxy as the cause", () => new Error(CPF, { cause: HOSTILE_CASES[1]?.[1]() })],
    [
      "a code without text",
      () => withFields(new Error(CPF), { sqlState: "23000", code: Object.create(null) }),
    ],
    ["a name without text", () => withFields(new Error(CPF), { name: Object.create(null) })],
    [
      "an endless chain of prototypes",
      () => {
        const endless: object = new Proxy(new Error(CPF), {
          getPrototypeOf: () => endless,
          get: () => Object.create(null),
        });
        return endless;
      },
    ],
    [
      "20,000 causes",
      () => {
        let error = new Error(CPF);
        for (let depth = 0; depth < 20_000; depth++) error = new Error(CPF, { cause: error });
        return error;
      },
    ],
  ];

  it.each(HOSTILE_CASES)("sends the event without messages after %s", async (_, createError) => {
    const files = await generateFiles({});
    const options = await loadSentryOptions(read(files, "apps/server/src/lib/sentry-options.ts"));
    // Not formatted as a CPF, so only hiding the message keeps it from being sent.
    const event = createEvent(new Error("refused 98765432100"));
    const sent = options.beforeSend(event, { originalException: createError() });

    expect(JSON.stringify(sent)).not.toContain("987");
    expect(sent.exception.values).toMatchObject([
      { type: "Error", value: "[unreadable error]", stacktrace: { frames: [{ lineno: 7 }] } },
    ]);
  });

  it("reads an error that is its own cause", async () => {
    const files = await generateFiles({});
    const options = await loadSentryOptions(read(files, "apps/server/src/lib/sentry-options.ts"));
    const error = new Error("Order 12 not found");
    error.cause = error;
    const sent = options.beforeSend({ message: error.message }, { originalException: error });

    expect(sent.message).toBe("Order 12 not found");
  });

  it.each([
    ["a severity", { severity: "high" }],
    ["a severity and a code of five letters", { severity: "high", code: "EPIPE" }],
    ["a severity and a code of the app", { severity: "high", code: "E1001" }],
    ["a code of the app", { code: "ORDER_NOT_FOUND" }],
    ["a query", { query: "orders", cause: new Error("Order 12 was deleted") }],
    ["a Node.js code", { code: "ENOENT", errno: -2, syscall: "open", path: "/app/orders" }],
    ["a Zod name", { name: "ZodError", issues: [{ code: "invalid_type", path: ["order"] }] }],
    [
      "Stripe fields",
      { type: "StripeInvalidRequestError", code: "resource_missing", statusCode: 404 },
    ],
  ])("keeps the message of errors with %s", async (_, fields) => {
    const files = await generateFiles({});
    const options = await loadSentryOptions(read(files, "apps/server/src/lib/sentry-options.ts"));
    const error = withFields(new Error("Order 12 not found"), fields);
    const event = createEvent(error);

    expect(options.beforeSend(structuredClone(event), { originalException: error })).toEqual(event);
  });

  it.each([
    [`Duplicate entry '${CPF}' for key 'PRIMARY'`, "Duplicate entry [value]"],
    [
      'invalid input syntax for type integer: "98x"',
      "invalid input syntax for type integer: [value]",
    ],
    ['invalid input value for enum role: "98x"', "invalid input value for enum role: [value]"],
    ['value "98765432100" is out of range', "value [value] is out of range"],
    ["Key (cpf)=(98765432100) already exists.", "Key (cpf)= [value]"],
    ['E11000 index: cpf_1 dup key: { cpf: "98765432100" }', "E11000 index: cpf_1 dup key: [value]"],
    [
      'Cast to Number failed for value "98x" (type string)',
      "Cast to Number failed for value [value]",
    ],
    ["Incorrect integer value: '98x' for column 'n'", "Incorrect integer value: [value]"],
    [`CPF ${CPF}, CNPJ 12.345.678/0001-95`, "CPF [cpf], CNPJ [cnpj]"],
    ["CNPJ 12.ABC.345/01DE-35", "CNPJ [cnpj]"],
    ["Invalid header Bearer abc.def-123", "Invalid header Bearer [token]"],
    ["Refused webhookSecret=abc", "Refused webhookSecret="],
    ["Refused webhookSecret: abc", "Refused webhookSecret: "],
    ['Refused {"webhookSecret":"abc d"}', 'Refused {"webhookSecret":""}'],
    ['"{\\"password\\":\\"abc\\"}"', '"{\\"password\\":\\"\\"}"'],
    ["Unexpected token: comma", "Unexpected token: comma"],
    ["Invalid header Bearer   abc", "Invalid header Bearer [token]"],
    ['malformed array literal: "98x"', "malformed array literal: [value]"],
    [
      "check the manual for the right syntax to use near 'O'Brien 98x' at line 1",
      "check the manual for the right syntax to use near [value] at line 1",
    ],
    ["Value '98x' not found in enum 'Role'", "Value [value] not found in enum 'Role'"],
    ["Key (lower(email), cpf)=(maria, 98x) exists.", "Key (lower(email), cpf)= [value]"],
    [
      '{"message":"invalid input syntax for type integer: \\"98x\\""}',
      '{"message":"invalid input syntax for type integer: [value]',
    ],
    ["postgres://app:se/cr@et@db.test/app", "postgres://app:@db.test/app"],
    ["Unknown user joão@exemplo.рф", "Unknown user [email]"],
    ["http://localhost:3000/@fs/app/a.ts", "http://localhost:3000/@fs/app/a.ts"],
  ])("cleans %s when only the text arrives", async (message, expected) => {
    const files = await generateFiles({});
    const options = await loadSentryOptions(read(files, "apps/web/src/lib/sentry-options.ts"));

    expect(options.beforeSend({ message }).message).toBe(expected);
  });

  it("cleans huge messages without blocking, whatever the cut leaves at the end", async () => {
    const files = await generateFiles({});
    const options = await loadSentryOptions(read(files, "apps/web/src/lib/sentry-options.ts"));
    const clean = (message: string): string => options.beforeSend({ message }).message;

    const start = performance.now();
    const pieces = [
      ", ",
      "a,",
      "?",
      "#",
      "a@",
      '"',
      "\n\n",
      "://",
      "` invocation",
      "a",
      "1.",
      "token",
    ];
    const openings = ["Bearer ", "Bearer", 'token"', "near '", "Value '", "api_key:", "://a:", 'value "', "Key (a", "Cast to a", "Duplicate entry '"];
    for (const piece of [...pieces, ...openings]) {
      const message = piece.repeat(1_000_000 / piece.length);
      const error = withFields(new Error(message), { sqlState: "23000", code: "ER_DUP_ENTRY" });
      const event = options.beforeSend(createEvent(error), { originalException: error });

      expect(clean(message).length).toBeLessThan(5000);
      expect(event.exception.values[0].value).toBe("[database error ER_DUP_ENTRY]");
    }
    // Messages of 1 MB. They take a few milliseconds; a quadratic pattern takes minutes.
    expect(performance.now() - start).toBeLessThan(1000);

    const secrets = [
      "maria.secret@163.com",
      "https://app.test/?token=secret",
      "postgres://app:secret@localhost/db",
    ];
    for (const secret of secrets) {
      for (let before = 1900; before <= 2001; before++) {
        expect(clean(`${"a".repeat(before)} ${secret} end ${"b ".repeat(200)}`)).not.toMatch(
          /secret|163/,
        );
      }
    }
  });

  it("does not start the SDK without a DSN", async () => {
    const webs = WEB_CASES.map(([frontend]): Stack => ({ frontend: [frontend], api: "orpc" }));
    const workers = { runtime: "workers", serverDeploy: "cloudflare" } satisfies Stack;
    for (const stack of [...webs, workers]) {
      for (const [path, content] of await generateFiles(stack)) {
        if (!/^apps\/.*\.tsx?$/.test(path)) continue;
        const calls = content.match(/^.*(?<!`)Sentry\.init\(/gm)?.length ?? 0;
        const guards = content.match(/^if \((dsn|env\.SENTRY_DSN && .*)\)/gm)?.length ?? 0;
        expect(`${path} ${guards}`).toBe(`${path} ${calls}`);
        if (content.includes("Sentry.withSentry("))
          expect(content).toContain("env.SENTRY_DSN\n\t?");
      }
    }
  });

  it("removes private data from what the SDK still collects", async () => {
    const files = await generateFiles({});
    const source = read(files, "apps/web/src/lib/sentry-options.ts");
    expect(read(files, "apps/server/src/lib/sentry-options.ts")).toBe(
      source.replace("@sentry/react", "@sentry/bun"),
    );
    expect(source).toContain("satisfies ExhaustiveDataCollection");

    const sentryOptions = await loadSentryOptions(source);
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
