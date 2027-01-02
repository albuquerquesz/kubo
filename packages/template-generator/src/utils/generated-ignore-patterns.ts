import type { ProjectConfig } from "@kubojs/types";

const FRONTEND_GENERATED_PATTERNS = {
  // routeTree.gen.ts is source (TanStack recommends committing it) — not ignored
  "tanstack-router": ["apps/web/dist/**", "apps/web/.tanstack/**"],
  "react-router": ["apps/web/build/**", "apps/web/.react-router/**"],
  "tanstack-start": ["apps/web/dist/**", "apps/web/.vinxi/**", "apps/web/.tanstack/**"],
  next: ["apps/web/.next/**", "apps/web/out/**"],
  nuxt: ["apps/web/.nuxt/**", "apps/web/.output/**", "apps/web/.data/**", "apps/web/.nitro/**"],
  svelte: ["apps/web/.svelte-kit/**", "apps/web/build/**", "apps/web/.output/**"],
  solid: ["apps/web/dist/**", "apps/web/.tanstack/**"],
  angular: ["apps/web/dist/**", "apps/web/.angular/**"],
  astro: ["apps/web/dist/**", "apps/web/.astro/**"],
  "native-bare": ["apps/native/.expo/**", "apps/native/dist/**", "apps/native/web-build/**"],
  "native-uniwind": ["apps/native/.expo/**", "apps/native/dist/**", "apps/native/web-build/**"],
  "native-unistyles": [
    "apps/native/.expo/**",
    "apps/native/dist/**",
    "apps/native/web-build/**",
    "apps/native/ios/**",
    "apps/native/android/**",
  ],
  none: [],
} as const satisfies Partial<Record<ProjectConfig["frontend"][number], readonly string[]>>;

const SERVER_BUILD_BACKENDS: readonly ProjectConfig["backend"][] = [
  "hono",
  "express",
  "fastify",
  "elysia",
];

export function getStackGeneratedIgnorePatterns(config: ProjectConfig): string[] {
  const patterns = new Set<string>();

  for (const frontend of config.frontend) {
    const frontendPatterns = FRONTEND_GENERATED_PATTERNS[frontend];
    if (!frontendPatterns) continue;
    for (const pattern of frontendPatterns) {
      patterns.add(pattern);
    }
  }

  if (SERVER_BUILD_BACKENDS.includes(config.backend)) {
    patterns.add("apps/server/dist/**");
  }

  if (config.database !== "none" && config.orm !== "none") {
    patterns.add("packages/db/dist/**");
  }

  if (config.database === "sqlite" && config.dbSetup !== "d1" && config.orm !== "none") {
    // DATABASE_URL=file:../../local.db is CWD-relative from both apps/server and
    // packages/db, so the file lands at monorepo root. Also cover package-local
    // turso `db:local` / accidental packages/db paths.
    patterns.add("local.db");
    patterns.add("local.db-*");
    patterns.add("packages/db/local.db*");
  }

  if (config.orm === "prisma") {
    patterns.add("packages/db/prisma/generated/**");

    if (config.database === "sqlite" && config.dbSetup === "turso") {
      patterns.add("packages/db/prisma/**/*.db*");
    }
  }

  if (config.backend === "convex") {
    patterns.add("packages/backend/convex/_generated/**");
  }

  const hasCloudflare =
    config.runtime === "workers" ||
    config.dbSetup === "d1" ||
    config.webDeploy === "cloudflare" ||
    config.serverDeploy === "cloudflare";

  if (hasCloudflare) {
    patterns.add(".alchemy/**");
    patterns.add(".wrangler/**");
    patterns.add("**/.wrangler/**");

    if (config.frontend.includes("next")) {
      patterns.add("apps/web/.open-next/**");
    }
  }

  if (config.webDeploy === "vercel" || config.serverDeploy === "vercel") {
    patterns.add(".vercel/**");
  }

  if (config.webDeploy === "railway" || config.serverDeploy === "railway") {
    patterns.add(".railway/**");
    patterns.add("apps/web/.railway/**");
    patterns.add("apps/server/.railway/**");
  }

  return [...patterns];
}
