import { describe, expect, it } from "bun:test";

import type { Frontend, ProjectConfig } from "@kubojs/types";

import { generate } from "../src/generator";
import { EMBEDDED_TEMPLATES } from "../src/templates.generated";
import type { VirtualDirectory } from "../src/types";

const baseConfig: ProjectConfig = {
  projectName: "payments",
  projectDir: "/virtual/payments",
  relativePath: "payments",
  frontend: ["next"],
  backend: "self",
  runtime: "none",
  database: "sqlite",
  orm: "drizzle",
  auth: "none",
  payments: ["stripe"],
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
  webDeploy: "docker",
  serverDeploy: "none",
};

const hono = { backend: "hono", runtime: "bun", serverDeploy: "docker" } as const;

function collectFiles(directory: VirtualDirectory, parent = ""): Array<[string, string]> {
  return directory.children.flatMap((child): Array<[string, string]> => {
    const path = `${parent}${child.name}`;
    if (child.type === "file") return [[path, child.content]];
    return collectFiles(child, `${path}/`);
  });
}

async function generateFiles(config: Partial<ProjectConfig>) {
  const result = await generate({
    config: { ...baseConfig, ...config },
    templates: EMBEDDED_TEMPLATES,
  });
  if (result.isErr()) throw result.error;

  const files = new Map(collectFiles(result.value.root));
  return (path: string) => files.get(path) ?? "";
}

describe("public keys baked into Docker web images", () => {
  const frontends: Array<{ frontend: Frontend; key: string; config: Partial<ProjectConfig> }> = [
    { frontend: "next", key: "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", config: {} },
    { frontend: "astro", key: "PUBLIC_STRIPE_PUBLISHABLE_KEY", config: {} },
    { frontend: "tanstack-start", key: "VITE_STRIPE_PUBLISHABLE_KEY", config: {} },
    { frontend: "tanstack-router", key: "VITE_STRIPE_PUBLISHABLE_KEY", config: hono },
    { frontend: "react-router", key: "VITE_STRIPE_PUBLISHABLE_KEY", config: hono },
    { frontend: "solid", key: "VITE_STRIPE_PUBLISHABLE_KEY", config: hono },
  ];

  it.each(frontends)("passes the Stripe key to the $frontend build", async (stack) => {
    const read = await generateFiles({ frontend: [stack.frontend], ...stack.config });

    expect(read("docker-compose.yml")).toContain(`${stack.key}: \${${stack.key}:-}`);
    expect(read("apps/web/Dockerfile")).toContain(`ARG ${stack.key}\n`);
    expect(read(".env")).toContain(`${stack.key}=`);
  });

  it.each(["nuxt", "svelte"] satisfies Frontend[])(
    "leaves the Stripe key of %s to the runtime environment",
    async (frontend) => {
      const read = await generateFiles({ frontend: [frontend] });

      expect(read("docker-compose.yml")).not.toContain("STRIPE_PUBLISHABLE_KEY");
      expect(read("docker-compose.yml")).not.toContain("args:");
      expect(read("apps/web/Dockerfile")).not.toContain("STRIPE_PUBLISHABLE_KEY");
    },
  );

  it("passes the Convex site URL that Better Auth needs", async () => {
    const key = "NEXT_PUBLIC_CONVEX_SITE_URL";
    const read = await generateFiles({
      backend: "convex",
      auth: "better-auth",
      database: "none",
      orm: "none",
      payments: [],
    });

    expect(read("docker-compose.yml")).toContain(`${key}: \${${key}:-}`);
    expect(read("apps/web/Dockerfile")).toContain(`ARG ${key}\n`);
    expect(read(".env")).toContain(`${key}=`);
  });
});

describe("AbacatePay button on the Astro home page", () => {
  it("calls the separate server", async () => {
    const read = await generateFiles({ frontend: ["astro"], ...hono, payments: ["abacatepay"] });
    const page = read("apps/web/src/pages/index.astro");

    expect(page).toContain("const baseUrl = getServerUrl(PUBLIC_SERVER_URL);");
    expect(page).toContain('import { PUBLIC_SERVER_URL } from "astro:env/client";');
  });

  // Quotes instead of backticks send the text "${...}" to the browser.
  it.each(["astro", "nuxt", "svelte", "next", "tanstack-router"] satisfies Frontend[])(
    "has no template expression inside plain quotes in %s",
    async (frontend) => {
      const result = await generate({
        config: { ...baseConfig, ...hono, frontend: [frontend], payments: ["abacatepay"] },
        templates: EMBEDDED_TEMPLATES,
      });
      if (result.isErr()) throw result.error;

      const broken = collectFiles(result.value.root)
        .filter(([path]) => path.startsWith("apps/web/src/") || path.startsWith("apps/web/app/"))
        .flatMap(([, content]) => content.match(/= ["']\$\{.*/g) ?? []);
      expect(broken).toEqual([]);
    },
  );
});

describe("pages that customers see after paying", () => {
  // A relative URL has no origin on the server, so these pages must not fetch their own API.
  it.each([
    {
      frontend: "next",
      stripe: "src/app/checkout/return/page.tsx",
      abacatepay: "src/app/success/page.tsx",
    },
    {
      frontend: "astro",
      stripe: "src/pages/checkout/return.astro",
      abacatepay: "src/pages/success.astro",
    },
  ] satisfies Array<{ frontend: Frontend; stripe: string; abacatepay: string }>)(
    "reads the checkout without HTTP in fullstack $frontend",
    async ({ frontend, stripe, abacatepay }) => {
      const read = await generateFiles({
        frontend: [frontend],
        payments: ["stripe", "abacatepay"],
      });

      expect(read(`apps/web/${stripe}`)).toContain("await getStripeCheckoutSession(sessionId)");
      expect(read(`apps/web/${stripe}`)).not.toContain("fetch(");
      expect(read(`apps/web/${abacatepay}`)).toContain(
        "await getStoredAbacatePayCheckout(orderId)",
      );
      expect(read(`apps/web/${abacatepay}`)).not.toContain("fetch(");
    },
  );

  it("reaches a separate server at its Docker Compose address", async () => {
    const next = await generateFiles(hono);
    const astro = await generateFiles({ frontend: ["astro"], ...hono });

    expect(next("apps/web/src/app/checkout/return/page.tsx")).toMatch(/\} = process\.env;/);
    expect(next("docker-compose.yml")).toContain("NEXT_PUBLIC_SERVER_URL: http://server:3000");
    expect(astro("apps/web/src/pages/checkout/return.astro")).toContain(
      "process.env.PUBLIC_SERVER_URL ??",
    );
    expect(astro("docker-compose.yml")).toContain(" PUBLIC_SERVER_URL: http://server:3000");
  });

  // Flat routes: the file name is the URL. `checkout_` keeps the page out of the checkout layout.
  it.each([
    { frontend: "tanstack-start", config: {} },
    { frontend: "tanstack-router", config: hono },
    { frontend: "react-router", config: hono },
    { frontend: "solid", config: hono },
  ] satisfies Array<{ frontend: Frontend; config: Partial<ProjectConfig> }>)(
    "serves the Stripe return_url in $frontend",
    async ({ frontend, config }) => {
      const read = await generateFiles({ frontend: [frontend], ...config });

      expect(read("packages/payments/src/lib/stripe.ts")).toContain(
        'new URL("/checkout/return", env.CORS_ORIGIN)',
      );
      expect(read("apps/web/src/routes/checkout_.return.tsx")).toContain("Payment status");
      expect(read("apps/web/src/routes/checkout-return.tsx")).toBe("");
    },
  );

  // With `checkout.vue` next to `checkout/`, Nuxt nests the return page in it and never shows it.
  it("shows the payment status in Nuxt", async () => {
    const read = await generateFiles({ frontend: ["nuxt"] });

    expect(read("apps/web/app/pages/checkout/index.vue")).toContain("initEmbeddedCheckout");
    expect(read("apps/web/app/pages/checkout.vue")).toBe("");
    expect(read("apps/web/app/pages/checkout/return.vue")).toContain("{{ status }}");
  });
});

describe("address that payment providers send customers back to", () => {
  const fullstack: Array<{ frontend: Frontend; route: string }> = [
    { frontend: "next", route: "src/app/api/payments/stripe/checkout/route.ts" },
    { frontend: "astro", route: "src/pages/api/payments/stripe/checkout/index.ts" },
    { frontend: "nuxt", route: "server/api/payments/stripe/checkout.post.ts" },
    { frontend: "svelte", route: "src/routes/api/payments/stripe/checkout/+server.ts" },
    { frontend: "tanstack-start", route: "src/routes/api/payments/stripe/checkout.ts" },
  ];

  it.each(fullstack)("ignores the request in fullstack $frontend", async ({ frontend, route }) => {
    const read = await generateFiles({ frontend: [frontend] });

    expect(read(`apps/web/${route}`)).toContain("createStripeEmbeddedCheckout()");
    expect(read("packages/payments/src/lib/stripe.ts")).toContain(
      'new URL("/checkout/return", env.CORS_ORIGIN)',
    );
    expect(read("docker-compose.yml")).toContain(" CORS_ORIGIN: ${APP_URL:-http://localhost:3001}");
    expect(read(".env")).toContain("APP_URL=http://localhost:3001");
  });

  it.each(["hono", "express", "fastify", "elysia"] satisfies Array<ProjectConfig["backend"]>)(
    "ignores the request in %s",
    async (backend) => {
      const read = await generateFiles({ ...hono, backend });

      expect(read("apps/server/src/index.ts")).toContain("await createStripeEmbeddedCheckout()");
      expect(read("docker-compose.yml")).toContain(
        "NEXT_PUBLIC_SERVER_URL: ${SERVER_URL:-http://localhost:3000}",
      );
      expect(read(".env")).toContain("SERVER_URL=http://localhost:3000");
    },
  );

  it("identifies the order in the AbacatePay completion URL", async () => {
    const read = await generateFiles({ payments: ["abacatepay"] });
    const source = read("packages/payments/src/lib/abacatepay.ts");

    expect(source).toContain('url.searchParams.set("order_id", localOrderId)');
    expect(source).toContain("completionUrl: getCompletionUrl(localOrderId)");
    expect(read("apps/web/src/app/success/page.tsx")).toContain("params.order_id");
    expect(read("docker-compose.yml")).toContain(
      "ABACATEPAY_COMPLETION_URL: ${APP_URL:-http://localhost:3001}/success",
    );
  });

  it("trusts only the configured domain in fullstack Astro", async () => {
    const read = await generateFiles({ frontend: ["astro"] });
    const separate = await generateFiles({ frontend: ["astro"], ...hono });

    expect(read("apps/web/astro.config.mjs")).toContain("allowedDomains: getAllowedDomains()");
    expect(read("apps/web/Dockerfile")).toContain("ARG CORS_ORIGIN\n");
    expect(separate("apps/web/astro.config.mjs")).not.toContain("allowedDomains");
  });

  it.each(["nuxt", "svelte", "react-router", "tanstack-router", "solid"] satisfies Frontend[])(
    "escapes the IDs that the browser puts in API paths in %s",
    async (frontend) => {
      const result = await generate({
        config: {
          ...baseConfig,
          ...hono,
          frontend: [frontend],
          payments: ["stripe", "abacatepay"],
        },
        templates: EMBEDDED_TEMPLATES,
      });
      if (result.isErr()) throw result.error;

      const calls = collectFiles(result.value.root)
        .filter(([path]) => path.startsWith("apps/web/"))
        .flatMap(([, content]) => content.match(/payments\/\w+\/checkout\/\$\{[^`]*/g) ?? []);
      expect(calls.length).toBe(2);
      expect(calls.every((call) => call.includes("${encodeURIComponent("))).toBe(true);
    },
  );
});

describe("public payment lookup", () => {
  it("returns only the status of the payment", async () => {
    const read = await generateFiles({ payments: ["stripe", "abacatepay"] });
    const abacatepay = read("packages/payments/src/lib/abacatepay.ts");
    const stripe = read("packages/payments/src/lib/stripe.ts");

    expect(abacatepay).toContain("return checkout ? { status: checkout.status } : null;");
    expect(stripe).toMatch(
      /return \{\s+status: session\.status,\s+paymentStatus: session\.payment_status,\s+\};/,
    );
  });
});

describe("Docker health checks", () => {
  // `localhost` can resolve to ::1, where nginx does not listen.
  it.each([
    { name: "nginx", config: hono, frontend: "tanstack-router", ports: ["80", "3000"] },
    { name: "fullstack", config: {}, frontend: "next", ports: ["3001"] },
  ] satisfies Array<{
    name: string;
    config: Partial<ProjectConfig>;
    frontend: Frontend;
    ports: string[];
  }>)("use the IPv4 address in $name", async ({ config, frontend, ports }) => {
    const read = await generateFiles({ ...config, frontend: [frontend] });
    const checks = read("docker-compose.yml").match(/http:\/\/[^/\s]+\/(?=["'])/g) ?? [];

    expect(checks).toEqual(ports.map((port) => `http://127.0.0.1:${port}/`));
  });

  // NestJS has no route in `/`: a 404 keeps the server unhealthy and the web app never starts.
  it("calls the health route of NestJS", async () => {
    const nest = await generateFiles({
      ...hono,
      database: "postgres",
      orm: "prisma",
      payments: [],
      backend: "nestjs",
      runtime: "node",
    });

    expect(nest("docker-compose.yml")).toContain("fetch('http://127.0.0.1:3000/api/health')");
    expect(nest("apps/server/src/health/health.controller.ts")).toContain('@Get("health")');
  });
});

describe("payment setup in the README", () => {
  it("points Docker users to the root .env", async () => {
    const docker = await generateFiles({});
    const vercel = await generateFiles({ webDeploy: "none" });

    expect(docker("README.md")).toContain(
      "`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` in `apps/web/.env`",
    );
    expect(docker("README.md")).toContain("`.env` file at the **project root** too");
    expect(docker("README.md")).toContain("set `APP_URL`");
    expect(vercel("README.md")).not.toContain("project root** too");
  });
});
