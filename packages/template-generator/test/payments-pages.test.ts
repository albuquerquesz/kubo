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
        "await getStoredAbacatePayCheckout(checkoutId)",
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

      expect(read("packages/payments/src/lib/stripe.ts")).toContain("/checkout/return?session_id=");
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
