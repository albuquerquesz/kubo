import {
  hasNativeFrontend,
  hasReactFrontend,
  type API,
  type Backend,
  type Frontend,
  type ProjectConfig,
} from "@kubojs/types";

import type { VirtualFileSystem } from "../core/virtual-fs";
import { addPackageDependency, type AvailableDependencies } from "../utils/add-deps";
import { appFile } from "../layout-paths";

type FrontendType = {
  hasReactWeb: boolean;
  hasNuxtWeb: boolean;
  hasSvelteWeb: boolean;
  hasSolidWeb: boolean;
  hasAstroWeb: boolean;
  hasAngularWeb: boolean;
  hasNative: boolean;
};

function getFrontendType(frontend: Frontend[]): FrontendType {
  return {
    hasReactWeb: hasReactFrontend(frontend),
    hasNuxtWeb: frontend.includes("nuxt"),
    hasSvelteWeb: frontend.includes("svelte"),
    hasSolidWeb: frontend.includes("solid"),
    hasAstroWeb: frontend.includes("astro"),
    hasAngularWeb: frontend.includes("angular"),
    hasNative: hasNativeFrontend(frontend),
  };
}

export function processApiDeps(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const { api, backend, frontend, auth } = config;
  const frontendType = getFrontendType(frontend);

  if (backend === "convex") {
    addConvexDeps(vfs, frontend, frontendType, config);
    return;
  }

  if (api === "none") return;

  addApiPackageDeps(vfs, api, backend, frontend, auth, config);
  addServerDeps(vfs, api, backend, config);
  addSelfBackendWebDeps(vfs, api, backend, frontendType, config);
  addWebClientDeps(vfs, api, backend, frontend, frontendType, config);
  if (frontendType.hasNative) addNativeDeps(vfs, api, backend, config);
  addQueryDeps(vfs, frontend, backend, config);
}

function addApiPackageDeps(
  vfs: VirtualFileSystem,
  api: API,
  backend: Backend,
  frontend: Frontend[],
  auth: ProjectConfig["auth"],
  config: ProjectConfig,
): void {
  const pkgPath = appFile(config, "api", "package.json");
  if (!vfs.exists(pkgPath)) return;

  if (api === "trpc") {
    addPackageDependency({
      vfs,
      packagePath: pkgPath,
      dependencies: ["@trpc/server", "@trpc/client", "zod"],
    });
  } else if (api === "orpc") {
    addPackageDependency({
      vfs,
      packagePath: pkgPath,
      dependencies: ["@orpc/server", "@orpc/client", "@orpc/openapi", "@orpc/zod", "zod"],
    });
  } else if (api === "orval") {
    addPackageDependency({
      vfs,
      packagePath: pkgPath,
      dependencies: ["zod"],
      devDependencies: ["orval"],
    });
  }

  if (backend === "self" && frontend.includes("next")) {
    addPackageDependency({ vfs, packagePath: pkgPath, dependencies: ["next"] });
  }

  if (auth === "better-auth" && (backend === "express" || backend === "fastify")) {
    addPackageDependency({ vfs, packagePath: pkgPath, dependencies: ["better-auth"] });
  }

  if (backend === "express") {
    addPackageDependency({ vfs, packagePath: pkgPath, devDependencies: ["@types/express"] });
  }

  if (backend === "hono") {
    addPackageDependency({ vfs, packagePath: pkgPath, devDependencies: ["hono"] });
  }

  if (backend === "elysia") {
    addPackageDependency({ vfs, packagePath: pkgPath, devDependencies: ["elysia"] });
  }
}

function addServerDeps(vfs: VirtualFileSystem, api: API, backend: Backend, config: ProjectConfig): void {
  const serverPath = appFile(config, "server", "package.json");
  if (!vfs.exists(serverPath)) return;

  if (backend === "convex") return;

  if (api === "trpc") {
    addPackageDependency({
      vfs,
      packagePath: serverPath,
      dependencies: ["@trpc/server", "@hono/trpc-server"],
    });
  } else if (api === "orpc") {
    addPackageDependency({
      vfs,
      packagePath: serverPath,
      dependencies: ["@orpc/server", "@orpc/openapi"],
    });
  } else if (api === "orval" && backend === "hono") {
    addPackageDependency({
      vfs,
      packagePath: serverPath,
      dependencies: ["@hono/zod-validator"],
    });
  }
}

function addSelfBackendWebDeps(
  vfs: VirtualFileSystem,
  api: API,
  backend: Backend,
  _frontendType: FrontendType,
  config: ProjectConfig,
): void {
  if (backend !== "self") return;

  const webPath = appFile(config, "web", "package.json");
  if (!vfs.exists(webPath)) return;

  if (api === "trpc") {
    addPackageDependency({
      vfs,
      packagePath: webPath,
      dependencies: ["@trpc/server", "@trpc/client"],
    });
  } else if (api === "orpc") {
    addPackageDependency({
      vfs,
      packagePath: webPath,
      dependencies: ["@orpc/server", "@orpc/client", "@orpc/openapi", "@orpc/zod"],
    });
  }
}

function addWebClientDeps(
  vfs: VirtualFileSystem,
  api: API,
  backend: Backend,
  frontend: Frontend[],
  frontendType: FrontendType,
  config: ProjectConfig,
): void {
  const webPath = appFile(config, "web", "package.json");
  if (!vfs.exists(webPath) || backend === "convex") return;

  if (api === "orval" && frontendType.hasNuxtWeb) {
    addPackageDependency({
      vfs,
      packagePath: webPath,
      dependencies: ["@tanstack/vue-query"],
    });
  } else if (api === "orval" && frontendType.hasSvelteWeb) {
    addPackageDependency({
      vfs,
      packagePath: webPath,
      dependencies: ["@tanstack/svelte-query"],
    });
  } else if (api === "trpc" && frontendType.hasReactWeb) {
    const deps: AvailableDependencies[] = [
      "@trpc/tanstack-react-query",
      "@trpc/client",
      "@trpc/server",
    ];
    if (frontend.includes("tanstack-start")) {
      deps.push("@tanstack/react-router-ssr-query");
    }
    addPackageDependency({
      vfs,
      packagePath: webPath,
      dependencies: deps,
    });
  } else if (api === "orpc" && frontendType.hasReactWeb) {
    const deps: AvailableDependencies[] = ["@orpc/tanstack-query", "@orpc/client", "@orpc/server"];
    if (frontend.includes("tanstack-start")) {
      deps.push("@tanstack/react-router-ssr-query");
    }
    addPackageDependency({
      vfs,
      packagePath: webPath,
      dependencies: deps,
    });
  } else if (api === "orpc" && frontendType.hasNuxtWeb) {
    addPackageDependency({
      vfs,
      packagePath: webPath,
      dependencies: ["@tanstack/vue-query", "@orpc/tanstack-query", "@orpc/client", "@orpc/server"],
      devDependencies: ["@tanstack/vue-query-devtools"],
    });
  } else if (api === "orpc" && frontendType.hasSvelteWeb) {
    addPackageDependency({
      vfs,
      packagePath: webPath,
      dependencies: [
        "@orpc/tanstack-query",
        "@orpc/client",
        "@orpc/server",
        "@tanstack/svelte-query",
      ],
      devDependencies: ["@tanstack/svelte-query-devtools"],
    });
  } else if (api === "orpc" && frontendType.hasSolidWeb) {
    addPackageDependency({
      vfs,
      packagePath: webPath,
      dependencies: [
        "@orpc/tanstack-query",
        "@orpc/client",
        "@orpc/server",
        "@tanstack/solid-query",
      ],
      devDependencies: ["@tanstack/solid-query-devtools", "@tanstack/solid-router-devtools"],
    });
  } else if (api === "orpc" && frontendType.hasAstroWeb) {
    // Astro uses vanilla oRPC client without TanStack Query
    addPackageDependency({
      vfs,
      packagePath: webPath,
      dependencies: ["@orpc/client"],
    });
  } else if (api === "orpc" && frontendType.hasAngularWeb) {
    addPackageDependency({
      vfs,
      packagePath: webPath,
      dependencies: [
        "@orpc/tanstack-query",
        "@orpc/client",
        "@orpc/server",
        "@tanstack/angular-query",
      ],
    });
  }
}

function addNativeDeps(vfs: VirtualFileSystem, api: API, backend: Backend, config: ProjectConfig): void {
  const nativePath = appFile(config, "native", "package.json");
  if (!vfs.exists(nativePath)) return;

  if (backend === "convex") return;

  if (api === "trpc") {
    addPackageDependency({
      vfs,
      packagePath: nativePath,
      dependencies: ["@trpc/tanstack-react-query", "@trpc/client", "@trpc/server"],
    });
  } else if (api === "orpc") {
    addPackageDependency({
      vfs,
      packagePath: nativePath,
      dependencies: ["@orpc/tanstack-query", "@orpc/client"],
    });
  }
}

function addQueryDeps(vfs: VirtualFileSystem, frontend: Frontend[], backend: Backend, config: ProjectConfig): void {
  const webPath = appFile(config, "web", "package.json");
  const nativePath = appFile(config, "native", "package.json");
  const frontendType = getFrontendType(frontend);

  if (frontendType.hasReactWeb && vfs.exists(webPath) && backend !== "convex") {
    addPackageDependency({
      vfs,
      packagePath: webPath,
      dependencies: ["@tanstack/react-query"],
      devDependencies: ["@tanstack/react-query-devtools"],
    });
  }

  if (frontendType.hasSolidWeb && vfs.exists(webPath) && backend !== "convex") {
    addPackageDependency({
      vfs,
      packagePath: webPath,
      dependencies: ["@tanstack/solid-query"],
      devDependencies: ["@tanstack/solid-query-devtools", "@tanstack/solid-router-devtools"],
    });
  }

  if (frontendType.hasNative && vfs.exists(nativePath) && backend !== "convex") {
    addPackageDependency({
      vfs,
      packagePath: nativePath,
      dependencies: ["@tanstack/react-query"],
    });
  }
}

function addConvexDeps(
  vfs: VirtualFileSystem,
  frontend: Frontend[],
  frontendType: FrontendType,
  config: ProjectConfig,
): void {
  const webPath = appFile(config, "web", "package.json");
  const nativePath = appFile(config, "native", "package.json");
  const webExists = vfs.exists(webPath);
  const nativeExists = vfs.exists(nativePath);

  if (webExists) {
    const deps: AvailableDependencies[] = ["convex"];
    if (frontend.includes("tanstack-start")) {
      deps.push("@convex-dev/react-query", "@tanstack/react-router-ssr-query");
    }
    if (frontend.includes("svelte")) {
      deps.push("convex-svelte");
    }
    if (frontend.includes("nuxt")) {
      deps.push("convex-nuxt", "convex-vue");
    }
    addPackageDependency({ vfs, packagePath: webPath, dependencies: deps });
  }

  if (nativeExists && frontendType.hasNative) {
    addPackageDependency({ vfs, packagePath: nativePath, dependencies: ["convex"] });
  }
}
