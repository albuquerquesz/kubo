import {
  hasWebFrontend,
  type DesktopWebFrontend,
  type ObservabilityProvider,
  type ProjectConfig,
} from "@kubojs/types";

import type { TemplateVariables } from "./core/template-processor";
import type { VirtualFileSystem } from "./core/virtual-fs";
import { appFile } from "./layout-paths";
import { getSentryServerPackage, getSentryWebPackage } from "./sentry-packages";
import type { AvailableDependencies } from "./utils/add-deps";

export type ObservabilityTarget =
  | "web"
  | "vite"
  | DesktopWebFrontend
  | "server"
  | "node-server"
  | "server-api"
  | "fullstack-api";

export type ObservabilityArtifact = {
  readonly target: ObservabilityTarget;
  readonly templatePath: string;
  /** Destination resolved against the project layout. */
  readonly destinationPath: (config: ProjectConfig) => string;
  /** Another feature's template writes this file and calls the provider from it. */
  readonly isOwnedElsewhere?: (config: ProjectConfig) => boolean;
  readonly variables?: (config: ProjectConfig) => TemplateVariables;
};

export type ObservabilityDependency = {
  readonly target: ObservabilityTarget;
  /** package.json path resolved against the project layout. */
  readonly packagePath: (config: ProjectConfig) => string;
  readonly dependencies: (config: ProjectConfig) => readonly AvailableDependencies[];
};

export type ObservabilityCatalogEntry = {
  readonly provider: ObservabilityProvider;
  readonly artifacts: readonly ObservabilityArtifact[];
  readonly dependencies: readonly ObservabilityDependency[];
};

const hasPackage = (vfs: VirtualFileSystem, path: string): boolean => vfs.exists(path);

const hasWebTarget = (vfs: VirtualFileSystem, config: ProjectConfig): boolean =>
  hasWebFrontend(config.frontend) && hasPackage(vfs, appFile(config, "web", "package.json"));

const hasViteTarget = (vfs: VirtualFileSystem, config: ProjectConfig): boolean =>
  hasWebTarget(vfs, config) &&
  !config.frontend.includes("next") &&
  !config.frontend.includes("nuxt") &&
  !config.frontend.includes("angular");

const hasServerTarget = (vfs: VirtualFileSystem, config: ProjectConfig): boolean =>
  hasPackage(vfs, appFile(config, "server", "package.json"));

/** These API layers answer errors themselves, so the framework never sees them. */
const hasErrorHandlingApi = ({ api }: ProjectConfig): boolean => api === "trpc" || api === "orpc";

type TargetMatcher = (vfs: VirtualFileSystem, config: ProjectConfig) => boolean;

const hasFrontendTarget =
  (frontend: DesktopWebFrontend): TargetMatcher =>
  (vfs, config) =>
    hasWebTarget(vfs, config) && config.frontend.includes(frontend);

const OBSERVABILITY_TARGETS: Record<ObservabilityTarget, TargetMatcher> = {
  web: hasWebTarget,
  vite: hasViteTarget,
  next: hasFrontendTarget("next"),
  nuxt: hasFrontendTarget("nuxt"),
  "react-router": hasFrontendTarget("react-router"),
  "tanstack-router": hasFrontendTarget("tanstack-router"),
  "tanstack-start": hasFrontendTarget("tanstack-start"),
  solid: hasFrontendTarget("solid"),
  svelte: hasFrontendTarget("svelte"),
  astro: hasFrontendTarget("astro"),
  angular: hasFrontendTarget("angular"),
  server: hasServerTarget,
  "node-server": (vfs, config) => hasServerTarget(vfs, config) && config.runtime !== "workers",
  "server-api": (vfs, config) => hasServerTarget(vfs, config) && hasErrorHandlingApi(config),
  "fullstack-api": (vfs, config) =>
    hasWebTarget(vfs, config) && config.backend === "self" && hasErrorHandlingApi(config),
};

const webFile =
  (file: string) =>
  (config: ProjectConfig): string =>
    appFile(config, "web", file);

const serverFile =
  (file: string) =>
  (config: ProjectConfig): string =>
    appFile(config, "server", file);

/** Nuxt shares code between app and server through `shared/`, not `src/`. */
const webModule =
  (name: string, nuxtDir: string) =>
  (config: ProjectConfig): string =>
    appFile(
      config,
      "web",
      config.frontend.includes("nuxt") ? `${nuxtDir}/${name}.ts` : `src/lib/${name}.ts`,
    );

export const OBSERVABILITY_CATALOG: readonly ObservabilityCatalogEntry[] = [
  {
    provider: "himetrica",
    artifacts: [
      {
        target: "vite",
        templatePath: "observability/himetrica/browser.ts",
        destinationPath: (config) => appFile(config, "web", "src/lib/himetrica.ts"),
      },
      {
        target: "next",
        templatePath: "observability/himetrica/next.tsx",
        destinationPath: (config) => appFile(config, "web", "src/components/himetrica.tsx"),
      },
      {
        target: "nuxt",
        templatePath: "observability/himetrica/nuxt.ts",
        destinationPath: (config) => appFile(config, "web", "app/plugins/himetrica.client.ts"),
      },
    ],
    dependencies: [
      {
        target: "web",
        packagePath: (config) => appFile(config, "web", "package.json"),
        dependencies: () => ["@himetrica/tracker-js", "web-vitals"],
      },
    ],
  },
  {
    provider: "sentry",
    artifacts: [
      {
        target: "web",
        templatePath: "observability/sentry/options.ts",
        destinationPath: webModule("sentry-options", "shared/utils"),
        variables: ({ frontend }) => ({ sentryPackage: getSentryWebPackage(frontend) }),
      },
      {
        target: "fullstack-api",
        templatePath: "observability/sentry/api-error.ts",
        destinationPath: webModule("capture-api-error", "server/utils"),
      },
      {
        target: "server",
        templatePath: "observability/sentry/options.ts",
        destinationPath: serverFile("src/lib/sentry-options.ts"),
        variables: (config) => ({ sentryPackage: getSentryServerPackage(config) }),
      },
      {
        target: "server-api",
        templatePath: "observability/sentry/api-error.ts",
        destinationPath: serverFile("src/lib/capture-api-error.ts"),
      },
      {
        target: "node-server",
        templatePath: "observability/sentry/server/instrument.ts",
        destinationPath: serverFile("src/instrument.ts"),
      },
      {
        target: "next",
        templatePath: "observability/sentry/next/instrumentation-client.ts",
        destinationPath: webFile("src/instrumentation-client.ts"),
      },
      {
        target: "next",
        templatePath: "observability/sentry/next/instrumentation.ts",
        destinationPath: webFile("src/instrumentation.ts"),
      },
      {
        target: "next",
        templatePath: "observability/sentry/next/sentry.server.config.ts",
        destinationPath: webFile("src/sentry.server.config.ts"),
      },
      {
        target: "next",
        templatePath: "observability/sentry/next/global-error.tsx",
        destinationPath: webFile("src/app/global-error.tsx"),
      },
      {
        target: "nuxt",
        templatePath: "observability/sentry/nuxt/sentry.client.config.ts",
        destinationPath: webFile("sentry.client.config.ts"),
      },
      {
        target: "nuxt",
        templatePath: "observability/sentry/nuxt/sentry.server.config.ts",
        destinationPath: webFile("sentry.server.config.ts"),
      },
      {
        target: "react-router",
        templatePath: "observability/sentry/react-router/entry.client.tsx",
        destinationPath: webFile("src/entry.client.tsx"),
      },
      {
        target: "react-router",
        templatePath: "observability/sentry/react-router/entry.server.tsx",
        destinationPath: webFile("src/entry.server.tsx"),
      },
      {
        target: "react-router",
        templatePath: "observability/sentry/react-router/instrument.server.ts",
        destinationPath: webFile("src/instrument.server.ts"),
      },
      {
        target: "tanstack-router",
        templatePath: "observability/sentry/spa/instrument.ts",
        destinationPath: webFile("src/instrument.ts"),
      },
      {
        target: "tanstack-router",
        templatePath: "observability/sentry/react-root.ts",
        destinationPath: webFile("src/lib/on-caught-error.ts"),
      },
      {
        target: "solid",
        templatePath: "observability/sentry/spa/instrument.ts",
        destinationPath: webFile("src/instrument.ts"),
      },
      {
        target: "tanstack-start",
        templatePath: "observability/sentry/spa/instrument.ts",
        destinationPath: webFile("src/instrument.client.ts"),
      },
      {
        target: "tanstack-start",
        templatePath: "observability/sentry/react-root.ts",
        destinationPath: webFile("src/lib/on-caught-error.ts"),
      },
      {
        target: "tanstack-start",
        templatePath: "observability/sentry/tanstack-start/client.tsx",
        destinationPath: webFile("src/client.tsx"),
      },
      {
        target: "tanstack-start",
        templatePath: "observability/sentry/tanstack-start/instrument.server.ts",
        destinationPath: webFile("src/instrument.server.ts"),
      },
      {
        target: "tanstack-start",
        templatePath: "observability/sentry/tanstack-start/server.ts",
        destinationPath: webFile("src/server.ts"),
      },
      {
        target: "tanstack-start",
        templatePath: "observability/sentry/tanstack-start/start.ts",
        destinationPath: webFile("src/start.ts"),
        isOwnedElsewhere: ({ auth }) => auth === "clerk",
      },
      {
        target: "svelte",
        templatePath: "observability/sentry/svelte/hooks.client.ts",
        destinationPath: webFile("src/hooks.client.ts"),
      },
      {
        target: "svelte",
        templatePath: "observability/sentry/svelte/instrument.server.ts",
        destinationPath: webFile("src/instrument.server.ts"),
      },
      {
        target: "svelte",
        templatePath: "observability/sentry/svelte/hooks.server.ts",
        destinationPath: webFile("src/hooks.server.ts"),
        isOwnedElsewhere: ({ auth, backend }) => backend === "self" && auth === "better-auth",
      },
      {
        target: "astro",
        templatePath: "observability/sentry/astro/sentry.client.config.ts",
        destinationPath: webFile("sentry.client.config.ts"),
      },
      {
        target: "astro",
        templatePath: "observability/sentry/astro/sentry.server.config.ts",
        destinationPath: webFile("sentry.server.config.ts"),
      },
    ],
    dependencies: [
      {
        target: "web",
        packagePath: webFile("package.json"),
        dependencies: ({ frontend }) => [getSentryWebPackage(frontend)].filter((name) => !!name),
      },
      {
        target: "server",
        packagePath: serverFile("package.json"),
        dependencies: (config) => [getSentryServerPackage(config)].filter((name) => !!name),
      },
    ],
  },
];

export function matchesObservabilityTarget(
  target: ObservabilityTarget,
  vfs: VirtualFileSystem,
  config: ProjectConfig,
): boolean {
  return OBSERVABILITY_TARGETS[target](vfs, config);
}

export function getObservabilityCatalogEntry(
  provider: ObservabilityProvider,
): ObservabilityCatalogEntry {
  const entry = OBSERVABILITY_CATALOG.find((candidate) => candidate.provider === provider);
  if (!entry) throw new Error(`Missing observability catalog entry: ${provider}`);
  return entry;
}
