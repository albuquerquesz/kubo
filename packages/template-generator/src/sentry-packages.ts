import type { DesktopWebFrontend, ProjectConfig } from "@kubojs/types";
import { isWebFrontend } from "@kubojs/types";

import type { AvailableDependencies } from "./utils/add-deps";

type SentryStack = Pick<ProjectConfig, "backend" | "frontend" | "runtime">;

const WEB_PACKAGES = {
  next: "@sentry/nextjs",
  nuxt: "@sentry/nuxt",
  svelte: "@sentry/sveltekit",
  astro: "@sentry/astro",
  "react-router": "@sentry/react-router",
  "tanstack-router": "@sentry/react",
  "tanstack-start": "@sentry/tanstackstart-react",
  solid: "@sentry/solid",
} as const satisfies Record<DesktopWebFrontend, AvailableDependencies>;

/** SDK of the web app, or undefined without a web frontend. */
export function getSentryWebPackage(
  frontend: readonly string[],
): AvailableDependencies | undefined {
  const webFrontend = frontend.find(isWebFrontend);
  return webFrontend && WEB_PACKAGES[webFrontend];
}

/** SDK of the process that serves the API: the web app itself on a fullstack backend. */
export function getSentryServerPackage({
  backend,
  frontend,
  runtime,
}: SentryStack): AvailableDependencies | undefined {
  if (backend === "convex" || backend === "none") return undefined;
  if (backend === "self") return getSentryWebPackage(frontend);
  if (backend === "elysia") return "@sentry/elysia";
  if (backend === "nestjs") return "@sentry/nestjs";
  if (runtime === "workers") return "@sentry/cloudflare";
  return runtime === "bun" ? "@sentry/bun" : "@sentry/node";
}
