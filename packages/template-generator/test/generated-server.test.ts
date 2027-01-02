import { describe, expect, it } from "bun:test";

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
