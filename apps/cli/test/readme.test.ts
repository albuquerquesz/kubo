import { describe, expect, it } from "bun:test";

import { createVirtual } from "../src/index";
import { collectFiles } from "./setup";

async function generateReadme(config: Parameters<typeof createVirtual>[0]): Promise<string> {
  const result = await createVirtual({
    projectName: "readme-check",
    frontend: ["tanstack-router"],
    backend: "hono",
    runtime: "bun",
    database: "sqlite",
    orm: "drizzle",
    auth: "clerk",
    api: "trpc",
    addons: ["turborepo"],
    examples: ["todo"],
    dbSetup: "none",
    webDeploy: "none",
    serverDeploy: "none",
    install: false,
    git: false,
    packageManager: "bun",
    payments: "none",
    ...config,
  });

  expect(result.isOk()).toBe(true);

  if (result.isErr()) {
    throw result.error;
  }

  const files = collectFiles(result.value.root, result.value.root.path);
  return files.get("README.md") ?? "";
}

describe("README generation", () => {
  it.each([
    ["postgres", "drizzle"],
    ["mysql", "prisma"],
  ] as const)("starts the %s container before the schema is applied", async (database, orm) => {
    const readme = await generateReadme({ database, orm, dbSetup: "docker" });
    const setup = readme.slice(readme.indexOf("## Database Setup"));

    expect(setup.indexOf("bun run db:start")).toBeGreaterThan(0);
    expect(setup.indexOf("bun run db:start")).toBeLessThan(setup.indexOf("bun run db:push"));
  });

  it("does not mention a container without Docker", async () => {
    expect(await generateReadme({ database: "mysql", orm: "drizzle" })).not.toContain("db:start");
  });

  it("documents AbacatePay setup for self + next projects", async () => {
    const readme = await generateReadme({
      frontend: ["next"],
      backend: "self",
      runtime: "none",
      database: "sqlite",
      orm: "drizzle",
      auth: "none",
      api: "none",
      examples: ["none"],
      payments: "abacatepay",
    });

    expect(readme).toContain("## AbacatePay Setup");
    expect(readme).toContain("Configure these variables in `apps/web/.env`");
    expect(readme).toContain("`ABACATEPAY_API_KEY`");
    expect(readme).toContain("`ABACATEPAY_WEBHOOK_SECRET`");
    expect(readme).toContain("`ABACATEPAY_PUBLIC_KEY`");
    expect(readme).toContain("`ABACATEPAY_RETURN_URL`");
    expect(readme).toContain("`ABACATEPAY_COMPLETION_URL`");
    expect(readme).toContain("`CORS_ORIGIN` in `apps/web/.env`");
    expect(readme).toContain("/api/payments/abacatepay/webhook?webhookSecret=");
    expect(readme).toContain("placeholder `prod_your_product_id`");
    expect(readme).toContain("`packages/payments/src/lib/abacatepay.ts`");
  });

  it("documents the Stripe fulfillment contract for self + next projects", async () => {
    const readme = await generateReadme({
      frontend: ["next"],
      backend: "self",
      runtime: "none",
      database: "none",
      orm: "none",
      auth: "none",
      api: "none",
      examples: ["none"],
      payments: "stripe",
    });

    expect(readme).toContain("## Stripe Setup");
    expect(readme).toContain("`STRIPE_SECRET_KEY`");
    expect(readme).toContain("`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`");
    expect(readme).toContain("/api/payments/stripe/webhook");
    expect(readme).toContain("Fulfillment and idempotency");
    expect(readme).toContain("event.id");
  });

  it("documents Clerk env setup for next + express", async () => {
    const readme = await generateReadme({
      frontend: ["next"],
      backend: "express",
    });

    expect(readme).toContain("`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` in `apps/web/.env`");
    expect(readme).toContain("`CLERK_SECRET_KEY` in `apps/web/.env` for Clerk server middleware");
    expect(readme).toContain("`CLERK_SECRET_KEY` in `apps/server/.env` for server-side Clerk auth");
    expect(readme).toContain(
      "`CLERK_PUBLISHABLE_KEY` in `apps/server/.env` for Clerk backend middleware",
    );
  });

  it("documents Clerk request verification for self backends", async () => {
    const readme = await generateReadme({
      frontend: ["next"],
      backend: "self",
      runtime: "none",
    });

    expect(readme).toContain("`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` in `apps/web/.env`");
    expect(readme).toContain(
      "`CLERK_SECRET_KEY` in `apps/web/.env` for Clerk server middleware and server-side Clerk auth",
    );
    expect(readme).toContain(
      "`CLERK_PUBLISHABLE_KEY` in `apps/web/.env` for server-side Clerk request verification",
    );
  });

  it("documents Clerk native env setup for standalone backends", async () => {
    const readme = await generateReadme({
      frontend: ["native-uniwind"],
      backend: "hono",
      api: "trpc",
    });

    expect(readme).toContain("`EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` in `apps/native/.env`");
    expect(readme).toContain("`CLERK_SECRET_KEY` in `apps/server/.env` for server-side Clerk auth");
    expect(readme).toContain(
      "`CLERK_PUBLISHABLE_KEY` in `apps/server/.env` for server-side Clerk request verification",
    );
    expect(readme).not.toContain("Open [http://localhost:3001]");
    expect(readme).not.toContain("web/         # Frontend application");
  });

  it("documents optional native Vite+ hooks when no hook addon is selected", async () => {
    const readme = await generateReadme({
      addons: ["vite-plus"],
    });

    expect(readme).toContain("Optional native Vite+ hooks");
    expect(readme).toContain("`bun run hooks:setup`");
    expect(readme).toContain("https://viteplus.dev/guide/commit-hooks");
  });

  it("keeps Vite+ native hook docs out when Husky handles hooks", async () => {
    const readme = await generateReadme({
      addons: ["vite-plus", "husky"],
    });

    expect(readme).not.toContain("Optional native Vite+ hooks");
    expect(readme).toContain("Initialize hooks: `bun run prepare`");
  });
});
