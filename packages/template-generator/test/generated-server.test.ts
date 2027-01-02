import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { createHmac } from "node:crypto";
import { mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import type { ProjectConfig } from "@kubojs/types";
import { Project } from "ts-morph";

import { generate } from "../src/generator";
import { EMBEDDED_TEMPLATES } from "../src/templates.generated";
import type { VirtualNode } from "../src/types";

const baseConfig: ProjectConfig = {
  projectName: "generated",
  projectDir: "/virtual/generated",
  relativePath: "generated",
  frontend: ["tanstack-router"],
  backend: "hono",
  runtime: "bun",
  database: "sqlite",
  orm: "drizzle",
  auth: "better-auth",
  payments: [],
  observability: [],
  communication: [],
  addons: ["turborepo"],
  examples: [],
  testing: [],
  dbSetup: "none",
  api: "orpc",
  packageManager: "bun",
  install: false,
  git: false,
  webDeploy: "none",
  serverDeploy: "none",
};

function findFile(nodes: readonly VirtualNode[], segments: readonly string[]): string | undefined {
  const [name, ...rest] = segments;
  const node = nodes.find((candidate) => candidate.name === name);
  if (!node) return undefined;
  return node.type === "file" ? node.content : findFile(node.children, rest);
}

async function generateFile(config: Partial<ProjectConfig>, path: string): Promise<string> {
  const result = await generate({
    config: { ...baseConfig, ...config },
    templates: EMBEDDED_TEMPLATES,
  });
  if (result.isErr()) throw result.error;

  const content = findFile(result.value.root.children, path.split("/"));
  if (content === undefined) throw new Error(`${path} was not generated`);
  return content;
}

async function serverDependencies(config: Partial<ProjectConfig>): Promise<object> {
  return JSON.parse(await generateFile(config, "apps/server/package.json")).dependencies;
}

describe("SQLite server bundle", () => {
  const servers: Array<Partial<ProjectConfig>> = [
    { backend: "hono", runtime: "bun" },
    { backend: "hono", runtime: "node" },
    { backend: "elysia", runtime: "bun" },
    { backend: "express", runtime: "node" },
    { backend: "fastify", runtime: "node" },
  ];

  // tsdown keeps only the server's own dependencies out of dist. A bundled libsql cannot
  // find @libsql/<platform>, so the built server would not start.
  for (const server of servers) {
    for (const orm of ["drizzle", "prisma"] as const) {
      it(`keeps libsql external with ${server.backend} on ${server.runtime} and ${orm}`, async () => {
        expect(await serverDependencies({ ...server, orm })).toHaveProperty("libsql");
      });
    }
  }

  it("does not add libsql to Workers or to other databases", async () => {
    const workers = { runtime: "workers", dbSetup: "d1", serverDeploy: "cloudflare" } as const;
    expect(await serverDependencies(workers)).not.toHaveProperty("libsql");
    expect(await serverDependencies({ database: "postgres" })).not.toHaveProperty("libsql");
  });
});

describe("Node dev script", () => {
  const packageJson = async (config: Partial<ProjectConfig>) =>
    JSON.parse(await generateFile({ runtime: "node", ...config }, "apps/server/package.json"));

  // tsx drops the decorator metadata that NestJS reads for injection and validation.
  it("runs NestJS through tsdown", async () => {
    const { scripts, devDependencies } = await packageJson({
      backend: "nestjs",
      database: "postgres",
      orm: "prisma",
      api: "none",
    });
    expect(scripts.dev).toBe('tsdown --watch --on-success "node dist/index.mjs"');
    expect(devDependencies).toHaveProperty("tsdown");
    expect(devDependencies).not.toHaveProperty("tsx");
  });

  it.each(["hono", "express", "fastify", "elysia"] as const)(
    "keeps tsx with %s",
    async (backend) => {
      const { scripts, devDependencies } = await packageJson({ backend });
      expect(scripts.dev).toBe("tsx watch src/index.ts");
      expect(devDependencies).toHaveProperty("tsx");
    },
  );
});

describe("private data service", () => {
  // The Clerk context always has a null session, so session.user does not type-check.
  it.each(["trpc", "orpc"] as const)(
    "reads the user of each auth provider with %s",
    async (api) => {
      const path = "apps/api/src/modules/auth/service.ts";

      expect(await generateFile({ api, auth: "clerk" }, path)).toContain("user: ctx.auth?.userId,");
      expect(await generateFile({ api }, path)).toContain("user: ctx.session?.user,");
    },
  );
});

describe("Next.js fullstack image", () => {
  const next: Partial<ProjectConfig> = {
    frontend: ["next"],
    backend: "self",
    runtime: "none",
    webDeploy: "docker",
  };
  const dockerfile = (config: Partial<ProjectConfig>) =>
    generateFile({ ...next, ...config }, "apps/web/Dockerfile");

  it("has build placeholders only in the builder stage", async () => {
    const [builder = "", runner = ""] = (await dockerfile({ payments: ["stripe"] })).split(
      " AS runner",
    );

    expect(builder).toContain("ENV DATABASE_URL=:memory:");
    expect(builder).toContain("ENV STRIPE_SECRET_KEY=build-time-placeholder");
    expect(runner).not.toMatch(/DATABASE_URL|STRIPE_SECRET_KEY/);
  });

  it("has no placeholder for what the project does not use", async () => {
    const content = await dockerfile({ database: "none", orm: "none", auth: "none" });
    expect(content).not.toMatch(/DATABASE_URL|STRIPE_SECRET_KEY/);
  });
});

describe("Stripe", () => {
  const stripe: Partial<ProjectConfig> = { payments: ["stripe"] };

  // The SDK types accept only the API version of the installed release.
  it("pins the API version of the minimum SDK release", async () => {
    const { dependencies } = JSON.parse(
      await generateFile(stripe, "packages/payments/package.json"),
    );
    const client = await generateFile(stripe, "packages/payments/src/lib/stripe.ts");

    expect(dependencies.stripe).toBe("^22.6.2");
    expect(client).toContain('apiVersion: "2026-08-26.dahlia"');
    expect(client).toContain("Promise<StripeWebhookResult>");
  });

  it("links the payments package to a web app with a separate server", async () => {
    const web = JSON.parse(await generateFile(stripe, "apps/web/package.json"));
    expect(web.dependencies).toHaveProperty("@generated/payments");
  });
});

describe("generated code under noUnusedLocals and vue-tsc", () => {
  it("names the Elysia app only when something uses it", async () => {
    const entry = "apps/server/src/index.ts";
    const standalone = await generateFile({ backend: "elysia" }, entry);
    const vercel = await generateFile({ backend: "elysia", serverDeploy: "vercel" }, entry);

    expect(standalone).toContain("new Elysia()");
    expect(standalone).not.toContain("const app =");
    expect(vercel).toContain("const app = new Elysia()");
    expect(vercel).toContain("export default app;");
  });

  // Passing `regenerate` itself would hand it the MouseEvent as chat options.
  it("calls regenerate without the click event in the Nuxt AI page", async () => {
    const page = await generateFile(
      { frontend: ["nuxt"], examples: ["ai"] },
      "apps/web/app/pages/ai.vue",
    );
    expect(page).toContain('@reload="regenerate()"');
  });
});

describe("AbacatePay under check-types", () => {
  const abacatepay: Partial<ProjectConfig> = { payments: ["abacatepay"], api: "none" };

  // Imports stay unresolved, so only errors of the file itself count.
  function findErrors(source: string) {
    const project = new Project({
      useInMemoryFileSystem: true,
      compilerOptions: { strict: true, noUnusedLocals: true, noUnusedParameters: true },
    });
    const file = project.createSourceFile("file.ts", source);
    const ownErrors = new Set([2322, 6133, 6192, 6198]);
    return file
      .getPreEmitDiagnostics()
      .filter((diagnostic) => ownErrors.has(diagnostic.getCode()))
      .map((diagnostic) => `${diagnostic.getLineNumber()}: ${diagnostic.getMessageText()}`);
  }

  it.each(
    (["hono", "express", "fastify", "elysia"] as const).flatMap((backend) =>
      (["none", "better-auth"] as const).map((auth) => ({ backend, auth })),
    ),
  )("has no unused variable in $backend with auth $auth", async ({ backend, auth }) => {
    const source = await generateFile({ ...abacatepay, backend, auth }, "apps/server/src/index.ts");

    expect(findErrors(source)).toEqual([]);
    // Without Better Auth there is no BETTER_AUTH_URL to parse the webhook address with.
    expect(source).not.toContain("env.BETTER_AUTH_URL");
  });

  it.each(["drizzle", "prisma"] as const)("imports only what %s uses", async (orm) => {
    const path = "packages/db/src/abacatepay.ts";
    const server = await generateFile({ ...abacatepay, orm }, path);
    const workers = await generateFile(
      { ...abacatepay, orm, runtime: "workers", serverDeploy: "cloudflare", dbSetup: "d1" },
      path,
    );

    expect(findErrors(server)).toEqual([]);
    expect(findErrors(workers)).toEqual([]);
  });

  // Hono and Elysia reject a plain `number` as a status.
  it("returns literal statuses from the webhook", async () => {
    const source = await generateFile(abacatepay, "packages/payments/src/lib/abacatepay.ts");
    const check = `export async function check(): Promise<200 | 400 | 401> {
      return (await processAbacatePayWebhook("", "")).status;
    }`;

    expect(findErrors(`${source}\n${check}`)).toEqual([]);
  });
});

describe("MySQL login without TLS", () => {
  const mysql: Partial<ProjectConfig> = { database: "mysql", dbSetup: "docker", api: "none" };
  const parameter = "allowPublicKeyRetrieval";
  let directory = "";

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), "kubo-mysql-"));
  });

  afterAll(() => rm(directory, { recursive: true, force: true }));

  async function readAdapterConfig(runtime: ProjectConfig["runtime"], databaseUrl: string) {
    const root = join(directory, runtime);
    const files = {
      "src/index.ts": await generateFile(
        { ...mysql, orm: "prisma", runtime },
        "packages/db/src/index.ts",
      ),
      "prisma/generated/client.ts":
        "export class PrismaClient { constructor({ adapter }) { this.adapter = adapter; } }",
      "node_modules/@generated/env/server.ts": "export const env = process.env;",
      "node_modules/@prisma/adapter-mariadb/index.ts":
        "export class PrismaMariaDb { constructor(config) { this.config = config; } }",
    };
    for (const [path, content] of Object.entries(files)) {
      await Bun.write(join(root, path), content);
    }

    const script = `const { createPrismaClient } = await import("./src/index.ts");
      console.log(JSON.stringify(createPrismaClient().adapter.config));`;
    const child = Bun.spawn([process.execPath, "-e", script], {
      cwd: root,
      env: { PATH: process.env.PATH, DATABASE_URL: databaseUrl },
      stdout: "pipe",
      stderr: "inherit",
    });
    return JSON.parse(await new Response(child.stdout).text());
  }

  it.each(["bun", "node", "workers"] as const)(
    "reaches the Prisma adapter only when the URL asks for it on %s",
    async (runtime) => {
      const url = "mysql://user:password@db.com:3307/shop";

      expect(await readAdapterConfig(runtime, `${url}?${parameter}=true`)).toEqual({
        host: "db.com",
        port: 3307,
        user: "user",
        password: "password",
        database: "shop",
        [parameter]: true,
      });
      expect(await readAdapterConfig(runtime, url)).toMatchObject({ [parameter]: false });
      expect(await readAdapterConfig(runtime, `${url}?${parameter}=false`)).toMatchObject({
        [parameter]: false,
      });
    },
  );

  it("is allowed in the private network of the Compose deploy", async () => {
    const url = `@mysql:3306/generated?${parameter}=true\n`;
    const deploy = { ...mysql, runtime: "node", serverDeploy: "docker" } as const;
    const fullstack = {
      ...mysql,
      frontend: ["next"],
      backend: "self",
      runtime: "none",
      webDeploy: "docker",
    } satisfies Partial<ProjectConfig>;

    expect(await generateFile(deploy, "docker-compose.yml")).toContain(url);
    expect(await generateFile(fullstack, "docker-compose.yml")).toContain(url);
  });

  it("is not a default", async () => {
    const drizzle = await generateFile(mysql, "packages/db/src/index.ts");
    // Without Docker, the URL is a placeholder that can become the address of a remote database.
    const env = await generateFile({ ...mysql, dbSetup: "none" }, "apps/server/.env");

    expect(drizzle).not.toContain(parameter);
    expect(env).toContain("DATABASE_URL=mysql://");
    expect(env).not.toContain(parameter);
  });
});

describe.each(["node", "bun"] as const)("Fastify webhooks on %s", (runtime) => {
  const config: Partial<ProjectConfig> = {
    backend: "fastify",
    runtime,
    api: "none",
    payments: ["abacatepay", "stripe"],
  };
  const env = {
    CORS_ORIGIN: "https://shop.com",
    ABACATEPAY_WEBHOOK_SECRET: "url-secret",
    ABACATEPAY_PUBLIC_KEY: "abacatepay-key",
    STRIPE_SECRET_KEY: "sk_test",
    STRIPE_WEBHOOK_SECRET: "whsec_test",
  };
  const installed = resolve(import.meta.dir, "../node_modules");
  const abacatepayPath = "/api/payments/abacatepay/webhook?webhookSecret=url-secret";
  const stripePath = "/api/payments/stripe/webhook";

  // Valid JSON that JSON.parse and JSON.stringify do not give back as it came.
  const bodies = [
    ["compact", (id: string) => `{"id":"${id}","type":"ping"}`],
    ["spaces", (id: string) => `{ "id": "${id}",\n  "type": "ping" }`],
    ["a unicode escape", (id: string) => `{"id":"${id}","type":"ping","name":"Jo\\u00e3o"}`],
    ["an escaped slash", (id: string) => `{"id":"${id}","type":"ping","url":"https:\\/\\/a.com"}`],
    ["1.0", (id: string) => `{"id":"${id}","type":"ping","amount":1.0}`],
    ["1e2", (id: string) => `{"id":"${id}","type":"ping","amount":1e2}`],
    ["a repeated key", (id: string) => `{"id":"${id}","type":"ping","a":1,"a":2}`],
    ["numeric keys out of order", (id: string) => `{"id":"${id}","type":"ping","a":{"2":1,"1":2}}`],
  ] as const;

  let directory = "";
  let address = "";
  let log = "";
  let stop = async () => {};

  const signAbacatePay = (body: string) => ({
    "x-webhook-signature": createHmac("sha256", env.ABACATEPAY_PUBLIC_KEY)
      .update(body)
      .digest("base64"),
  });

  function signStripe(body: string) {
    const time = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", env.STRIPE_WEBHOOK_SECRET)
      .update(`${time}.${body}`)
      .digest("hex");
    return { "stripe-signature": `t=${time},v1=${signature}` };
  }

  async function post(path: string, body: string, headers: Record<string, string> = {}) {
    const response = await fetch(`${address}${path}`, {
      method: "POST",
      body,
      headers: { "content-type": "application/json", ...headers },
    });
    return { status: response.status, body: await response.json() };
  }

  const countFulfilled = async (id: string) =>
    (await Bun.file(log).text()).split("\n").filter((line) => line === `fulfilled ${id}`).length;

  async function waitForAddress(isRunning: () => boolean) {
    while (isRunning()) {
      const match = (await Bun.file(log).text()).match(/listening at (http:\/\/127\.0\.0\.1:\d+)/);
      if (match?.[1]) return match[1];
      await Bun.sleep(50);
    }
    throw new Error(`The generated server stopped: ${await Bun.file(log).text()}`);
  }

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), "kubo-fastify-"));
    const modules = join(directory, "node_modules");
    const packages = ["fastify", "@fastify/cors", "stripe"];
    for (const name of packages) {
      await mkdir(dirname(join(modules, name)), { recursive: true });
      await symlink(join(installed, name), join(modules, name));
    }

    const server = await generateFile(config, "apps/server/src/index.ts");
    const files = {
      "server.ts": server
        .replace("port: 3000", 'port: 0, host: "127.0.0.1"')
        // The project's README asks for this handler to fulfill the order.
        .replace(
          "processStripeWebhook(request.body, signature)",
          'processStripeWebhook(request.body, signature, (event) => console.log("fulfilled", event.id))',
        ),
      "node_modules/@generated/payments/lib/abacatepay.ts": await generateFile(
        config,
        "packages/payments/src/lib/abacatepay.ts",
      ),
      "node_modules/@generated/payments/lib/stripe.ts": await generateFile(
        config,
        "packages/payments/src/lib/stripe.ts",
      ),
      "node_modules/@generated/env/server.ts": `export const env = ${JSON.stringify(env)};`,
      // Answers with the body that the generated route read.
      "node_modules/@generated/auth/index.ts":
        "export const auth = { handler: async (request) => new Response(await request.text()) };",
      "node_modules/@generated/db/abacatepay.ts": `const events = new Set();
        export const hasAbacatePayWebhookEvent = async (id) => events.has(id);
        export const recordAbacatePayWebhookEvent = async ({ eventId }) => events.add(eventId);
        export const markAbacatePayCheckoutCompleted = async () => {};
        export const createAbacatePayCheckout = async () => {};
        export const findAbacatePayCheckout = async () => null;`,
    };
    for (const [path, content] of Object.entries(files)) {
      await Bun.write(join(directory, path), content);
    }

    // Each runtime loads its own build of packages such as Stripe.
    await Bun.build({
      entrypoints: [join(directory, "server.ts")],
      outdir: directory,
      naming: "server.mjs",
      target: "node",
      external: packages,
    });
    log = join(directory, "server.log");
    await Bun.write(log, "");
    const child = Bun.spawn([runtime === "bun" ? process.execPath : "node", "server.mjs"], {
      cwd: directory,
      env: { PATH: process.env.PATH },
      stdout: Bun.file(log),
      stderr: "inherit",
    });
    stop = async () => {
      child.kill();
      await child.exited;
    };
    address = await waitForAddress(() => child.exitCode === null);
  });

  afterAll(async () => {
    await stop();
    await rm(directory, { recursive: true, force: true });
  });

  it.each(bodies)("accepts a signed body with %s", async (name, createBody) => {
    const body = createBody(`event ${name}`);

    expect(await post(abacatepayPath, body, signAbacatePay(body))).toEqual({
      status: 200,
      body: { ok: true, ignored: true },
    });
    expect((await post(stripePath, body, signStripe(body))).status).toBe(200);
  });

  it("hands a Stripe event to the project only with a valid signature", async () => {
    const createBody = (id: string) =>
      `{ "id": "${id}", "type": "checkout.session.completed", "data": { "object": { "id": "cs_1" } } }`;
    const paid = createBody("evt_paid");
    const forged = createBody("evt_forged");

    expect(await post(stripePath, forged, signStripe(paid))).toEqual({
      status: 400,
      body: { error: "Invalid signature" },
    });
    expect((await post(stripePath, forged)).status).toBe(400);
    expect(await post(stripePath, paid, signStripe(paid))).toEqual({
      status: 200,
      body: {
        received: true,
        eventId: "evt_paid",
        eventType: "checkout.session.completed",
        checkoutSessionId: "cs_1",
      },
    });
    expect(await countFulfilled("evt_paid")).toBe(1);
    expect(await countFulfilled("evt_forged")).toBe(0);
  });

  it("processes a repeated AbacatePay event once", async () => {
    const body = '{ "id": "paid", "event": "checkout.completed", "data": { "id": "bill_1" } }';
    const headers = signAbacatePay(body);

    expect((await post(abacatepayPath, body, headers)).body).toEqual({ ok: true });
    expect(await post(abacatepayPath, body, headers)).toEqual({
      status: 200,
      body: { ok: true, duplicate: true },
    });
  });

  it("rejects a wrong signature, a missing signature and a missing secret", async () => {
    const body = '{"id":"rejected","type":"ping"}';
    const other = `${body} `;
    const withoutSecret = "/api/payments/abacatepay/webhook";

    expect((await post(abacatepayPath, body, signAbacatePay(other))).status).toBe(401);
    expect((await post(abacatepayPath, body)).status).toBe(400);
    expect((await post(withoutSecret, body, signAbacatePay(body))).status).toBe(401);
    expect((await post(stripePath, body, signStripe(other))).status).toBe(400);
    expect((await post(stripePath, body)).status).toBe(400);
  });

  it("still parses JSON in the other routes", async () => {
    const path = "/api/auth/sign-in/email";

    expect(await post(path, '{ "email": "a@b.com", "count": 1.0 }')).toEqual({
      status: 200,
      body: { email: "a@b.com", count: 1 },
    });
    expect((await post(path, "{ invalid")).status).toBe(400);
  });
});
