import { describe, expect, it } from "bun:test";

import { type CompatibilityIssueCode, evaluate, normalizeCompatibility } from "../src/index";
import type { ProjectConfigDraft } from "../src/types";

const validConfig: ProjectConfigDraft = {
  projectName: "example",
  database: "postgres",
  orm: "drizzle",
  backend: "hono",
  runtime: "bun",
  frontend: ["tanstack-router"],
  addons: [],
  examples: [],
  testing: [],
  auth: "none",
  payments: [],
  observability: [],
  communication: [],
  git: false,
  packageManager: "bun",
  install: false,
  dbSetup: "none",
  api: "trpc",
  webDeploy: "none",
  serverDeploy: "none",
};

function codes(config: Partial<ProjectConfigDraft>) {
  return evaluate({ ...validConfig, ...config }).issues.map(({ code }) => code);
}

describe("angular", () => {
  const angular: Partial<ProjectConfigDraft> = { frontend: ["angular"], api: "orpc" };

  it("accepts oRPC, Better Auth, todo and every web deployment", () => {
    for (const webDeploy of ["docker", "vercel", "cloudflare", "railway", "guaracloud"] as const) {
      for (const backend of ["hono", "express", "fastify", "elysia"] as const) {
        expect(
          codes({ ...angular, backend, webDeploy, auth: "better-auth", examples: ["todo"] }),
        ).toEqual([]);
      }
    }
  });

  it.each([
    ["api-frontend", { api: "trpc" }],
    ["auth-frontend", { auth: "clerk" }],
    ["backend-convex-frontend", { backend: "convex", runtime: "none", database: "none" }],
    ["payment", { payments: ["stripe"] }],
    ["payment", { payments: ["abacatepay"] }],
    ["observability", { observability: ["sentry"] }],
    ["observability", { observability: ["himetrica"] }],
    ["example-ai-frontend", { examples: ["ai"] }],
    ["addon-frontend", { addons: ["pwa"] }],
    ["addon-frontend", { addons: ["tauri"] }],
    ["addon-frontend", { addons: ["electrobun"] }],
    ["addon-frontend", { addons: ["vite-plus"] }],
  ] satisfies Array<[CompatibilityIssueCode, Partial<ProjectConfigDraft>]>)(
    "reports %s for %j and normalizes it away",
    (code, overrides) => {
      const config = { ...validConfig, ...angular, ...overrides };

      expect(codes(config)).toContain(code);
      expect(evaluate(normalizeCompatibility(config).config).issues).toEqual([]);
    },
  );

  it("reports the fullstack backend", () => {
    expect(codes({ ...angular, backend: "self", runtime: "none" })).toContain(
      "backend-self-frontend",
    );
  });

  it("still accepts Vite+ with the other frontends", () => {
    expect(codes({ addons: ["vite-plus"] })).toEqual([]);
  });
});

describe("canonical compatibility evaluator", () => {
  it("accepts a valid project configuration", () => {
    expect(evaluate(validConfig)).toEqual({ valid: true, issues: [] });
  });

  it("normalizes representative invalid stacks into valid CLI configurations", () => {
    const invalidStacks: ProjectConfigDraft[] = [
      {
        ...validConfig,
        backend: "convex",
        runtime: "bun",
        database: "postgres",
        orm: "prisma",
        api: "trpc",
        frontend: ["solid"],
        payments: ["stripe"],
        serverDeploy: "docker",
      },
      {
        ...validConfig,
        backend: "hono",
        runtime: "workers",
        database: "mongodb",
        orm: "mongoose",
        dbSetup: "docker",
        serverDeploy: "vercel",
      },
      {
        ...validConfig,
        backend: "nestjs",
        auth: "clerk",
        database: "mysql",
        orm: "drizzle",
        api: "trpc",
        examples: ["ai"],
        payments: ["stripe"],
      },
    ];

    for (const invalidStack of invalidStacks) {
      const normalized = normalizeCompatibility(invalidStack).config;
      expect(evaluate(normalized).valid).toBe(true);
      expect(normalizeCompatibility(normalized).config).toEqual(normalized);
    }
  });

  it("returns structured issues for unsupported backend capabilities", () => {
    const result = evaluate({
      ...validConfig,
      backend: "nestjs",
      api: "trpc",
      database: "mysql",
      orm: "drizzle",
      auth: "clerk",
      examples: ["ai"],
      payments: ["stripe"],
    });

    expect(result.valid).toBe(false);
    expect(result.issues.map(({ code }) => code)).toEqual([
      "backend-api",
      "backend-auth",
      "backend-database",
      "backend-orm",
      "example-ai-backend",
      "payment",
      "auth-backend",
    ]);
  });

  it("evaluates server deploy relationships", () => {
    expect(codes({ serverDeploy: "docker", backend: "self" })).toContain("server-deploy-backend");
    expect(codes({ serverDeploy: "vercel", backend: "hono", runtime: "workers" })).toContain(
      "server-deploy-runtime",
    );
    expect(codes({ serverDeploy: "cloudflare", backend: "express", runtime: "bun" })).toContain(
      "server-deploy-cloudflare",
    );
  });

  it("keeps frontend cardinality and API relationships in the domain layer", () => {
    const issueCodes = codes({
      frontend: ["next", "tanstack-router", "native-bare", "native-uniwind"],
      api: "trpc",
    });

    expect(issueCodes).toContain("frontend-web-cardinality");
    expect(issueCodes).toContain("frontend-native-cardinality");
  });

  it("evaluates database setup requirements", () => {
    expect(codes({ dbSetup: "turso", database: "postgres" })).toContain("database-setup");
    expect(
      codes({
        dbSetup: "d1",
        database: "sqlite",
        backend: "hono",
        runtime: "bun",
        serverDeploy: "none",
      }),
    ).toContain("database-setup-target");
  });

  it("treats legacy communication strings like provider arrays in evaluate()", () => {
    const legacyString = codes({
      ...validConfig,
      backend: "none",
      communication: "resend" as unknown as ProjectConfigDraft["communication"],
    });
    expect(legacyString).toContain("communication");
  });

  it("evaluates provider, addon, testing, and example relationships", () => {
    const issueCodes = codes({
      backend: "none",
      frontend: ["native-bare"],
      communication: ["resend", "notifique"],
      payments: ["stripe"],
      addons: ["tauri", "electrobun", "turborepo", "vite-plus"],
      testing: ["playwright"],
      examples: ["todo", "ai"],
      database: "none",
      orm: "none",
      api: "none",
    });

    expect(issueCodes).toEqual(
      expect.arrayContaining([
        "communication",
        "payment",
        "addon-task-runner",
        "addon-frontend",
        "testing-frontend",
        "example-todo-database",
        "example-todo-api",
        "example-ai-backend",
      ]),
    );
  });
});

describe("communication normalization", () => {
  it("drops AraraHQ on a Workers runtime so no disabled selection remains", () => {
    const { config, adjustments } = normalizeCompatibility({
      ...validConfig,
      runtime: "workers",
      communication: ["arara"],
    });

    expect(config.communication).toEqual([]);
    expect(adjustments).toContainEqual({
      code: "communication",
      field: "communication",
      value: [],
    });
    expect(evaluate(config).issues).toEqual([]);
  });

  it("drops AraraHQ when the server deploys to Cloudflare", () => {
    const { config } = normalizeCompatibility({
      ...validConfig,
      runtime: "workers",
      serverDeploy: "cloudflare",
      communication: ["arara"],
    });
    expect(config.communication).toEqual([]);
  });

  it("keeps AraraHQ on Node/Bun servers and on Convex", () => {
    expect(
      normalizeCompatibility({ ...validConfig, communication: ["arara"] }).config.communication,
    ).toEqual(["arara"]);
    expect(
      normalizeCompatibility({ ...validConfig, backend: "convex", communication: ["arara"] }).config
        .communication,
    ).toEqual(["arara"]);
  });
});

describe("Sentry compatibility", () => {
  const SSR_FRONTENDS = [
    "next",
    "nuxt",
    "svelte",
    "astro",
    "react-router",
    "tanstack-start",
  ] as const;
  const sentry: Partial<ProjectConfigDraft> = { observability: ["sentry"] };

  it("accepts every web frontend and every dedicated backend", () => {
    for (const frontend of [...SSR_FRONTENDS, "tanstack-router", "solid"] as const) {
      expect(codes({ ...sentry, frontend: [frontend] })).not.toContain("observability");
    }
    for (const backend of ["hono", "express", "fastify", "elysia", "nestjs"] as const) {
      expect(codes({ ...sentry, frontend: [], backend })).not.toContain("observability");
    }
  });

  it("requires a web frontend or a server of its own", () => {
    for (const backend of ["convex", "none"] as const) {
      expect(codes({ ...sentry, frontend: ["native-bare"], backend })).toContain("observability");
      expect(codes({ ...sentry, backend })).not.toContain("observability");
    }
  });

  it("blocks server-rendered frontends on Cloudflare, but not static ones or Himetrica", () => {
    for (const frontend of SSR_FRONTENDS) {
      const stack: Partial<ProjectConfigDraft> = { frontend: [frontend], webDeploy: "cloudflare" };
      expect(codes({ ...stack, ...sentry })).toContain("observability");
      expect(codes({ ...stack, observability: ["himetrica"] })).not.toContain("observability");
    }
    for (const frontend of ["tanstack-router", "solid"] as const) {
      expect(codes({ ...sentry, frontend: [frontend], webDeploy: "cloudflare" })).not.toContain(
        "observability",
      );
    }
  });

  it("drops only Sentry when normalizing a blocked stack", () => {
    const { config, adjustments } = normalizeCompatibility({
      ...validConfig,
      frontend: ["next"],
      webDeploy: "cloudflare",
      observability: ["himetrica", "sentry"],
    });

    expect(config.observability).toEqual(["himetrica"]);
    expect(adjustments).toContainEqual({
      code: "observability",
      field: "observability",
      value: ["himetrica"],
    });
    expect(evaluate(config).issues).toEqual([]);
  });
});
