import {
  hasNativeFrontend,
  hasReactFrontend,
  hasWebFrontend,
  type ProjectConfig,
} from "@kubojs/types";

import type { VirtualFileSystem } from "../core/virtual-fs";
import { appFile, pkgFile } from "../layout-paths";
import {
  addPackageDependency,
  type AvailableDependencies,
  type PackageJson,
} from "../utils/add-deps";

// Intentional: @convex-dev/better-auth is tested against Better Auth 1.6.15.
const CONVEX_BETTER_AUTH_VERSION = "1.6.15";

// Better Auth 1.6 only accepts SvelteKit 2 as a peer; SvelteKit 3 needs 1.7.8 or later.
const SVELTEKIT_BETTER_AUTH_VERSION = "1.7.32";
const BETTER_AUTH_PACKAGES = ["better-auth", "@better-auth/expo"] as const;

export function processAuthDeps(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const { auth, backend, frontend } = config;
  if (!auth || auth === "none") return;

  if (backend === "convex") {
    processConvexAuthDeps(vfs, config);
  } else {
    processStandardAuthDeps(vfs, config);
  }

  if (auth === "better-auth" && frontend.includes("svelte")) {
    alignSvelteKitBetterAuth(vfs);
  }
}

/** Every workspace package has to resolve the same Better Auth version. */
function alignSvelteKitBetterAuth(vfs: VirtualFileSystem): void {
  for (const packagePath of vfs.getAllFiles()) {
    if (!packagePath.endsWith("package.json")) continue;

    const dependencies = vfs.readJson<PackageJson>(packagePath)?.dependencies ?? {};
    const installed = BETTER_AUTH_PACKAGES.filter((name) => dependencies[name]);
    if (installed.length === 0) continue;

    addPackageDependency({
      vfs,
      packagePath,
      customDependencies: Object.fromEntries(
        installed.map((name) => [name, SVELTEKIT_BETTER_AUTH_VERSION]),
      ),
    });
  }
}

function processConvexAuthDeps(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const { auth, frontend } = config;
  const webPath = appFile(config, "web", "package.json");
  const nativePath = appFile(config, "native", "package.json");
  const backendPath = pkgFile(config, "backend", "package.json");

  const webExists = vfs.exists(webPath);
  const nativeExists = vfs.exists(nativePath);
  const backendExists = vfs.exists(backendPath);

  const hasNative = hasNativeFrontend(frontend);
  const hasNextJs = frontend.includes("next");
  const hasReactRouter = frontend.includes("react-router");
  const hasTanStackRouter = frontend.includes("tanstack-router");
  const hasTanStackStart = frontend.includes("tanstack-start");
  const hasViteReact = hasReactRouter || hasTanStackRouter;
  const hasSolid = frontend.includes("solid");
  const hasSvelte = frontend.includes("svelte");
  const hasReactWebAuthForms = hasNextJs || hasTanStackStart || hasViteReact;

  if (auth === "clerk") {
    if (webExists) {
      if (hasNextJs) {
        addPackageDependency({ vfs, packagePath: webPath, dependencies: ["@clerk/nextjs"] });
      } else if (hasReactRouter) {
        addPackageDependency({ vfs, packagePath: webPath, dependencies: ["@clerk/react-router"] });
      } else if (hasTanStackRouter) {
        addPackageDependency({ vfs, packagePath: webPath, dependencies: ["@clerk/react"] });
      } else if (hasTanStackStart) {
        addPackageDependency({
          vfs,
          packagePath: webPath,
          dependencies: ["@clerk/tanstack-react-start"],
        });
      }
    }
    if (nativeExists && hasNative) {
      addPackageDependency({ vfs, packagePath: nativePath, dependencies: ["@clerk/expo"] });
    }
  } else if (auth === "better-auth") {
    if (backendExists) {
      addPackageDependency({
        vfs,
        packagePath: backendPath,
        dependencies: ["better-auth", "@convex-dev/better-auth"],
        customDependencies: {
          "better-auth": CONVEX_BETTER_AUTH_VERSION,
        },
      });
      if (hasNative) {
        addPackageDependency({
          vfs,
          packagePath: backendPath,
          dependencies: ["@better-auth/expo"],
          customDependencies: {
            "@better-auth/expo": CONVEX_BETTER_AUTH_VERSION,
          },
        });
      }
    }

    if (webExists) {
      addPackageDependency({
        vfs,
        packagePath: webPath,
        dependencies: ["better-auth", "@convex-dev/better-auth"],
        customDependencies: {
          "better-auth": CONVEX_BETTER_AUTH_VERSION,
        },
      });

      if (hasReactWebAuthForms) {
        addPackageDependency({ vfs, packagePath: webPath, dependencies: ["@tanstack/react-form"] });
      }
      if (hasSolid) {
        addPackageDependency({ vfs, packagePath: webPath, dependencies: ["@tanstack/solid-form"] });
      }
      if (hasSvelte) {
        addPackageDependency({
          vfs,
          packagePath: webPath,
          dependencies: ["@tanstack/svelte-form"],
        });
      }
    }

    if (nativeExists && hasNative) {
      addPackageDependency({
        vfs,
        packagePath: nativePath,
        dependencies: [
          "better-auth",
          "@better-auth/expo",
          "@convex-dev/better-auth",
          "@tanstack/react-form",
        ],
        customDependencies: {
          "better-auth": CONVEX_BETTER_AUTH_VERSION,
          "@better-auth/expo": CONVEX_BETTER_AUTH_VERSION,
        },
      });
    }
  }
}

function processStandardAuthDeps(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const { auth, backend, frontend, orm } = config;
  const authPath = pkgFile(config, "auth", "package.json");
  const apiPath = appFile(config, "api", "package.json");
  const webPath = appFile(config, "web", "package.json");
  const nativePath = appFile(config, "native", "package.json");
  const serverPath = appFile(config, "server", "package.json");

  const authExists = vfs.exists(authPath);
  const apiExists = vfs.exists(apiPath);
  const webExists = vfs.exists(webPath);
  const nativeExists = vfs.exists(nativePath);
  const serverExists = vfs.exists(serverPath);

  const hasNative = hasNativeFrontend(frontend);
  const hasWeb = hasWebFrontend(frontend);
  const hasReactWebAuthForms = hasReactFrontend(frontend);
  const hasSolid = frontend.includes("solid");
  const hasSvelte = frontend.includes("svelte");
  const hasNextJs = frontend.includes("next");
  const hasReactRouter = frontend.includes("react-router");
  const hasTanStackRouter = frontend.includes("tanstack-router");
  const hasTanStackStart = frontend.includes("tanstack-start");

  if (auth === "clerk") {
    if (webExists) {
      if (hasNextJs) {
        addPackageDependency({ vfs, packagePath: webPath, dependencies: ["@clerk/nextjs"] });
      } else if (hasReactRouter) {
        addPackageDependency({ vfs, packagePath: webPath, dependencies: ["@clerk/react-router"] });
      } else if (hasTanStackRouter) {
        addPackageDependency({ vfs, packagePath: webPath, dependencies: ["@clerk/react"] });
      } else if (hasTanStackStart) {
        addPackageDependency({
          vfs,
          packagePath: webPath,
          dependencies: ["@clerk/tanstack-react-start"],
        });
      }
    }

    if (hasNative && nativeExists) {
      addPackageDependency({ vfs, packagePath: nativePath, dependencies: ["@clerk/expo"] });
    }

    if (apiExists) {
      if (backend === "self" || backend === "hono" || backend === "elysia") {
        addPackageDependency({ vfs, packagePath: apiPath, dependencies: ["@clerk/backend"] });
      } else if (backend === "express") {
        addPackageDependency({ vfs, packagePath: apiPath, dependencies: ["@clerk/express"] });
      } else if (backend === "fastify") {
        addPackageDependency({ vfs, packagePath: apiPath, dependencies: ["@clerk/fastify"] });
      }
    }

    if (serverExists) {
      if (backend === "express") {
        addPackageDependency({ vfs, packagePath: serverPath, dependencies: ["@clerk/express"] });
      } else if (backend === "fastify") {
        addPackageDependency({ vfs, packagePath: serverPath, dependencies: ["@clerk/fastify"] });
      }
    }
  } else if (auth === "better-auth") {
    if (authExists) {
      const authDependencies: AvailableDependencies[] = ["better-auth"];
      if (orm === "mongoose") {
        authDependencies.push("mongodb");
      }
      addPackageDependency({ vfs, packagePath: authPath, dependencies: authDependencies });
      if (hasNative) {
        addPackageDependency({ vfs, packagePath: authPath, dependencies: ["@better-auth/expo"] });
      }
    }

    if (hasWeb && webExists) {
      addPackageDependency({ vfs, packagePath: webPath, dependencies: ["better-auth"] });

      if (hasReactWebAuthForms) {
        addPackageDependency({ vfs, packagePath: webPath, dependencies: ["@tanstack/react-form"] });
      }
      if (hasSolid) {
        addPackageDependency({ vfs, packagePath: webPath, dependencies: ["@tanstack/solid-form"] });
      }
      if (hasSvelte) {
        addPackageDependency({
          vfs,
          packagePath: webPath,
          dependencies: ["@tanstack/svelte-form"],
        });
      }
    }

    if (hasNative && nativeExists) {
      addPackageDependency({
        vfs,
        packagePath: nativePath,
        dependencies: ["better-auth", "@better-auth/expo", "@tanstack/react-form"],
      });
    }
  }
}
